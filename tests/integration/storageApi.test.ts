/**
 * Authenticated Supabase Storage HTTP API Integration Tests (Shikkhangon).
 *
 * Validates live Storage API behavior that direct PostgreSQL tests cannot cover
 * (e.g. storage.protect_delete() runtime DELETE enforcement and HTTP MIME/size limits).
 *
 * Opt-in only: requires RUN_STORAGE_INTEGRATION_TESTS=1 plus target project safeguards.
 * See docs/STORAGE_INTEGRATION_TESTING.md before running.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  MINIMAL_PDF_BYTES,
  MINIMAL_PNG_BYTES,
  MINIMAL_SVG_BYTES,
  createOversizedPngBytes,
  setupStorageIntegrationFixtures,
  teardownStorageIntegrationFixtures,
  trackObject,
  type RunTracker,
  type StorageIntegrationFixtures,
} from './storageHarness.ts'

const MINIMAL_TEXT_BYTES = new TextEncoder().encode('Shikkhangon plain text assignment fixture\n')
const MINIMAL_HTML_BYTES = new TextEncoder().encode('<!doctype html><html><body>blocked</body></html>\n')
// 22-byte empty End-of-Central-Directory ZIP header (shared by ZIP and OOXML containers)
const MINIMAL_ZIP_BYTES = Uint8Array.from([
  0x50, 0x4b, 0x05, 0x06,
  0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00,
  0x00, 0x00,
])
// 8-byte OLE2 Compound File Binary Format header (doc/ppt/xls)
const MINIMAL_OLE2_BYTES = Uint8Array.from([
  0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1,
])
// Minimal JPEG SOI + JFIF APP0 + EOI
const MINIMAL_JPEG_BYTES = Uint8Array.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00,
  0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
])
// Minimal 1x1 VP8 WebP RIFF container
const MINIMAL_WEBP_BYTES = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 0x1a, 0x00, 0x00, 0x00,
  0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
  0x0e, 0x00, 0x00, 0x00, 0x10, 0x00, 0x00, 0x9d,
  0x01, 0x2a, 0x01, 0x00, 0x01, 0x00, 0x02, 0x00,
  0x34, 0x25, 0xa4, 0x00,
])

async function assertAllowedUploadAndCleanup(
  uploadClient: SupabaseClient,
  deleteClient: SupabaseClient,
  verifyClient: SupabaseClient,
  tracker: RunTracker,
  bucket: string,
  path: string,
  payload: Uint8Array,
  contentType: string
): Promise<void> {
  const { error: upErr } = await uploadClient.storage
    .from(bucket)
    .upload(path, payload, { contentType, upsert: false })
  assert.equal(upErr, null, `${bucket} must allow ${contentType}: ${upErr?.message}`)
  trackObject(tracker, bucket, path)

  const delRes = await deleteClient.storage.from(bucket).remove([path])
  assert.equal(delRes.error, null, `${bucket} cleanup remove (${contentType}) failed: ${delRes.error?.message}`)
  assert.equal(delRes.data?.length, 1, `Expected ${bucket} cleanup to delete 1 ${contentType} object`)
  await assertObjectDeleted(verifyClient, bucket, path, `Verify deleted ${bucket} (${contentType}) object`)
}

async function assertRejectedMimeUpload(
  client: SupabaseClient,
  tracker: RunTracker,
  bucket: string,
  path: string,
  payload: Uint8Array,
  contentType: string
): Promise<void> {
  const res = await client.storage
    .from(bucket)
    .upload(path, payload, { contentType, upsert: false })
  if (!res.error) {
    trackObject(tracker, bucket, path)
  }
  assert.notEqual(res.error, null, `${bucket} must reject ${contentType}`)
}

async function assertObjectExists(
  authorizedClient: SupabaseClient,
  bucket: string,
  path: string,
  context: string
): Promise<void> {
  const { data, error } = await authorizedClient.storage
    .from(bucket)
    .download(path, { cacheNonce: randomUUID() })
  assert.equal(error, null, `${context}: expected object to still exist, got download error: ${error?.message}`)
  assert.ok(data && data.size > 0, `${context}: expected non-empty object payload`)
}

async function assertObjectDeleted(
  authorizedClient: SupabaseClient,
  bucket: string,
  path: string,
  context: string
): Promise<void> {
  // exists() reads object/info and returns { data: false } only for NoSuchKey / HTTP 404.
  // Unexpected API, auth, network, or server errors are thrown by the SDK and fail the test.
  const { data, error } = await authorizedClient.storage.from(bucket).exists(path)
  assert.equal(
    data,
    false,
    `${context}: expected deleted object to be absent (exists data=${data}, error=${error?.message || 'none'})`
  )
}

function assertRemoveDenied(
  result: { data: unknown[] | null; error: { message: string } | null },
  context: string
): void {
  const deletedCount = Array.isArray(result.data) ? result.data.length : 0
  assert.ok(
    result.error !== null || deletedCount === 0,
    `${context}: expected deletion denial, but ${deletedCount} object(s) were deleted`
  )
}

test('Authenticated Supabase Storage HTTP API security and validation', async (t) => {
  const fx: StorageIntegrationFixtures = await setupStorageIntegrationFixtures()

  t.after(async () => {
    await teardownStorageIntegrationFixtures(fx.setupClient, fx.tracker)
  })

  await t.test('A. Assignment file deletion: other teacher denied, owner teacher and centre admin permitted', async () => {
    const { alphaId } = fx.centres
    const { teacherA1, teacherA2, adminA } = fx.sessions

    const t2AdminDelPath = `${alphaId}/assignments/${fx.runId}-t2-shared.pdf`
    const { error: up1Err } = await teacherA2.client.storage
      .from('assignments')
      .upload(t2AdminDelPath, MINIMAL_PDF_BYTES, { contentType: 'application/pdf', upsert: false })
    assert.equal(up1Err, null, `Teacher A2 upload failed: ${up1Err?.message}`)
    trackObject(fx.tracker, 'assignments', t2AdminDelPath)

    const { data: asg1, error: asg1Err } = await teacherA2.client
      .from('assignments')
      .insert({
        centre_id: alphaId,
        class_id: fx.classAlphaId,
        title: `Physics Assignment Lock ${fx.runId}`,
        file_path: t2AdminDelPath,
        file_name: 't2-shared.pdf',
        is_published: true,
        created_by: teacherA2.userId,
      })
      .select('id')
      .single()
    assert.equal(asg1Err, null, `Teacher A2 assignment insert failed: ${asg1Err?.message}`)
    assert.ok(asg1?.id)
    fx.tracker.assignmentIds.push(asg1.id)

    // 1. Assigned Teacher A1 must NOT delete Teacher A2's assignment file
    const t1DelRes = await teacherA1.client.storage.from('assignments').remove([t2AdminDelPath])
    assertRemoveDenied(t1DelRes, 'Teacher A1 deleting Teacher A2 assignment file')
    await assertObjectExists(
      teacherA2.client,
      'assignments',
      t2AdminDelPath,
      'Verify Teacher A2 file still exists after Teacher A1 delete attempt'
    )

    // 2. Teacher A2 CAN delete their own permitted assignment file
    const t2OwnDelPath = `${alphaId}/assignments/${fx.runId}-t2-own.pdf`
    const { error: up2Err } = await teacherA2.client.storage
      .from('assignments')
      .upload(t2OwnDelPath, MINIMAL_PDF_BYTES, { contentType: 'application/pdf', upsert: false })
    assert.equal(up2Err, null, `Teacher A2 second upload failed: ${up2Err?.message}`)
    trackObject(fx.tracker, 'assignments', t2OwnDelPath)

    const { data: asg2, error: asg2Err } = await teacherA2.client
      .from('assignments')
      .insert({
        centre_id: alphaId,
        class_id: fx.classAlphaId,
        title: `Teacher A2 Deletable ${fx.runId}`,
        file_path: t2OwnDelPath,
        file_name: 't2-own.pdf',
        is_published: true,
        created_by: teacherA2.userId,
      })
      .select('id')
      .single()
    assert.equal(asg2Err, null, `Teacher A2 second assignment insert failed: ${asg2Err?.message}`)
    assert.ok(asg2?.id)
    fx.tracker.assignmentIds.push(asg2.id)

    const t2DelRes = await teacherA2.client.storage.from('assignments').remove([t2OwnDelPath])
    assert.equal(t2DelRes.error, null, `Owner Teacher A2 delete failed: ${t2DelRes.error?.message}`)
    assert.equal(t2DelRes.data?.length, 1, 'Expected Teacher A2 to delete 1 own assignment object')
    await assertObjectDeleted(adminA.client, 'assignments', t2OwnDelPath, 'Verify Teacher A2 deleted file is gone')

    // 3. Centre Admin A CAN delete Teacher A2's authorized assignment file
    const adminDelRes = await adminA.client.storage.from('assignments').remove([t2AdminDelPath])
    assert.equal(adminDelRes.error, null, `Centre Admin A delete failed: ${adminDelRes.error?.message}`)
    assert.equal(adminDelRes.data?.length, 1, 'Expected Centre Admin A to delete 1 assignment object')
    await assertObjectDeleted(teacherA2.client, 'assignments', t2AdminDelPath, 'Verify Admin A deleted file is gone')
  })

  await t.test('B. Student submission deletion: allowed before review, denied after review, permitted for centre admin', async () => {
    const { alphaId } = fx.centres
    const { adminA, teacherA1, studentA1 } = fx.sessions

    const { data: asg, error: asgErr } = await teacherA1.client
      .from('assignments')
      .insert({
        centre_id: alphaId,
        class_id: fx.classAlphaId,
        title: `Submission Lifecycle ${fx.runId}`,
        is_published: true,
        created_by: teacherA1.userId,
      })
      .select('id')
      .single()
    assert.equal(asgErr, null, `Teacher A1 assignment insert failed: ${asgErr?.message}`)
    assert.ok(asg?.id)
    fx.tracker.assignmentIds.push(asg.id)

    // 1. Student A1 uploads & deletes own unreviewed submission file
    const unreviewedPath = `${alphaId}/submissions/${studentA1.userId}/${asg.id}/${fx.runId}-unreviewed.pdf`
    const { error: unrevUpErr } = await studentA1.client.storage
      .from('assignment-submissions')
      .upload(unreviewedPath, MINIMAL_PDF_BYTES, { contentType: 'application/pdf', upsert: false })
    assert.equal(unrevUpErr, null, `Student A1 unreviewed upload failed: ${unrevUpErr?.message}`)
    trackObject(fx.tracker, 'assignment-submissions', unreviewedPath)

    const unrevDelRes = await studentA1.client.storage
      .from('assignment-submissions')
      .remove([unreviewedPath])
    assert.equal(unrevDelRes.error, null, `Student A1 unreviewed delete failed: ${unrevDelRes.error?.message}`)
    assert.equal(unrevDelRes.data?.length, 1, 'Expected Student A1 to delete own unreviewed submission file')
    await assertObjectDeleted(
      adminA.client,
      'assignment-submissions',
      unreviewedPath,
      'Verify unreviewed submission file removed'
    )

    // 2. Student A1 uploads & submits; Teacher A1 marks reviewed; Student A1 DELETE must be denied
    const reviewedPath = `${alphaId}/submissions/${studentA1.userId}/${asg.id}/${fx.runId}-reviewed.pdf`
    const { error: revUpErr } = await studentA1.client.storage
      .from('assignment-submissions')
      .upload(reviewedPath, MINIMAL_PDF_BYTES, { contentType: 'application/pdf', upsert: false })
    assert.equal(revUpErr, null, `Student A1 reviewed upload failed: ${revUpErr?.message}`)
    trackObject(fx.tracker, 'assignment-submissions', reviewedPath)

    const { data: subRow, error: subInsErr } = await studentA1.client
      .from('assignment_submissions')
      .insert({
        centre_id: alphaId,
        assignment_id: asg.id,
        student_id: studentA1.userId,
        student_membership_id: fx.memberships.studentA1Id,
        file_path: reviewedPath,
        file_name: 'reviewed.pdf',
      })
      .select('id')
      .single()
    assert.equal(subInsErr, null, `Student A1 submission insert failed: ${subInsErr?.message}`)
    assert.ok(subRow?.id)
    fx.tracker.submissionIds.push(subRow.id)

    const { error: gradeErr } = await teacherA1.client
      .from('assignment_submissions')
      .update({
        is_reviewed: true,
        marks: 90,
        max_marks: 100,
        feedback_released: true,
        reviewed_by: teacherA1.userId,
        reviewed_at: new Date().toISOString(),
        admin_remarks: 'Verified submission',
      })
      .eq('id', subRow.id)
    assert.equal(gradeErr, null, `Teacher A1 grading failed: ${gradeErr?.message}`)

    const studentPostReviewDel = await studentA1.client.storage
      .from('assignment-submissions')
      .remove([reviewedPath])
    assertRemoveDenied(studentPostReviewDel, 'Student A1 deleting reviewed submission file')
    await assertObjectExists(
      teacherA1.client,
      'assignment-submissions',
      reviewedPath,
      'Verify reviewed submission file still exists after Student A1 delete attempt'
    )

    // 3. Centre Admin A retains permitted deletion capability
    const adminSubDel = await adminA.client.storage
      .from('assignment-submissions')
      .remove([reviewedPath])
    assert.equal(adminSubDel.error, null, `Centre Admin A submission delete failed: ${adminSubDel.error?.message}`)
    assert.equal(adminSubDel.data?.length, 1, 'Expected Centre Admin A to delete reviewed submission object')
    await assertObjectDeleted(
      adminA.client,
      'assignment-submissions',
      reviewedPath,
      'Verify reviewed submission file deleted by Centre Admin A'
    )
  })

  await t.test('C. Centre-assets: pending/active admins manage own assets; cross-centre & suspended mutations denied', async () => {
    const { alphaId, betaId, pendingId, suspendedId } = fx.centres
    const { adminA, adminB, adminPend, adminSusp } = fx.sessions

    // 1. Pending-approval admin uploads, updates, verifies, and deletes own centre asset
    const pendPath = `${pendingId}/assets/${fx.runId}-pend-logo.png`
    const { error: pendUpErr } = await adminPend.client.storage
      .from('centre-assets')
      .upload(pendPath, MINIMAL_PNG_BYTES, { contentType: 'image/png', upsert: false })
    assert.equal(pendUpErr, null, `Pending admin upload failed: ${pendUpErr?.message}`)
    trackObject(fx.tracker, 'centre-assets', pendPath)

    const updatedPng = new Uint8Array(MINIMAL_PNG_BYTES.length + 4)
    updatedPng.set(MINIMAL_PNG_BYTES, 0)
    const { error: pendUpdErr } = await adminPend.client.storage
      .from('centre-assets')
      .update(pendPath, updatedPng, { contentType: 'image/png' })
    assert.equal(pendUpdErr, null, `Pending admin update failed: ${pendUpdErr?.message}`)

    const { data: pendDownloaded, error: pendDlErr } = await adminPend.client.storage
      .from('centre-assets')
      .download(pendPath, { cacheNonce: randomUUID() })
    assert.equal(pendDlErr, null, `Pending admin download failed: ${pendDlErr?.message}`)
    assert.equal(pendDownloaded?.size, updatedPng.length, 'Expected updated asset size to match')

    const pendDelRes = await adminPend.client.storage.from('centre-assets').remove([pendPath])
    assert.equal(pendDelRes.error, null, `Pending admin delete failed: ${pendDelRes.error?.message}`)
    assert.equal(pendDelRes.data?.length, 1, 'Expected pending admin to delete 1 own asset')
    await assertObjectDeleted(adminPend.client, 'centre-assets', pendPath, 'Verify pending asset deleted')

    // 2. Cross-centre mutations by pending admin against Beta asset must be denied
    const betaPath = `${betaId}/assets/${fx.runId}-beta-logo.png`
    const { error: betaUpErr } = await adminB.client.storage
      .from('centre-assets')
      .upload(betaPath, MINIMAL_PNG_BYTES, { contentType: 'image/png', upsert: false })
    assert.equal(betaUpErr, null, `Admin B upload failed: ${betaUpErr?.message}`)
    trackObject(fx.tracker, 'centre-assets', betaPath)

    const crossUploadPath = `${betaId}/assets/${fx.runId}-cross-hijack.png`
    const crossUpRes = await adminPend.client.storage
      .from('centre-assets')
      .upload(crossUploadPath, MINIMAL_PNG_BYTES, { contentType: 'image/png', upsert: false })
    if (!crossUpRes.error) {
      trackObject(fx.tracker, 'centre-assets', crossUploadPath)
    }
    assert.notEqual(crossUpRes.error, null, 'Cross-centre centre-assets upload by pending admin must fail')

    const crossUpdRes = await adminPend.client.storage
      .from('centre-assets')
      .update(betaPath, updatedPng, { contentType: 'image/png' })
    assert.notEqual(crossUpdRes.error, null, 'Cross-centre centre-assets update by pending admin must fail')

    const crossDelRes = await adminPend.client.storage.from('centre-assets').remove([betaPath])
    assertRemoveDenied(crossDelRes, 'Pending admin deleting Beta centre asset')
    await assertObjectExists(
      adminB.client,
      'centre-assets',
      betaPath,
      'Verify Beta asset still exists after cross-centre delete attempt'
    )

    // 3. Suspended centre admin cannot upload, update, or delete suspended centre assets
    const suspUploadPath = `${suspendedId}/assets/${fx.runId}-susp-new.png`
    const suspUpRes = await adminSusp.client.storage
      .from('centre-assets')
      .upload(suspUploadPath, MINIMAL_PNG_BYTES, { contentType: 'image/png', upsert: false })
    if (!suspUpRes.error) {
      trackObject(fx.tracker, 'centre-assets', suspUploadPath)
    }
    assert.notEqual(suspUpRes.error, null, 'Suspended centre admin upload must fail')

    const suspUpdRes = await adminSusp.client.storage
      .from('centre-assets')
      .update(fx.seededSuspendedAssetPath, updatedPng, { contentType: 'image/png' })
    assert.notEqual(suspUpdRes.error, null, 'Suspended centre admin update must fail')

    const suspDelRes = await adminSusp.client.storage
      .from('centre-assets')
      .remove([fx.seededSuspendedAssetPath])
    assertRemoveDenied(suspDelRes, 'Suspended centre admin deleting seeded asset')
    await assertObjectExists(
      adminB.client,
      'centre-assets',
      fx.seededSuspendedAssetPath,
      'Verify seeded suspended asset still exists after suspended admin delete attempt'
    )

    // 4. Active Centre Admin A retains upload, update, and delete on own centre assets
    const activePath = `${alphaId}/assets/${fx.runId}-alpha-logo.png`
    const { error: actUpErr } = await adminA.client.storage
      .from('centre-assets')
      .upload(activePath, MINIMAL_PNG_BYTES, { contentType: 'image/png', upsert: false })
    assert.equal(actUpErr, null, `Active admin upload failed: ${actUpErr?.message}`)
    trackObject(fx.tracker, 'centre-assets', activePath)

    const { error: actUpdErr } = await adminA.client.storage
      .from('centre-assets')
      .update(activePath, updatedPng, { contentType: 'image/png' })
    assert.equal(actUpdErr, null, `Active admin update failed: ${actUpdErr?.message}`)

    const actDelRes = await adminA.client.storage.from('centre-assets').remove([activePath])
    assert.equal(actDelRes.error, null, `Active admin delete failed: ${actDelRes.error?.message}`)
    assert.equal(actDelRes.data?.length, 1, 'Expected active admin to delete 1 own asset')
    await assertObjectDeleted(adminA.client, 'centre-assets', activePath, 'Verify active asset deleted')
  })

  await t.test('D. MIME type and 10 MiB size-limit validation against live Storage API', async () => {
    const { alphaId } = fx.centres
    const { adminA, teacherA1, studentA1 } = fx.sessions

    // 1. centre-assets allows image/jpeg, image/png, image/webp; rejects image/svg+xml & application/pdf
    const svgAssetPath = `${alphaId}/assets/${fx.runId}-disallowed.svg`
    const svgRes = await adminA.client.storage
      .from('centre-assets')
      .upload(svgAssetPath, MINIMAL_SVG_BYTES, { contentType: 'image/svg+xml', upsert: false })
    if (!svgRes.error) {
      trackObject(fx.tracker, 'centre-assets', svgAssetPath)
    }
    assert.notEqual(svgRes.error, null, 'centre-assets must reject image/svg+xml')

    const pdfAssetPath = `${alphaId}/assets/${fx.runId}-disallowed.pdf`
    const pdfAssetRes = await adminA.client.storage
      .from('centre-assets')
      .upload(pdfAssetPath, MINIMAL_PDF_BYTES, { contentType: 'application/pdf', upsert: false })
    if (!pdfAssetRes.error) {
      trackObject(fx.tracker, 'centre-assets', pdfAssetPath)
    }
    assert.notEqual(pdfAssetRes.error, null, 'centre-assets must reject application/pdf')

    // 2. centre-assets 10 MiB file_size_limit: 10 MiB + 1 byte must be rejected
    const oversizedPath = `${alphaId}/assets/${fx.runId}-oversized.png`
    const oversizedPayload = createOversizedPngBytes()
    const sizeRes = await adminA.client.storage
      .from('centre-assets')
      .upload(oversizedPath, oversizedPayload, { contentType: 'image/png', upsert: false })
    if (!sizeRes.error) {
      trackObject(fx.tracker, 'centre-assets', oversizedPath)
    }
    assert.notEqual(sizeRes.error, null, 'centre-assets must reject files exceeding 10 MiB limit')

    // 3. study-materials allows application/pdf; rejects image/svg+xml
    const validMatPath = `${alphaId}/materials/${adminA.userId}/${fx.runId}-valid.pdf`
    const validMatRes = await adminA.client.storage
      .from('study-materials')
      .upload(validMatPath, MINIMAL_PDF_BYTES, { contentType: 'application/pdf', upsert: false })
    assert.equal(validMatRes.error, null, `study-materials should allow application/pdf: ${validMatRes.error?.message}`)
    trackObject(fx.tracker, 'study-materials', validMatPath)

    const delMatRes = await adminA.client.storage.from('study-materials').remove([validMatPath])
    assert.equal(delMatRes.error, null, `study-materials cleanup failed: ${delMatRes.error?.message}`)
    assert.equal(delMatRes.data?.length, 1, 'Expected Centre Admin A to delete 1 study-materials object')
    await assertObjectDeleted(
      adminA.client,
      'study-materials',
      validMatPath,
      'Verify deleted study-materials object is no longer downloadable'
    )

    const badMatPath = `${alphaId}/materials/${adminA.userId}/${fx.runId}-disallowed.svg`
    const badMatRes = await adminA.client.storage
      .from('study-materials')
      .upload(badMatPath, MINIMAL_SVG_BYTES, { contentType: 'image/svg+xml', upsert: false })
    if (!badMatRes.error) {
      trackObject(fx.tracker, 'study-materials', badMatPath)
    }
    assert.notEqual(badMatRes.error, null, 'study-materials must reject image/svg+xml')

    // 4. payment-proofs allows image/png; rejects image/svg+xml
    const validPayPath = `${alphaId}/payment-proofs/${fx.runId}-receipt.png`
    const validPayRes = await adminA.client.storage
      .from('payment-proofs')
      .upload(validPayPath, MINIMAL_PNG_BYTES, { contentType: 'image/png', upsert: false })
    assert.equal(validPayRes.error, null, `payment-proofs should allow image/png: ${validPayRes.error?.message}`)
    trackObject(fx.tracker, 'payment-proofs', validPayPath)

    const badPayPath = `${alphaId}/payment-proofs/${fx.runId}-disallowed.svg`
    const badPayRes = await adminA.client.storage
      .from('payment-proofs')
      .upload(badPayPath, MINIMAL_SVG_BYTES, { contentType: 'image/svg+xml', upsert: false })
    if (!badPayRes.error) {
      trackObject(fx.tracker, 'payment-proofs', badPayPath)
    }
    assert.notEqual(badPayRes.error, null, 'payment-proofs must reject image/svg+xml')

    // 5. assignments allows all 13 curated MIME types; rejects text/html & image/svg+xml (0014 SEC-003)
    const allowedMimePayloads: Array<{ ext: string; mime: string; bytes: Uint8Array }> = [
      { ext: 'pdf', mime: 'application/pdf', bytes: MINIMAL_PDF_BYTES },
      { ext: 'doc', mime: 'application/msword', bytes: MINIMAL_OLE2_BYTES },
      {
        ext: 'docx',
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        bytes: MINIMAL_ZIP_BYTES,
      },
      { ext: 'ppt', mime: 'application/vnd.ms-powerpoint', bytes: MINIMAL_OLE2_BYTES },
      {
        ext: 'pptx',
        mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        bytes: MINIMAL_ZIP_BYTES,
      },
      { ext: 'xls', mime: 'application/vnd.ms-excel', bytes: MINIMAL_OLE2_BYTES },
      {
        ext: 'xlsx',
        mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        bytes: MINIMAL_ZIP_BYTES,
      },
      { ext: 'txt', mime: 'text/plain', bytes: MINIMAL_TEXT_BYTES },
      { ext: 'zip', mime: 'application/zip', bytes: MINIMAL_ZIP_BYTES },
      { ext: 'zip', mime: 'application/x-zip-compressed', bytes: MINIMAL_ZIP_BYTES },
      { ext: 'jpg', mime: 'image/jpeg', bytes: MINIMAL_JPEG_BYTES },
      { ext: 'png', mime: 'image/png', bytes: MINIMAL_PNG_BYTES },
      { ext: 'webp', mime: 'image/webp', bytes: MINIMAL_WEBP_BYTES },
    ]
    for (const [idx, sample] of allowedMimePayloads.entries()) {
      await assertAllowedUploadAndCleanup(
        teacherA1.client,
        adminA.client,
        adminA.client,
        fx.tracker,
        'assignments',
        `${alphaId}/assignments/${fx.runId}-mime-${idx + 1}.${sample.ext}`,
        sample.bytes,
        sample.mime
      )
    }
    await assertRejectedMimeUpload(
      teacherA1.client,
      fx.tracker,
      'assignments',
      `${alphaId}/assignments/${fx.runId}-disallowed.html`,
      MINIMAL_HTML_BYTES,
      'text/html'
    )
    await assertRejectedMimeUpload(
      teacherA1.client,
      fx.tracker,
      'assignments',
      `${alphaId}/assignments/${fx.runId}-disallowed.svg`,
      MINIMAL_SVG_BYTES,
      'image/svg+xml'
    )

    // 6. assignment-submissions allows all 13 curated MIME types for enrolled student &
    //    published assignment; rejects text/html & image/svg+xml via MIME policy (0014 SEC-003)
    const { data: mimeAsg, error: mimeAsgErr } = await teacherA1.client
      .from('assignments')
      .insert({
        centre_id: alphaId,
        class_id: fx.classAlphaId,
        title: `MIME Policy Check ${fx.runId}`,
        is_published: true,
        created_by: teacherA1.userId,
      })
      .select('id')
      .single()
    assert.equal(mimeAsgErr, null, `Teacher A1 MIME assignment insert failed: ${mimeAsgErr?.message}`)
    assert.ok(mimeAsg?.id)
    fx.tracker.assignmentIds.push(mimeAsg.id)

    for (const [idx, sample] of allowedMimePayloads.entries()) {
      await assertAllowedUploadAndCleanup(
        studentA1.client,
        studentA1.client,
        adminA.client,
        fx.tracker,
        'assignment-submissions',
        `${alphaId}/submissions/${studentA1.userId}/${mimeAsg.id}/${fx.runId}-mime-${idx + 1}.${sample.ext}`,
        sample.bytes,
        sample.mime
      )
    }
    await assertRejectedMimeUpload(
      studentA1.client,
      fx.tracker,
      'assignment-submissions',
      `${alphaId}/submissions/${studentA1.userId}/${mimeAsg.id}/${fx.runId}-disallowed.html`,
      MINIMAL_HTML_BYTES,
      'text/html'
    )
    await assertRejectedMimeUpload(
      studentA1.client,
      fx.tracker,
      'assignment-submissions',
      `${alphaId}/submissions/${studentA1.userId}/${mimeAsg.id}/${fx.runId}-disallowed.svg`,
      MINIMAL_SVG_BYTES,
      'image/svg+xml'
    )
  })

  await t.test('E. Study-material ownership: other teacher denied, uploader teacher permitted', async () => {
    const { alphaId } = fx.centres
    const { adminA, teacherA1, teacherA2 } = fx.sessions

    const t2MatPath = `${alphaId}/materials/${teacherA2.userId}/${fx.runId}-t2-notes.pdf`
    const { error: upErr } = await teacherA2.client.storage
      .from('study-materials')
      .upload(t2MatPath, MINIMAL_PDF_BYTES, { contentType: 'application/pdf', upsert: false })
    assert.equal(upErr, null, `Teacher A2 study-materials upload failed: ${upErr?.message}`)
    trackObject(fx.tracker, 'study-materials', t2MatPath)

    // 1. Teacher A1 in the same centre cannot delete Teacher A2's study-materials object
    const t1DelRes = await teacherA1.client.storage.from('study-materials').remove([t2MatPath])
    assertRemoveDenied(t1DelRes, 'Teacher A1 deleting Teacher A2 study-materials object')
    await assertObjectExists(
      teacherA2.client,
      'study-materials',
      t2MatPath,
      'Verify Teacher A2 study-materials object remains downloadable after Teacher A1 delete attempt'
    )

    // 2. Uploader Teacher A2 can delete their own study-materials object
    const t2DelRes = await teacherA2.client.storage.from('study-materials').remove([t2MatPath])
    assert.equal(t2DelRes.error, null, `Uploader Teacher A2 delete failed: ${t2DelRes.error?.message}`)
    assert.equal(t2DelRes.data?.length, 1, 'Expected Teacher A2 to delete 1 own study-materials object')
    await assertObjectDeleted(
      adminA.client,
      'study-materials',
      t2MatPath,
      'Verify deleted Teacher A2 study-materials object is no longer downloadable'
    )
  })
})
