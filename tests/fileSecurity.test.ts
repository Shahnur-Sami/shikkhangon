import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ASSIGNMENT_ACCEPT,
  ASSIGNMENT_ALLOWED_MIME_TYPES,
  CENTRE_ASSET_ACCEPT,
  CENTRE_ASSET_ALLOWED_MIME_TYPES,
  STUDY_MATERIAL_ACCEPT,
  STUDY_MATERIAL_ALLOWED_MIME_TYPES,
  hasPdfSignature,
  normalizeMimeType,
  validatePreviewPayload,
  validateUploadFile,
} from '../src/lib/fileSecurity.ts'

test('hasPdfSignature checks exact %PDF- prefix bytes', () => {
  const validPdf = new TextEncoder().encode('%PDF-1.7\n1 0 obj')
  const htmlSpoof = new TextEncoder().encode('<!DOCTYPE html><html><script>alert(1)</script></html>')
  const svgSpoof = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>')
  const shortBytes = new TextEncoder().encode('%PDF')

  assert.equal(hasPdfSignature(validPdf), true)
  assert.equal(hasPdfSignature(htmlSpoof), false)
  assert.equal(hasPdfSignature(svgSpoof), false)
  assert.equal(hasPdfSignature(shortBytes), false)
  assert.equal(hasPdfSignature(new Uint8Array()), false)
})

test('validatePreviewPayload enforces Content-Type and PDF header bytes rather than extension', () => {
  const validPdfBytes = new TextEncoder().encode('%PDF-1.4\n%test')
  const spoofedPdfBytes = new TextEncoder().encode('<html><body>XSS</body></html>')
  const imageBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47])

  assert.deepEqual(
    validatePreviewPayload({ contentType: 'application/pdf', bytes: validPdfBytes }),
    { valid: true, kind: 'pdf', mimeType: 'application/pdf' }
  )

  assert.deepEqual(
    validatePreviewPayload({ contentType: 'application/pdf; charset=binary', bytes: validPdfBytes }),
    { valid: true, kind: 'pdf', mimeType: 'application/pdf' }
  )

  const invalidSig = validatePreviewPayload({
    contentType: 'application/pdf',
    bytes: spoofedPdfBytes,
  })
  assert.equal(invalidSig.valid, false)

  const htmlRejected = validatePreviewPayload({
    contentType: 'text/html; charset=utf-8',
    bytes: spoofedPdfBytes,
  })
  assert.equal(htmlRejected.valid, false)

  const svgRejected = validatePreviewPayload({
    contentType: 'image/svg+xml',
    bytes: new TextEncoder().encode('<svg/>'),
  })
  assert.equal(svgRejected.valid, false)

  const missingHeaderRejected = validatePreviewPayload({
    contentType: '',
    bytes: validPdfBytes,
  })
  assert.equal(missingHeaderRejected.valid, false)

  assert.deepEqual(
    validatePreviewPayload({ contentType: 'image/png', bytes: imageBytes }),
    { valid: true, kind: 'image', mimeType: 'image/png' }
  )
  assert.deepEqual(
    validatePreviewPayload({ contentType: 'image/jpeg', bytes: imageBytes }),
    { valid: true, kind: 'image', mimeType: 'image/jpeg' }
  )
  assert.deepEqual(
    validatePreviewPayload({ contentType: 'image/webp', bytes: imageBytes }),
    { valid: true, kind: 'image', mimeType: 'image/webp' }
  )

  const emptyImg = validatePreviewPayload({ contentType: 'image/png', bytes: new Uint8Array() })
  assert.equal(emptyImg.valid, false)
})

test('validateUploadFile aligns all buckets with Storage allowlists and blocks SVG/HTML', () => {
  assert.equal(ASSIGNMENT_ALLOWED_MIME_TYPES.length, 13)

  for (const mime of ASSIGNMENT_ALLOWED_MIME_TYPES) {
    assert.equal(
      validateUploadFile({ name: 'sample.bin', type: mime }, 'assignments').valid,
      true,
      `Expected ${mime} to be allowed for assignments`
    )
    assert.equal(
      validateUploadFile({ name: 'sample.bin', type: mime }, 'assignmentSubmissions').valid,
      true,
      `Expected ${mime} to be allowed for assignmentSubmissions`
    )
  }

  for (const mime of STUDY_MATERIAL_ALLOWED_MIME_TYPES) {
    assert.equal(
      validateUploadFile({ name: 'notes.bin', type: mime }, 'studyMaterials').valid,
      true,
      `Expected ${mime} to be allowed for studyMaterials`
    )
  }

  for (const mime of CENTRE_ASSET_ALLOWED_MIME_TYPES) {
    assert.equal(
      validateUploadFile({ name: 'logo.bin', type: mime }, 'centreAssets').valid,
      true,
      `Expected ${mime} to be allowed for centreAssets`
    )
  }

  for (const bucket of [
    'studyMaterials',
    'assignments',
    'assignmentSubmissions',
    'centreAssets',
  ] as const) {
    assert.equal(
      validateUploadFile({ name: 'vector.svg', type: 'image/svg+xml' }, bucket).valid,
      false
    )
    assert.equal(
      validateUploadFile({ name: 'disguised.svg', type: 'image/png' }, bucket).valid,
      false
    )
    assert.equal(
      validateUploadFile({ name: 'payload.html', type: 'text/html' }, bucket).valid,
      false
    )
  }

  assert.equal(
    validateUploadFile({ name: 'logo.pdf', type: 'application/pdf' }, 'centreAssets').valid,
    false
  )
  assert.equal(normalizeMimeType('TEXT/HTML; charset=utf-8'), 'text/html')
})

test('Upload accept attributes exclude SVG and wildcard image/*', () => {
  for (const accept of [STUDY_MATERIAL_ACCEPT, ASSIGNMENT_ACCEPT, CENTRE_ASSET_ACCEPT]) {
    assert.equal(accept.toLowerCase().includes('svg'), false)
    assert.equal(accept.toLowerCase().includes('image/*'), false)
  }
})
