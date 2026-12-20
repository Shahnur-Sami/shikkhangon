import { supabase } from './supabase'
import { getPreviewKind, sanitizeDownloadFileName } from './fileSecurity'
import {
  DEFAULT_PREVIEW_MAX_BYTES,
  DEFAULT_PREVIEW_TIMEOUT_MS,
  fetchAndValidatePreviewResponse,
  raceWithTimeoutAndAbort,
  type FetchPreviewResult,
} from './previewFetch'

export { getPreviewKind }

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

export interface DownloadPrivateFileOptions {
  /** Checked before requesting a signed URL and immediately before triggering link.click(). */
  shouldProceed?: () => boolean
  /** Stops waiting for signed-URL creation if aborted. Note: Supabase SDK request itself is not abortable. */
  signal?: AbortSignal
  /** Timeout applied while waiting for signed-URL creation (default 20s). */
  timeoutMs?: number
}

/**
 * Trigger browser download using a private Supabase signed URL with sanitized filename.
 * Returns 'cancelled' (without clicking the anchor) if shouldProceed() returns false or signal aborts.
 */
export async function downloadPrivateFile(
  bucket: string,
  filePath: string,
  fileName: string,
  options: DownloadPrivateFileOptions = {}
): Promise<'started' | 'cancelled'> {
  const canProceed = () => !options.signal?.aborted && (options.shouldProceed ? options.shouldProceed() : true)
  if (!canProceed()) {
    return 'cancelled'
  }

  const safeFileName = sanitizeDownloadFileName(fileName, 'download')
  const signedResult = await raceWithTimeoutAndAbort(
    supabase.storage.from(bucket).createSignedUrl(filePath, 120, { download: safeFileName }),
    { signal: options.signal, timeoutMs: options.timeoutMs ?? DEFAULT_PREVIEW_TIMEOUT_MS }
  )

  if (signedResult.status === 'aborted') {
    return 'cancelled'
  }
  if (signedResult.status === 'timeout') {
    throw new Error('Download link request timed out')
  }

  const { data, error } = signedResult.value
  if (error || !data?.signedUrl) {
    throw error || new Error('Unable to generate download link')
  }

  // Re-check right before triggering the browser download (e.g. centre switch or unmount).
  if (!canProceed()) {
    return 'cancelled'
  }

  const link = document.createElement('a')
  link.href = data.signedUrl
  link.download = safeFileName
  link.rel = 'noopener noreferrer'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  return 'started'
}

export type ValidatedPreviewResult = FetchPreviewResult

export interface FetchValidatedPreviewOptions {
  signal?: AbortSignal
  maxBytes?: number
  timeoutMs?: number
}

/**
 * Fetch a private file via signed URL, enforce streaming size limit (20 MiB) and
 * timeout (20s), verify Content-Type + binary magic bytes, and return raw PDF bytes
 * (for canvas PDF.js rendering) or a validated image Blob URL.
 * Signed-URL generation is raced against the same signal/timeout budget; note that
 * Supabase Storage's createSignedUrl SDK call itself does not accept an AbortSignal.
 * Never triggers an automatic fallback download.
 */
export async function fetchValidatedPreview(
  bucket: string,
  filePath: string,
  options: FetchValidatedPreviewOptions = {}
): Promise<ValidatedPreviewResult> {
  if (options.signal?.aborted) {
    return { status: 'aborted' }
  }

  const totalTimeoutMs = options.timeoutMs ?? DEFAULT_PREVIEW_TIMEOUT_MS
  const startedAt = Date.now()
  const signedResult = await raceWithTimeoutAndAbort(
    getSignedViewUrl(bucket, filePath, 300),
    { signal: options.signal, timeoutMs: totalTimeoutMs }
  )

  if (signedResult.status === 'aborted') {
    return { status: 'aborted' }
  }
  if (signedResult.status === 'timeout') {
    return { status: 'timeout', reason: 'Preview request timed out.' }
  }

  if (options.signal?.aborted) {
    return { status: 'aborted' }
  }

  const remainingMs = totalTimeoutMs > 0 ? Math.max(1, totalTimeoutMs - (Date.now() - startedAt)) : 0
  return fetchAndValidatePreviewResponse(signedResult.value, {
    signal: options.signal,
    maxBytes: options.maxBytes ?? DEFAULT_PREVIEW_MAX_BYTES,
    timeoutMs: remainingMs,
  })
}
