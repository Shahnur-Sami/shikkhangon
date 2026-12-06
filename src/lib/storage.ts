import { supabase } from './supabase'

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

/** Sanitize a filename segment before uploading to Supabase Storage. */
export function sanitizeStorageFileName(fileName: string): string {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
}
