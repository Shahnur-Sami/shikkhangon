export type UploadPolicyBucket =
  | 'studyMaterials'
  | 'assignments'
  | 'assignmentSubmissions'
  | 'centreAssets'

export const ACADEMIC_MAX_FILE_BYTES = 50 * 1024 * 1024 // 50 MiB
export const CENTRE_ASSET_MAX_FILE_BYTES = 10 * 1024 * 1024 // 10 MiB
export const PREVIEW_MAX_FILE_BYTES = 20 * 1024 * 1024 // 20 MiB inline preview cap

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
  // PDF files begin with ASCII "%PDF-" followed by a valid major.minor version (e.g. %PDF-1.7, %PDF-2.0)
  return (
    bytes.length >= 8 &&
    startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]) &&
    (bytes[5] === 0x31 || bytes[5] === 0x32) &&
    bytes[6] === 0x2e &&
    bytes[7] >= 0x30 &&
    bytes[7] <= 0x39
  )
}

export function hasPngSignature(bytes: Uint8Array): boolean {
  // PNG 8-byte magic header + 4-byte IHDR length (00 00 00 0D) + 4-byte "IHDR" chunk type
  if (bytes.length < 16) return false
  if (!startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return false
  }
  const hasIhdrLength =
    bytes[8] === 0x00 && bytes[9] === 0x00 && bytes[10] === 0x00 && bytes[11] === 0x0d
  const hasIhdrType =
    bytes[12] === 0x49 && bytes[13] === 0x48 && bytes[14] === 0x44 && bytes[15] === 0x52
  return hasIhdrLength && hasIhdrType
}

export function hasJpegSignature(bytes: Uint8Array): boolean {
  // JPEG SOI (FF D8) + marker prefix (FF) + valid marker byte (C0–FE excluding SOI D8 / EOI D9)
  if (bytes.length < 4 || !startsWithBytes(bytes, [0xff, 0xd8, 0xff])) {
    return false
  }
  const marker = bytes[3]
  return marker >= 0xc0 && marker <= 0xfe && marker !== 0xd8 && marker !== 0xd9
}

export function hasWebpSignature(bytes: Uint8Array): boolean {
  // RIFF....WEBP + valid VP8 / VP8L / VP8X FourCC chunk identifier (minimum 16 bytes)
  if (
    bytes.length < 16 ||
    !startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46]) ||
    bytes[8] !== 0x57 ||
    bytes[9] !== 0x45 ||
    bytes[10] !== 0x42 ||
    bytes[11] !== 0x50
  ) {
    return false
  }
  const isVp8Prefix = bytes[12] === 0x56 && bytes[13] === 0x50 && bytes[14] === 0x38
  const validSubtype = bytes[15] === 0x20 || bytes[15] === 0x4c || bytes[15] === 0x58
  return isVp8Prefix && validSubtype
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

// For .txt files, block actual HTML/SVG/script/active document payloads while allowing
// legitimate programming notes that merely mention tag names like <html> or <script>.
const PLAIN_TEXT_LEADING_MARKUP_RE =
  /^\s*(?:<!doctype\s+html|<\?xml\b|<svg\b|<script\b|<iframe\b|<object\b|<embed\b|<(?:html|head|body)\b(?:\s+[a-z0-9:-]+\s*=|\s*>\s*<))/i
const PLAIN_TEXT_ACTIVE_MARKUP_PATTERNS = [
  /<script\b[^>]*>[\s\S]*?<\/script\s*>/i,
  /<script\b[^>]*\bsrc\s*=/i,
  /<svg\b[^>]*\bxmlns\s*=/i,
  /<svg\b[^>]*>[\s\S]*?<\/svg\s*>/i,
  /<html\b[^>]*>[\s\S]*?<\/html\s*>/i,
  /<iframe\b[^>]*\bsrc(?:doc)?\s*=/i,
  /<iframe\b[^>]*>[\s\S]*?<\/iframe\s*>/i,
  /<object\b[^>]*\bdata\s*=/i,
  /<embed\b[^>]*\bsrc\s*=/i,
  /<meta\b[^>]*\bhttp-equiv\s*=\s*['"]?refresh\b/i,
  /<style\b[^>]*>[\s\S]*?<\/style\s*>/i,
  /<link\b[^>]*\bhref\s*=/i,
  /<[a-z][a-z0-9-]*\b[^>]*\b(?:href|src|data|action|formaction)\s*=\s*['"]?\s*javascript:/i,
  /<[a-z][a-z0-9-]*\b[^>]*\bon(?:load|error|click|dblclick|mouse\w+|pointer\w+|key\w+|focus\w*|blur|change|input|submit|toggle|animation\w+|transition\w+|auxclick|contextmenu)\s*=/i,
] as const

export function isDisguisedMarkupInPlainText(text: string): boolean {
  if (PLAIN_TEXT_LEADING_MARKUP_RE.test(text)) return true
  return PLAIN_TEXT_ACTIVE_MARKUP_PATTERNS.some((re) => re.test(text))
}

const WINDOWS_RESERVED_NAME_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

function truncateWithoutSplittingSurrogates(input: string, maxCodeUnits: number): string {
  if (input.length <= maxCodeUnits) return input
  let end = maxCodeUnits
  // Back off if we landed right after a UTF-16 high surrogate (0xD800–0xDBFF)
  const prevCode = input.charCodeAt(end - 1)
  if (prevCode >= 0xd800 && prevCode <= 0xdbff) {
    end -= 1
  }
  return input.slice(0, end)
}

/**
 * Sanitize filenames before sending to Supabase Storage Content-Disposition,
 * anchor download attributes, or UI display. Strips C0/C1 controls (incl. CR/LF),
 * Arabic Letter Mark, Unicode bidi overrides/isolates, path separators, unsafe
 * quotes, Windows reserved device names, and truncates cleanly without splitting
 * UTF-16 surrogate pairs.
 */
export function sanitizeDownloadFileName(
  rawName: string | null | undefined,
  fallback = 'download'
): string {
  if (!rawName || typeof rawName !== 'string') return fallback

  // Strip C0/C1 control chars (incl. CR/LF, NEL, CSI), DEL, ALM (U+061C), BOM, and bidi controls
  let stripped = rawName
    .replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[/\\]/g, '_')
    .replace(/["'<>:*?|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '')

  if (!stripped || stripped === '.' || stripped === '..') {
    return fallback
  }

  // Prefix Windows reserved device names (e.g., CON, NUL, COM1, LPT1.pdf)
  const firstDot = stripped.indexOf('.')
  const stem = (firstDot === -1 ? stripped : stripped.slice(0, firstDot)).trim()
  if (WINDOWS_RESERVED_NAME_RE.test(stem)) {
    stripped = `_${stripped}`
  }

  const maxLen = 180
  if (stripped.length <= maxLen) return stripped

  const lastDot = stripped.lastIndexOf('.')
  if (lastDot > 0 && stripped.length - lastDot <= 12) {
    const ext = stripped.slice(lastDot)
    const maxBase = Math.max(1, maxLen - ext.length)
    const base = truncateWithoutSplittingSurrogates(stripped.slice(0, lastDot), maxBase).replace(/[.\s]+$/, '')
    return base ? `${base}${ext}` : fallback
  }

  return truncateWithoutSplittingSurrogates(stripped, maxLen).replace(/[.\s]+$/, '') || fallback
}

/**
 * Check whether a filename can be previewed inline (PDF, JPG, JPEG, PNG, or WebP).
 * Requires an explicit dot extension (rejects bare names like "pdf") and excludes GIF.
 */
export function getPreviewKind(fileName: string | null | undefined): 'pdf' | 'image' | null {
  if (!fileName) return null
  const safeName = sanitizeDownloadFileName(fileName, '')
  if (!safeName) return null
  const lastDot = safeName.lastIndexOf('.')
  if (lastDot <= 0 || lastDot === safeName.length - 1) return null
  const ext = safeName.slice(lastDot + 1).toLowerCase()
  if (ext === 'pdf') return 'pdf'
  if (ext === 'jpg' || ext === 'jpeg' || ext === 'png' || ext === 'webp') return 'image'
  return null
}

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
  if (isDisguisedMarkupInPlainText(text)) {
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
