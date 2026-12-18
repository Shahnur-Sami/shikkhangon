export type UploadPolicyBucket =
  | 'studyMaterials'
  | 'assignments'
  | 'assignmentSubmissions'
  | 'centreAssets'

export const ACADEMIC_MAX_FILE_BYTES = 50 * 1024 * 1024 // 50 MiB
export const CENTRE_ASSET_MAX_FILE_BYTES = 10 * 1024 * 1024 // 10 MiB

export const STUDY_MATERIAL_ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

export const STUDY_MATERIAL_ALLOWED_EXTENSIONS = [
  'pdf',
  'doc',
  'docx',
  'ppt',
  'pptx',
  'jpg',
  'jpeg',
  'png',
  'webp',
] as const

export const STUDY_MATERIAL_ACCEPT = '.pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png,.webp'

export const ASSIGNMENT_ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'application/zip',
  'application/x-zip-compressed',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

export const ASSIGNMENT_ALLOWED_EXTENSIONS = [
  'pdf',
  'doc',
  'docx',
  'ppt',
  'pptx',
  'xls',
  'xlsx',
  'txt',
  'zip',
  'jpg',
  'jpeg',
  'png',
  'webp',
] as const

export const ASSIGNMENT_ACCEPT = '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,.jpg,.jpeg,.png,.webp'

export const CENTRE_ASSET_ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

export const CENTRE_ASSET_ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const

export const CENTRE_ASSET_ACCEPT = 'image/png,image/jpeg,image/webp'

export const PREVIEWABLE_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

const BLOCKED_EXTENSIONS = new Set([
  'svg',
  'svgz',
  'html',
  'htm',
  'xhtml',
  'js',
  'mjs',
  'cjs',
  'jsx',
  'ts',
  'tsx',
  'php',
  'phtml',
  'asp',
  'aspx',
  'jsp',
  'exe',
  'dll',
  'msi',
  'bat',
  'cmd',
  'ps1',
  'vbs',
  'sh',
  'scr',
  'xml',
])

const EXTENSION_MIME_COMPATIBILITY: Record<
  string,
  { canonicalMime: string; allowedMimes: readonly string[] }
> = {
  pdf: {
    canonicalMime: 'application/pdf',
    allowedMimes: ['application/pdf'],
  },
  doc: {
    canonicalMime: 'application/msword',
    allowedMimes: ['application/msword'],
  },
  docx: {
    canonicalMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    allowedMimes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  },
  ppt: {
    canonicalMime: 'application/vnd.ms-powerpoint',
    allowedMimes: ['application/vnd.ms-powerpoint'],
  },
  pptx: {
    canonicalMime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    allowedMimes: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  },
  xls: {
    canonicalMime: 'application/vnd.ms-excel',
    allowedMimes: ['application/vnd.ms-excel'],
  },
  xlsx: {
    canonicalMime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    allowedMimes: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  },
  txt: {
    canonicalMime: 'text/plain',
    allowedMimes: ['text/plain'],
  },
  zip: {
    canonicalMime: 'application/zip',
    allowedMimes: ['application/zip', 'application/x-zip-compressed'],
  },
  jpg: {
    canonicalMime: 'image/jpeg',
    allowedMimes: ['image/jpeg'],
  },
  jpeg: {
    canonicalMime: 'image/jpeg',
    allowedMimes: ['image/jpeg'],
  },
  png: {
    canonicalMime: 'image/png',
    allowedMimes: ['image/png'],
  },
  webp: {
    canonicalMime: 'image/webp',
    allowedMimes: ['image/webp'],
  },
}

const UPLOAD_POLICIES: Record<
  UploadPolicyBucket,
  { mimes: readonly string[]; extensions: readonly string[]; maxBytes: number; label: string }
> = {
  studyMaterials: {
    mimes: STUDY_MATERIAL_ALLOWED_MIME_TYPES,
    extensions: STUDY_MATERIAL_ALLOWED_EXTENSIONS,
    maxBytes: ACADEMIC_MAX_FILE_BYTES,
    label: 'PDF, Word, PowerPoint, JPG, PNG, or WebP (max 50 MB)',
  },
  assignments: {
    mimes: ASSIGNMENT_ALLOWED_MIME_TYPES,
    extensions: ASSIGNMENT_ALLOWED_EXTENSIONS,
    maxBytes: ACADEMIC_MAX_FILE_BYTES,
    label: 'PDF, Word, PowerPoint, Excel, TXT, ZIP, JPG, PNG, or WebP (max 50 MB)',
  },
  assignmentSubmissions: {
    mimes: ASSIGNMENT_ALLOWED_MIME_TYPES,
    extensions: ASSIGNMENT_ALLOWED_EXTENSIONS,
    maxBytes: ACADEMIC_MAX_FILE_BYTES,
    label: 'PDF, Word, PowerPoint, Excel, TXT, ZIP, JPG, PNG, or WebP (max 50 MB)',
  },
  centreAssets: {
    mimes: CENTRE_ASSET_ALLOWED_MIME_TYPES,
    extensions: CENTRE_ASSET_ALLOWED_EXTENSIONS,
    maxBytes: CENTRE_ASSET_MAX_FILE_BYTES,
    label: 'PNG, JPEG, or WebP images (max 10 MB)',
  },
}

export function normalizeMimeType(contentType: string | null | undefined): string {
  if (!contentType) return ''
  return contentType.split(';')[0]?.trim().toLowerCase() ?? ''
}

function startsWithBytes(bytes: Uint8Array, prefix: readonly number[]): boolean {
  if (bytes.length < prefix.length) return false
  for (let i = 0; i < prefix.length; i++) {
    if (bytes[i] !== prefix[i]) return false
  }
  return true
}

export function hasPdfSignature(bytes: Uint8Array): boolean {
  // PDF files begin with ASCII "%PDF-"
  return startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])
}

export function hasPngSignature(bytes: Uint8Array): boolean {
  // PNG 8-byte magic header: 89 50 4E 47 0D 0A 1A 0A
  return startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
}

export function hasJpegSignature(bytes: Uint8Array): boolean {
  // JPEG SOI + marker prefix: FF D8 FF
  return startsWithBytes(bytes, [0xff, 0xd8, 0xff])
}

export function hasWebpSignature(bytes: Uint8Array): boolean {
  // RIFF....WEBP
  return (
    bytes.length >= 12 &&
    startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  )
}

export function hasZipSignature(bytes: Uint8Array, allowEmptyArchive = true): boolean {
  if (startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04])) return true
  if (startsWithBytes(bytes, [0x50, 0x4b, 0x07, 0x08])) return true
  return allowEmptyArchive && startsWithBytes(bytes, [0x50, 0x4b, 0x05, 0x06])
}

export function hasOle2Signature(bytes: Uint8Array): boolean {
  return startsWithBytes(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
}

export function hasRtfSignature(bytes: Uint8Array): boolean {
  return startsWithBytes(bytes, [0x7b, 0x5c, 0x72, 0x74, 0x66])
}

const DISGUISED_MARKUP_RE =
  /^\s*(?:<!doctype\s+html|<html\b|<svg\b|<script\b)|<(?:script|svg)\b|<html\b|<!doctype\s+html/i

function decodeTextSample(bytes: Uint8Array): string {
  const start =
    bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(start))
}

function isSafePlainTextSample(bytes: Uint8Array): { valid: true } | { valid: false; reason: string } {
  if (bytes.length === 0) {
    return { valid: false, reason: 'File cannot be empty.' }
  }
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]
    if (b === 0x00) {
      return { valid: false, reason: 'Binary content is not allowed in plain-text files.' }
    }
    if (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d && b !== 0x0c) {
      return { valid: false, reason: 'Unsupported control bytes found in plain-text file.' }
    }
  }
  const text = decodeTextSample(bytes)
  if (DISGUISED_MARKUP_RE.test(text)) {
    return { valid: false, reason: 'HTML or SVG markup cannot be uploaded as plain text.' }
  }
  return { valid: true }
}

function parseValidatedExtension(
  fileName: string
): { valid: true; ext: string } | { valid: false; reason: string } {
  if (!fileName || /[\x00-\x1f/\\]/.test(fileName)) {
    return { valid: false, reason: 'Invalid filename.' }
  }
  if (/\s$/.test(fileName) || fileName.endsWith('.')) {
    return { valid: false, reason: 'Filename must have a valid extension and cannot end with a dot.' }
  }
  const lastDot = fileName.lastIndexOf('.')
  if (lastDot <= 0 || lastDot === fileName.length - 1) {
    return { valid: false, reason: 'File must include a valid extension.' }
  }

  const segments = fileName.toLowerCase().split('.')
  const ext = segments[segments.length - 1]?.trim() ?? ''
  if (!ext || BLOCKED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      reason: `File type ".${ext || 'unknown'}" is blocked.`,
    }
  }

  // Catch dangerous double-extension tricks like payload.svg.png or shell.html.pdf
  for (let i = 1; i < segments.length - 1; i++) {
    const inner = segments[i]?.trim()
    if (inner && BLOCKED_EXTENSIONS.has(inner)) {
      return {
        valid: false,
        reason: `Dangerous compound extension ".${inner}.${ext}" is blocked.`,
      }
    }
  }

  return { valid: true, ext }
}

export type UploadValidationResult =
  | { valid: true; extension: string; canonicalMime: string }
  | { valid: false; reason: string }

export interface ValidateUploadFileOptions {
  /**
   * Only set when immediately followed by await validateUploadFileContent(file, policy).
   * Standalone metadata calls never approve empty browser MIME types by extension alone.
   */
  allowEmptyMimeForContentCheck?: boolean
}

export function validateUploadFile(
  file: { name: string; type?: string | null; size?: number | null },
  bucketPolicy: UploadPolicyBucket,
  options: ValidateUploadFileOptions = {}
): UploadValidationResult {
  const policy = UPLOAD_POLICIES[bucketPolicy]
  const parsed = parseValidatedExtension(file.name)
  if (!parsed.valid) {
    return {
      valid: false,
      reason: `${parsed.reason} Allowed formats: ${policy.label}.`,
    }
  }

  const { ext } = parsed
  if (!policy.extensions.includes(ext)) {
    return {
      valid: false,
      reason: `Unsupported file extension ".${ext}". Allowed formats: ${policy.label}.`,
    }
  }

  const compat = EXTENSION_MIME_COMPATIBILITY[ext]
  if (!compat) {
    return {
      valid: false,
      reason: `Unsupported file extension ".${ext}". Allowed formats: ${policy.label}.`,
    }
  }

  if (typeof file.size !== 'number' || !Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      reason: 'File cannot be empty (0 bytes).',
    }
  }

  if (file.size > policy.maxBytes) {
    const limitMb = Math.round(policy.maxBytes / (1024 * 1024))
    return {
      valid: false,
      reason: `File exceeds the ${limitMb} MB size limit for this bucket.`,
    }
  }

  const mime = normalizeMimeType(file.type)
  if (!mime) {
    if (!options.allowEmptyMimeForContentCheck) {
      return {
        valid: false,
        reason: 'Missing file MIME type. Content verification is required before upload.',
      }
    }
    return {
      valid: true,
      extension: ext,
      canonicalMime: compat.canonicalMime,
    }
  }

  if (!policy.mimes.includes(mime)) {
    return {
      valid: false,
      reason: `Unsupported file type (${mime}). Allowed formats: ${policy.label}.`,
    }
  }

  if (!compat.allowedMimes.includes(mime)) {
    return {
      valid: false,
      reason: `File extension ".${ext}" does not match declared MIME type (${mime}).`,
    }
  }

  return {
    valid: true,
    extension: ext,
    canonicalMime: compat.canonicalMime,
  }
}

export interface UploadContentInput {
  name: string
  type?: string | null
  size?: number | null
  slice?: (start?: number, end?: number) => Blob
  arrayBuffer?: () => Promise<ArrayBuffer>
  bytes?: Uint8Array | (() => Promise<Uint8Array>)
}

async function readInitialBytes(file: UploadContentInput, maxBytes = 8192): Promise<Uint8Array> {
  if (file.bytes instanceof Uint8Array) {
    return file.bytes.subarray(0, maxBytes)
  }
  if (typeof file.slice === 'function') {
    const buf = await file.slice(0, maxBytes).arrayBuffer()
    return new Uint8Array(buf)
  }
  if (typeof file.arrayBuffer === 'function') {
    const buf = await file.arrayBuffer()
    return new Uint8Array(buf).subarray(0, maxBytes)
  }
  if (typeof file.bytes === 'function') {
    const buf = await file.bytes()
    return buf.subarray(0, maxBytes)
  }
  throw new Error('Unable to read file contents for security validation')
}

export function validateFileBytesForExtension(
  ext: string,
  bytes: Uint8Array
): { valid: true } | { valid: false; reason: string } {
  if (bytes.length === 0) {
    return { valid: false, reason: 'File content is empty.' }
  }

  // Reject disguised HTML/SVG content on binary or text formats upfront
  if (ext !== 'txt') {
    const sampleText = decodeTextSample(bytes.subarray(0, 512))
    if (DISGUISED_MARKUP_RE.test(sampleText)) {
      return {
        valid: false,
        reason: `Disguised HTML or SVG content does not match ".${ext}".`,
      }
    }
  }

  switch (ext) {
    case 'pdf':
      return hasPdfSignature(bytes)
        ? { valid: true }
        : { valid: false, reason: 'Invalid PDF file signature (%PDF- header missing).' }
    case 'png':
      return hasPngSignature(bytes)
        ? { valid: true }
        : { valid: false, reason: 'Invalid PNG file signature.' }
    case 'jpg':
    case 'jpeg':
      return hasJpegSignature(bytes)
        ? { valid: true }
        : { valid: false, reason: 'Invalid JPEG file signature.' }
    case 'webp':
      return hasWebpSignature(bytes)
        ? { valid: true }
        : { valid: false, reason: 'Invalid WebP file signature.' }
    case 'zip':
      return hasZipSignature(bytes, true)
        ? { valid: true }
        : { valid: false, reason: 'Invalid ZIP archive signature.' }
    case 'docx':
    case 'pptx':
    case 'xlsx':
      return hasZipSignature(bytes, false)
        ? { valid: true }
        : { valid: false, reason: `Invalid Office (.${ext}) archive signature.` }
    case 'doc':
      return hasOle2Signature(bytes) || hasRtfSignature(bytes)
        ? { valid: true }
        : { valid: false, reason: 'Invalid Word (.doc) file signature.' }
    case 'ppt':
    case 'xls':
      return hasOle2Signature(bytes)
        ? { valid: true }
        : { valid: false, reason: `Invalid Office (.${ext}) binary signature.` }
    case 'txt':
      return isSafePlainTextSample(bytes)
    default:
      return { valid: false, reason: `Unsupported file signature check for ".${ext}".` }
  }
}

/**
 * Full pre-upload validation combining strict metadata checks and magic-byte
 * content inspection. Safe for empty browser MIME types when bytes verify cleanly.
 */
export async function validateUploadFileContent(
  file: UploadContentInput,
  bucketPolicy: UploadPolicyBucket
): Promise<UploadValidationResult> {
  const effectiveSize = file.size ?? (file.bytes instanceof Uint8Array ? file.bytes.length : null)
  const metaCheck = validateUploadFile(
    { name: file.name, type: file.type, size: effectiveSize },
    bucketPolicy,
    { allowEmptyMimeForContentCheck: true }
  )
  if (!metaCheck.valid) {
    return metaCheck
  }

  let bytes: Uint8Array
  try {
    bytes = await readInitialBytes(file, 8192)
  } catch {
    return { valid: false, reason: 'Unable to read file contents for validation.' }
  }

  const contentCheck = validateFileBytesForExtension(metaCheck.extension, bytes)
  if (!contentCheck.valid) {
    return contentCheck
  }

  return metaCheck
}

export type PreviewValidationResult =
  | { valid: true; kind: 'pdf' | 'image'; mimeType: string }
  | { valid: false; reason: string }

/**
 * Validate preview safety using authoritative Content-Type and real binary magic
 * bytes (PDF, PNG, JPEG, WebP) rather than trusting filename extensions alone.
 */
export function validatePreviewPayload(params: {
  contentType: string | null | undefined
  bytes: Uint8Array
}): PreviewValidationResult {
  const mimeType = normalizeMimeType(params.contentType)
  if (!mimeType) {
    return { valid: false, reason: 'Missing Content-Type header for preview' }
  }

  if (mimeType === 'application/pdf') {
    if (!hasPdfSignature(params.bytes)) {
      return { valid: false, reason: 'Invalid PDF signature (%PDF- header missing)' }
    }
    return { valid: true, kind: 'pdf', mimeType: 'application/pdf' }
  }

  if (mimeType === 'image/png') {
    if (!hasPngSignature(params.bytes)) {
      return { valid: false, reason: 'Invalid PNG signature' }
    }
    return { valid: true, kind: 'image', mimeType: 'image/png' }
  }

  if (mimeType === 'image/jpeg') {
    if (!hasJpegSignature(params.bytes)) {
      return { valid: false, reason: 'Invalid JPEG signature' }
    }
    return { valid: true, kind: 'image', mimeType: 'image/jpeg' }
  }

  if (mimeType === 'image/webp') {
    if (!hasWebpSignature(params.bytes)) {
      return { valid: false, reason: 'Invalid WebP signature' }
    }
    return { valid: true, kind: 'image', mimeType: 'image/webp' }
  }

  return { valid: false, reason: `Unsupported preview MIME type: ${mimeType}` }
}
