export type UploadPolicyBucket =
  | 'studyMaterials'
  | 'assignments'
  | 'assignmentSubmissions'
  | 'centreAssets'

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

const BLOCKED_EXTENSIONS = new Set(['svg', 'svgz', 'html', 'htm', 'xhtml', 'js', 'mjs'])

const UPLOAD_POLICIES: Record<
  UploadPolicyBucket,
  { mimes: readonly string[]; extensions: readonly string[]; label: string }
> = {
  studyMaterials: {
    mimes: STUDY_MATERIAL_ALLOWED_MIME_TYPES,
    extensions: STUDY_MATERIAL_ALLOWED_EXTENSIONS,
    label: 'PDF, Word, PowerPoint, JPG, PNG, or WebP',
  },
  assignments: {
    mimes: ASSIGNMENT_ALLOWED_MIME_TYPES,
    extensions: ASSIGNMENT_ALLOWED_EXTENSIONS,
    label: 'PDF, Word, PowerPoint, Excel, TXT, ZIP, JPG, PNG, or WebP',
  },
  assignmentSubmissions: {
    mimes: ASSIGNMENT_ALLOWED_MIME_TYPES,
    extensions: ASSIGNMENT_ALLOWED_EXTENSIONS,
    label: 'PDF, Word, PowerPoint, Excel, TXT, ZIP, JPG, PNG, or WebP',
  },
  centreAssets: {
    mimes: CENTRE_ASSET_ALLOWED_MIME_TYPES,
    extensions: CENTRE_ASSET_ALLOWED_EXTENSIONS,
    label: 'PNG, JPEG, or WebP images',
  },
}

export function normalizeMimeType(contentType: string | null | undefined): string {
  if (!contentType) return ''
  return contentType.split(';')[0]?.trim().toLowerCase() ?? ''
}

export function hasPdfSignature(bytes: Uint8Array): boolean {
  // PDF files begin with ASCII "%PDF-"
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  )
}

export function validateUploadFile(
  file: { name: string; type?: string | null },
  bucketPolicy: UploadPolicyBucket
): { valid: true } | { valid: false; reason: string } {
  const policy = UPLOAD_POLICIES[bucketPolicy]
  const ext = file.name.split('.').pop()?.trim().toLowerCase() ?? ''
  if (ext && BLOCKED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      reason: `File type ".${ext}" is blocked. Allowed formats: ${policy.label}.`,
    }
  }

  const mime = normalizeMimeType(file.type)
  if (mime) {
    if (!policy.mimes.includes(mime)) {
      return {
        valid: false,
        reason: `Unsupported file type (${mime}). Allowed formats: ${policy.label}.`,
      }
    }
    return { valid: true }
  }

  if (!ext || !policy.extensions.includes(ext)) {
    return {
      valid: false,
      reason: `Unsupported file extension. Allowed formats: ${policy.label}.`,
    }
  }

  return { valid: true }
}

export type PreviewValidationResult =
  | { valid: true; kind: 'pdf' | 'image'; mimeType: string }
  | { valid: false; reason: string }

/**
 * Validate preview safety using authoritative Content-Type and PDF header bytes
 * rather than trusting filename extensions alone.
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

  if ((PREVIEWABLE_IMAGE_MIME_TYPES as readonly string[]).includes(mimeType)) {
    if (params.bytes.length === 0) {
      return { valid: false, reason: 'Empty image payload' }
    }
    return { valid: true, kind: 'image', mimeType }
  }

  return { valid: false, reason: `Unsupported preview MIME type: ${mimeType}` }
}
