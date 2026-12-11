import { supabase } from './supabase'
import { validatePreviewPayload } from './fileSecurity'

export const STORAGE_BUCKETS = {
  studyMaterials: 'study-materials',
  assignments: 'assignments',
  assignmentSubmissions: 'assignment-submissions',
  paymentProofs: 'payment-proofs',
  centreAssets: 'centre-assets',
} as const

export type TenantStorageFolder =
  | 'materials'
  | 'assignments'
  | 'submissions'
  | 'payment-proofs'
  | 'assets'

/** Format file size in bytes into human-readable units. */
export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** Check whether a filename can be previewed inline (PDF or image). */
export function getPreviewKind(fileName: string | null | undefined): 'pdf' | 'image' | null {
  if (!fileName) return null
  const ext = fileName.split('.').pop()?.toLowerCase()
  if (ext === 'pdf') return 'pdf'
  if (ext && ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) return 'image'
  return null
}

/** Sanitize a filename segment before uploading to Supabase Storage. */
export function sanitizeStorageFileName(fileName: string): string {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
}

/**
 * Build a strictly tenant-prefixed storage path matching migration 0006 RLS policies:
 * - materials:      {centre_id}/materials/{uploader_id}/{ts}-{file}
 * - assignments:    {centre_id}/assignments/{ts}-{file}
 * - submissions:    {centre_id}/submissions/{student_user_id}/{assignment_id}/{ts}-{file}
 * - payment-proofs: {centre_id}/payment-proofs/{ts}-{file}
 * - assets:         {centre_id}/assets/{ts}-{file}
 */
export function buildTenantStoragePath(params: {
  centreId: string
  folder: TenantStorageFolder
  fileName: string
  userId?: string
  entityId?: string
}): string {
  const safeName = sanitizeStorageFileName(params.fileName)
  const ts = Date.now()

  switch (params.folder) {
    case 'materials':
      if (!params.userId) {
        throw new Error('userId is required for study materials storage path')
      }
      return `${params.centreId}/materials/${params.userId}/${ts}-${safeName}`
    case 'submissions':
      if (!params.userId || !params.entityId) {
        throw new Error('userId and entityId (assignmentId) are required for submission storage path')
      }
      return `${params.centreId}/submissions/${params.userId}/${params.entityId}/${ts}-${safeName}`
    case 'assignments':
    case 'payment-proofs':
    case 'assets':
      return `${params.centreId}/${params.folder}/${ts}-${safeName}`
  }
}

/** Create a short-lived signed URL for previewing a private storage file. */
export async function getSignedViewUrl(bucket: string, filePath: string, expiresInSeconds = 300): Promise<string> {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(filePath, expiresInSeconds)
  if (error || !data?.signedUrl) {
    throw error || new Error('Failed to generate signed URL')
  }
  return data.signedUrl
}

/** Trigger browser download using a private Supabase signed URL. */
export async function downloadPrivateFile(bucket: string, filePath: string, fileName: string): Promise<void> {
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(filePath, 120, { download: fileName })

  if (error || !data?.signedUrl) {
    throw error || new Error('Unable to generate download link')
  }

  const link = document.createElement('a')
  link.href = data.signedUrl
  link.download = fileName
  link.rel = 'noopener noreferrer'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

export type ValidatedPreviewResult =
  | { status: 'preview'; kind: 'pdf' | 'image'; objectUrl: string; revoke: () => void }
  | { status: 'downloaded'; reason: string }

/**
 * Fetch a private file via signed URL, verify its actual Content-Type and PDF
 * signature (%PDF-), and return a safe Blob URL for inline preview — or fall
 * back to forced download if unsafe/unsupported.
 */
export async function fetchValidatedPreview(
  bucket: string,
  filePath: string,
  fileName: string
): Promise<ValidatedPreviewResult> {
  const signedUrl = await getSignedViewUrl(bucket, filePath, 300)
  const response = await fetch(signedUrl)
  if (!response.ok) {
    throw new Error(`Preview fetch failed (${response.status})`)
  }

  const buffer = await response.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  const validation = validatePreviewPayload({
    contentType: response.headers.get('content-type'),
    bytes,
  })

  if (!validation.valid) {
    await downloadPrivateFile(bucket, filePath, fileName)
    return { status: 'downloaded', reason: validation.reason }
  }

  const blob = new Blob([buffer], { type: validation.mimeType })
  const objectUrl = URL.createObjectURL(blob)
  return {
    status: 'preview',
    kind: validation.kind,
    objectUrl,
    revoke: () => URL.revokeObjectURL(objectUrl),
  }
}
