import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ACADEMIC_MAX_FILE_BYTES,
  ASSIGNMENT_ACCEPT,
  ASSIGNMENT_ALLOWED_MIME_TYPES,
  CENTRE_ASSET_ACCEPT,
  CENTRE_ASSET_ALLOWED_MIME_TYPES,
  CENTRE_ASSET_MAX_FILE_BYTES,
  STUDY_MATERIAL_ACCEPT,
  STUDY_MATERIAL_ALLOWED_MIME_TYPES,
  getPreviewKind,
  hasJpegSignature,
  hasPdfSignature,
  hasPngSignature,
  hasWebpSignature,
  isDisguisedMarkupInPlainText,
  normalizeMimeType,
  sanitizeDownloadFileName,
  validatePreviewPayload,
  validateUploadFile,
  validateUploadFileContent,
} from '../src/lib/fileSecurity.ts'

const PDF_BYTES = new TextEncoder().encode('%PDF-1.7\n1 0 obj\n')
const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52,
])
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
const WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
])
const ZIP_BYTES = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00])
const EMPTY_ZIP_BYTES = new Uint8Array([0x50, 0x4b, 0x05, 0x06, 0x00, 0x00])
const OLE2_BYTES = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00])
const RTF_BYTES = new TextEncoder().encode('{\\rtf1\\ansi\\deff0 Hello}')
const HTML_BYTES = new TextEncoder().encode('<!DOCTYPE html><html><script>alert(1)</script></html>')
const SVG_BYTES = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')

test('Magic-byte signature helpers check exact binary headers', () => {
  assert.equal(hasPdfSignature(PDF_BYTES), true)
  assert.equal(hasPdfSignature(HTML_BYTES), false)
  assert.equal(hasPdfSignature(new TextEncoder().encode('%PDF')), false)
  assert.equal(hasPdfSignature(new Uint8Array()), false)

  assert.equal(hasPngSignature(PNG_BYTES), true)
  assert.equal(hasPngSignature(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), false)
  assert.equal(hasPngSignature(HTML_BYTES), false)

  assert.equal(hasJpegSignature(JPEG_BYTES), true)
  assert.equal(hasJpegSignature(PNG_BYTES), false)

  assert.equal(hasWebpSignature(WEBP_BYTES), true)
  assert.equal(hasWebpSignature(new TextEncoder().encode('RIFF1234AVI ')), false)
})

test('validatePreviewPayload enforces Content-Type and real PDF/PNG/JPEG/WebP magic bytes', () => {
  assert.deepEqual(
    validatePreviewPayload({ contentType: 'application/pdf', bytes: PDF_BYTES }),
    { valid: true, kind: 'pdf', mimeType: 'application/pdf' }
  )
  assert.deepEqual(
    validatePreviewPayload({ contentType: 'application/pdf; charset=binary', bytes: PDF_BYTES }),
    { valid: true, kind: 'pdf', mimeType: 'application/pdf' }
  )

  assert.equal(validatePreviewPayload({ contentType: 'application/pdf', bytes: HTML_BYTES }).valid, false)
  assert.equal(validatePreviewPayload({ contentType: 'text/html; charset=utf-8', bytes: HTML_BYTES }).valid, false)
  assert.equal(validatePreviewPayload({ contentType: 'image/svg+xml', bytes: SVG_BYTES }).valid, false)
  assert.equal(validatePreviewPayload({ contentType: '', bytes: PDF_BYTES }).valid, false)

  assert.deepEqual(
    validatePreviewPayload({ contentType: 'image/png', bytes: PNG_BYTES }),
    { valid: true, kind: 'image', mimeType: 'image/png' }
  )
  assert.deepEqual(
    validatePreviewPayload({ contentType: 'image/jpeg', bytes: JPEG_BYTES }),
    { valid: true, kind: 'image', mimeType: 'image/jpeg' }
  )
  assert.deepEqual(
    validatePreviewPayload({ contentType: 'image/webp', bytes: WEBP_BYTES }),
    { valid: true, kind: 'image', mimeType: 'image/webp' }
  )

  // Reject HTML/SVG or mismatched magic bytes disguised with image Content-Type
  assert.equal(validatePreviewPayload({ contentType: 'image/png', bytes: HTML_BYTES }).valid, false)
  assert.equal(validatePreviewPayload({ contentType: 'image/png', bytes: SVG_BYTES }).valid, false)
  assert.equal(validatePreviewPayload({ contentType: 'image/jpeg', bytes: PNG_BYTES }).valid, false)
  assert.equal(validatePreviewPayload({ contentType: 'image/webp', bytes: PNG_BYTES }).valid, false)
  assert.equal(validatePreviewPayload({ contentType: 'image/png', bytes: new Uint8Array() }).valid, false)
})

test('validateUploadFile aligns extensions, MIMEs, parity, and size limits across all buckets', () => {
  assert.equal(ASSIGNMENT_ALLOWED_MIME_TYPES.length, 13)

  const assignmentSamples: Array<{ name: string; type: string }> = [
    { name: 'hw.pdf', type: 'application/pdf' },
    { name: 'hw.doc', type: 'application/msword' },
    { name: 'hw.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
    { name: 'hw.ppt', type: 'application/vnd.ms-powerpoint' },
    { name: 'hw.pptx', type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
    { name: 'hw.xls', type: 'application/vnd.ms-excel' },
    { name: 'hw.xlsx', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    { name: 'hw.txt', type: 'text/plain' },
    { name: 'hw.zip', type: 'application/zip' },
    { name: 'hw.zip', type: 'application/x-zip-compressed' },
    { name: 'hw.jpg', type: 'image/jpeg' },
    { name: 'hw.png', type: 'image/png' },
    { name: 'hw.webp', type: 'image/webp' },
  ]

  for (const sample of assignmentSamples) {
    const asg = validateUploadFile({ ...sample, size: 1024 }, 'assignments')
    assert.equal(asg.valid, true, `Expected ${sample.name} (${sample.type}) allowed for assignments`)
    const sub = validateUploadFile({ ...sample, size: 1024 }, 'assignmentSubmissions')
    assert.equal(sub.valid, true, `Expected ${sample.name} (${sample.type}) allowed for assignmentSubmissions`)
  }

  const materialSamples: Array<{ name: string; type: string }> = [
    { name: 'notes.pdf', type: 'application/pdf' },
    { name: 'notes.doc', type: 'application/msword' },
    { name: 'notes.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
    { name: 'notes.ppt', type: 'application/vnd.ms-powerpoint' },
    { name: 'notes.pptx', type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
    { name: 'diagram.jpeg', type: 'image/jpeg' },
    { name: 'diagram.png', type: 'image/png' },
    { name: 'diagram.webp', type: 'image/webp' },
  ]
  for (const sample of materialSamples) {
    assert.equal(
      validateUploadFile({ ...sample, size: 2048 }, 'studyMaterials').valid,
      true,
      `Expected ${sample.name} allowed for studyMaterials`
    )
  }

  const centreAssetSamples: Array<{ name: string; type: string }> = [
    { name: 'logo.jpg', type: 'image/jpeg' },
    { name: 'logo.png', type: 'image/png' },
    { name: 'logo.webp', type: 'image/webp' },
  ]
  for (const sample of centreAssetSamples) {
    assert.equal(
      validateUploadFile({ ...sample, size: 2048 }, 'centreAssets').valid,
      true,
      `Expected ${sample.name} allowed for centreAssets`
    )
  }

  assert.equal(normalizeMimeType('TEXT/HTML; charset=utf-8'), 'text/html')
})

test('validateUploadFile rejects mismatched MIME/extension, dangerous/trailing/missing extensions, and invalid sizes', () => {
  // Extension spoofing / mismatched MIME-to-extension
  assert.equal(validateUploadFile({ name: 'sample.bin', type: 'application/pdf', size: 100 }, 'assignments').valid, false)
  assert.equal(validateUploadFile({ name: 'malware.exe', type: 'application/pdf', size: 100 }, 'assignments').valid, false)
  assert.equal(validateUploadFile({ name: 'notes.pdf', type: 'image/png', size: 100 }, 'studyMaterials').valid, false)
  assert.equal(validateUploadFile({ name: 'logo.png', type: 'image/jpeg', size: 100 }, 'centreAssets').valid, false)
  assert.equal(validateUploadFile({ name: 'logo.pdf', type: 'application/pdf', size: 100 }, 'centreAssets').valid, false)

  // Dangerous double extensions, blocked extensions, trailing dot, extensionless
  for (const bucket of ['studyMaterials', 'assignments', 'assignmentSubmissions', 'centreAssets'] as const) {
    assert.equal(validateUploadFile({ name: 'vector.svg', type: 'image/svg+xml', size: 100 }, bucket).valid, false)
    assert.equal(validateUploadFile({ name: 'disguised.svg', type: 'image/png', size: 100 }, bucket).valid, false)
    assert.equal(validateUploadFile({ name: 'evil.svg.png', type: 'image/png', size: 100 }, bucket).valid, false)
    assert.equal(validateUploadFile({ name: 'shell.html.jpg', type: 'image/jpeg', size: 100 }, bucket).valid, false)
    assert.equal(validateUploadFile({ name: 'payload.html', type: 'text/html', size: 100 }, bucket).valid, false)
    assert.equal(validateUploadFile({ name: 'payload.html.', type: 'image/png', size: 100 }, bucket).valid, false)
    assert.equal(validateUploadFile({ name: 'photo.png.', type: 'image/png', size: 100 }, bucket).valid, false)
    assert.equal(validateUploadFile({ name: 'nodot', type: 'image/png', size: 100 }, bucket).valid, false)
    assert.equal(validateUploadFile({ name: '.png', type: 'image/png', size: 100 }, bucket).valid, false)
    assert.equal(validateUploadFile({ name: 'zero.png', type: 'image/png', size: 0 }, bucket).valid, false)
  }

  // Standalone metadata check must NOT approve empty browser MIME by extension alone
  assert.equal(validateUploadFile({ name: 'homework.pdf', type: '', size: 1024 }, 'assignments').valid, false)
  assert.equal(validateUploadFile({ name: 'logo.png', type: '', size: 1024 }, 'centreAssets').valid, false)

  // Exact policy size limits (10 MiB for centreAssets, 50 MiB for academic buckets)
  assert.equal(
    validateUploadFile({ name: 'logo.png', type: 'image/png', size: CENTRE_ASSET_MAX_FILE_BYTES }, 'centreAssets').valid,
    true
  )
  assert.equal(
    validateUploadFile({ name: 'logo.png', type: 'image/png', size: CENTRE_ASSET_MAX_FILE_BYTES + 1 }, 'centreAssets').valid,
    false
  )
  assert.equal(
    validateUploadFile({ name: 'mat.pdf', type: 'application/pdf', size: ACADEMIC_MAX_FILE_BYTES }, 'studyMaterials').valid,
    true
  )
  assert.equal(
    validateUploadFile({ name: 'mat.pdf', type: 'application/pdf', size: ACADEMIC_MAX_FILE_BYTES + 1 }, 'studyMaterials').valid,
    false
  )
  assert.equal(
    validateUploadFile({ name: 'sub.pdf', type: 'application/pdf', size: ACADEMIC_MAX_FILE_BYTES + 1 }, 'assignmentSubmissions').valid,
    false
  )
})

test('validateUploadFileContent verifies binary signatures, text safety, Office formats, and empty browser MIME handling', async () => {
  // Valid signatures across supported families
  const pdfOk = await validateUploadFileContent(
    { name: 'lecture.v1.pdf', type: 'application/pdf', bytes: PDF_BYTES },
    'studyMaterials'
  )
  assert.deepEqual(pdfOk, { valid: true, extension: 'pdf', canonicalMime: 'application/pdf' })

  const pngOk = await validateUploadFileContent(
    { name: 'logo.png', type: 'image/png', bytes: PNG_BYTES },
    'centreAssets'
  )
  assert.equal(pngOk.valid, true)

  const jpgOk = await validateUploadFileContent(
    { name: 'logo.jpg', type: 'image/jpeg', bytes: JPEG_BYTES },
    'centreAssets'
  )
  assert.equal(jpgOk.valid, true)

  const webpOk = await validateUploadFileContent(
    { name: 'logo.webp', type: 'image/webp', bytes: WEBP_BYTES },
    'centreAssets'
  )
  assert.equal(webpOk.valid, true)

  // ZIP / OOXML and legacy Office compatibility
  const zipOk = await validateUploadFileContent(
    { name: 'submission.zip', type: 'application/x-zip-compressed', bytes: EMPTY_ZIP_BYTES },
    'assignmentSubmissions'
  )
  assert.deepEqual(zipOk, { valid: true, extension: 'zip', canonicalMime: 'application/zip' })

  const docxEmptyMimeOk = await validateUploadFileContent(
    { name: 'essay.docx', type: '', bytes: ZIP_BYTES },
    'assignmentSubmissions'
  )
  assert.deepEqual(docxEmptyMimeOk, {
    valid: true,
    extension: 'docx',
    canonicalMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })

  const docOleOk = await validateUploadFileContent(
    { name: 'legacy.doc', type: 'application/msword', bytes: OLE2_BYTES },
    'assignments'
  )
  assert.equal(docOleOk.valid, true)

  const docRtfOk = await validateUploadFileContent(
    { name: 'legacy-rtf.doc', type: 'application/msword', bytes: RTF_BYTES },
    'assignments'
  )
  assert.equal(docRtfOk.valid, true)

  // Valid plain text including UTF-8 Bangla
  const txtOk = await validateUploadFileContent(
    {
      name: 'notes.txt',
      type: 'text/plain',
      bytes: new TextEncoder().encode('শিক্ষাঙ্গন — Class 10 Physics\r\nChapter 1\tNotes'),
    },
    'assignments'
  )
  assert.equal(txtOk.valid, true)

  // Spoofed HTML / SVG / mismatched bytes disguised as allowed files (with declared OR empty MIME)
  assert.equal(
    (await validateUploadFileContent({ name: 'spoof.pdf', type: 'application/pdf', bytes: HTML_BYTES }, 'assignments')).valid,
    false
  )
  assert.equal(
    (await validateUploadFileContent({ name: 'spoof.pdf', type: '', bytes: HTML_BYTES }, 'assignments')).valid,
    false
  )
  assert.equal(
    (await validateUploadFileContent({ name: 'spoof.png', type: 'image/png', bytes: SVG_BYTES }, 'centreAssets')).valid,
    false
  )
  assert.equal(
    (await validateUploadFileContent({ name: 'spoof.jpg', type: 'image/jpeg', bytes: PNG_BYTES }, 'centreAssets')).valid,
    false
  )
  assert.equal(
    (await validateUploadFileContent({ name: 'spoof.webp', type: 'image/webp', bytes: HTML_BYTES }, 'centreAssets')).valid,
    false
  )
  assert.equal(
    (await validateUploadFileContent({ name: 'spoof.docx', type: '', bytes: HTML_BYTES }, 'assignments')).valid,
    false
  )
  assert.equal(
    (await validateUploadFileContent({ name: 'spoof.txt', type: 'text/plain', bytes: HTML_BYTES }, 'assignments')).valid,
    false
  )
  assert.equal(
    (await validateUploadFileContent({ name: 'spoof.txt', type: 'text/plain', bytes: SVG_BYTES }, 'assignments')).valid,
    false
  )
  assert.equal(
    (
      await validateUploadFileContent(
        { name: 'bin.txt', type: 'text/plain', bytes: new Uint8Array([0x4d, 0x5a, 0x00, 0x00]) },
        'assignments'
      )
    ).valid,
    false
  )
})

test('Upload accept attributes exclude SVG and wildcard image/*', () => {
  for (const accept of [STUDY_MATERIAL_ACCEPT, ASSIGNMENT_ACCEPT, CENTRE_ASSET_ACCEPT]) {
    assert.equal(accept.toLowerCase().includes('svg'), false)
    assert.equal(accept.toLowerCase().includes('image/*'), false)
  }
})

test('Magic-byte signature checks reject truncated, malformed, and non-previewable headers', () => {
  assert.equal(hasPdfSignature(new TextEncoder().encode('%PDF-')), false)
  assert.equal(hasPdfSignature(new TextEncoder().encode('%PDF-xxx')), false)
  assert.equal(hasPdfSignature(new TextEncoder().encode('%PDF-9.9')), false)
  assert.equal(hasPdfSignature(new TextEncoder().encode('%PDF-2.0\n')), true)

  const pngMissingIhdr = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d,
    0x49, 0x44, 0x41, 0x54, // IDAT instead of IHDR
  ])
  const pngWithIhdr = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d,
    0x49, 0x48, 0x44, 0x52, // IHDR
  ])
  assert.equal(hasPngSignature(pngMissingIhdr), false)
  assert.equal(hasPngSignature(pngWithIhdr), true)

  assert.equal(hasJpegSignature(new Uint8Array([0xff, 0xd8, 0xff])), false)
  assert.equal(hasJpegSignature(new Uint8Array([0xff, 0xd8, 0xff, 0x00])), false)
  assert.equal(hasJpegSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xff])), false)

  const webpBadChunk = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00,
    0x57, 0x45, 0x42, 0x50, 0x4a, 0x55, 0x4e, 0x4b, // JUNK
  ])
  assert.equal(hasWebpSignature(webpBadChunk), false)

  // GIF is explicitly excluded from preview payload validation
  const gifBytes = new TextEncoder().encode('GIF89a\x01\x00\x01\x00\x00\x00\x00;')
  assert.equal(validatePreviewPayload({ contentType: 'image/gif', bytes: gifBytes }).valid, false)
})

test('sanitizeDownloadFileName strips controls, bidi overrides, path separators, quotes, and caps length', () => {
  assert.equal(sanitizeDownloadFileName(null), 'download')
  assert.equal(sanitizeDownloadFileName('   ...  ', 'fallback.pdf'), 'fallback.pdf')
  assert.equal(sanitizeDownloadFileName('..'), 'download')
  assert.equal(sanitizeDownloadFileName('a/b\\c:d*e?f"g<h>i|j.pdf'), 'a_b_c_d_e_f_g_h_i_j.pdf')
  assert.equal(sanitizeDownloadFileName('notes\r\nSet-Cookie: evil=1\u0000.pdf'), 'notesSet-Cookie_ evil=1.pdf')
  assert.equal(sanitizeDownloadFileName('report\u202efdp.exe'), 'reportfdp.exe')
  assert.equal(sanitizeDownloadFileName('পদার্থবিজ্ঞান অধ্যায় ১.pdf'), 'পদার্থবিজ্ঞান অধ্যায় ১.pdf')

  const longName = `${'a'.repeat(220)}.pdf`
  const sanitizedLong = sanitizeDownloadFileName(longName)
  assert.equal(sanitizedLong.length <= 180, true)
  assert.equal(sanitizedLong.endsWith('.pdf'), true)
})

test('Plain-text markup filter allows legitimate homework notes while blocking disguised HTML/SVG', async () => {
  const homeworkNote = 'Q1: Explain the purpose of <html> and <script> tags in web pages.\nAnswer: They structure and add logic.'
  assert.equal(isDisguisedMarkupInPlainText(homeworkNote), false)
  assert.equal(
    (
      await validateUploadFileContent(
        { name: 'html-homework.txt', type: 'text/plain', bytes: new TextEncoder().encode(homeworkNote) },
        'assignments'
      )
    ).valid,
    true
  )

  const disguisedPayloads = [
    '<!DOCTYPE html><html><body>hi</body></html>',
    '  <?xml version="1.0"?><svg></svg>',
    'Hello <script>alert(1)</script>',
    'a <script>alert(1)</script >',
    'Notes <script src="https://evil.example/x.js">',
    '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
    'See <img src=x onerror=alert(1)>',
    'a <details open ontoggle=alert(1)>',
    'a <iframe src="https://evil.example">',
    'a <object data="x.svg">',
    'a <embed src="x.swf">',
    'a <meta http-equiv="refresh" content="0;url=https://evil.example">',
    'a <style>body{display:none}</style>',
    'a <link href="https://evil.example/a.css">',
    'a <a href="javascript:alert(1)">click</a>',
    '<html><head></head><body>x</body></html>',
  ]
  for (const payload of disguisedPayloads) {
    assert.equal(isDisguisedMarkupInPlainText(payload), true, `Expected payload blocked: ${payload}`)
    assert.equal(
      (
        await validateUploadFileContent(
          { name: 'bad.txt', type: 'text/plain', bytes: new TextEncoder().encode(payload) },
          'assignments'
        )
      ).valid,
      false
    )
  }

  const harmlessNotes = [
    '<html> is the root element of an HTML document.',
    'Use <iframe> for maps, <link> for CSS, and <meta> for viewport configuration.',
  ]
  for (const note of harmlessNotes) {
    assert.equal(isDisguisedMarkupInPlainText(note), false, `Expected harmless note allowed: ${note}`)
  }
})

test('getPreviewKind requires explicit extension and excludes GIF', () => {
  assert.equal(getPreviewKind('pdf'), null)
  assert.equal(getPreviewKind('.pdf'), null)
  assert.equal(getPreviewKind('png'), null)
  assert.equal(getPreviewKind('anim.gif'), null)
  assert.equal(getPreviewKind('PHOTO.GIF'), null)
  assert.equal(getPreviewKind('dir/file.gif'), null)
  assert.equal(getPreviewKind(''), null)
  assert.equal(getPreviewKind(null), null)

  assert.equal(getPreviewKind('notes.pdf'), 'pdf')
  assert.equal(getPreviewKind('diagram.JPG'), 'image')
  assert.equal(getPreviewKind('photo.webp'), 'image')
  assert.equal(getPreviewKind('a.b.png'), 'image')
  assert.equal(getPreviewKind('পদার্থবিজ্ঞান.pdf'), 'pdf')
})

test('Truncated PNG/WebP, invalid IHDR length, and invalid JPEG markers are rejected', () => {
  assert.equal(hasPngSignature(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00])), false)

  const pngBadIhdrLength = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0e, // wrong length (expected 13 = 0x0d)
    0x49, 0x48, 0x44, 0x52,
  ])
  assert.equal(hasPngSignature(pngBadIhdrLength), false)

  const webpTruncated = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00,
    0x57, 0x45, 0x42, 0x50, // only 12 bytes
  ])
  assert.equal(hasWebpSignature(webpTruncated), false)

  // Invalid JPEG markers (reserved/SOI/EOI/fill) vs real markers
  for (const badMarker of [0x00, 0x10, 0xbf, 0xd8, 0xd9, 0xff]) {
    assert.equal(hasJpegSignature(new Uint8Array([0xff, 0xd8, 0xff, badMarker])), false)
  }
  for (const goodMarker of [0xc0, 0xdb, 0xe0, 0xe1, 0xfe]) {
    assert.equal(hasJpegSignature(new Uint8Array([0xff, 0xd8, 0xff, goodMarker])), true)
  }
})

test('sanitizeDownloadFileName handles C1 controls, ALM, Windows reserved names, and surrogate pairs', () => {
  assert.equal(sanitizeDownloadFileName('note\u0085\u009b\u061c.pdf'), 'note.pdf')
  assert.equal(sanitizeDownloadFileName('CON'), '_CON')
  assert.equal(sanitizeDownloadFileName('con.pdf'), '_con.pdf')
  assert.equal(sanitizeDownloadFileName('NUL.txt'), '_NUL.txt')
  assert.equal(sanitizeDownloadFileName('COM1.tar.gz'), '_COM1.tar.gz')
  assert.equal(sanitizeDownloadFileName('lpt9.pdf'), '_lpt9.pdf')

  // Emoji truncation must not split a UTF-16 surrogate pair
  const emojiLong = `${'a'.repeat(175)}😀${'b'.repeat(20)}.pdf`
  const truncated = sanitizeDownloadFileName(emojiLong)
  assert.equal(truncated.endsWith('.pdf'), true)
  for (let i = 0; i < truncated.length; i++) {
    const code = truncated.charCodeAt(i)
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = truncated.charCodeAt(i + 1)
      assert.equal(next >= 0xdc00 && next <= 0xdfff, true, 'High surrogate must be followed by low surrogate')
    }
  }
})
