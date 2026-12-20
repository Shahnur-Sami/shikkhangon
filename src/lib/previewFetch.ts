import { PREVIEW_MAX_FILE_BYTES, validatePreviewPayload } from './fileSecurity.ts'

export const DEFAULT_PREVIEW_TIMEOUT_MS = 20_000
export const DEFAULT_PREVIEW_MAX_BYTES = PREVIEW_MAX_FILE_BYTES

export type FetchPreviewResult =
  | { status: 'preview'; kind: 'pdf'; bytes: Uint8Array; mimeType: string }
  | { status: 'preview'; kind: 'image'; objectUrl: string; mimeType: string; revoke: () => void }
  | { status: 'too_large'; reason: string }
  | { status: 'invalid'; reason: string }
  | { status: 'aborted' }
  | { status: 'timeout'; reason: string }
  | { status: 'error'; reason: string }

export interface FetchPreviewOptions {
  signal?: AbortSignal
  maxBytes?: number
  timeoutMs?: number
  fetchImpl?: typeof fetch
  createObjectUrl?: (blob: Blob) => string
  revokeObjectUrl?: (url: string) => void
}

function formatLimitMb(bytes: number): string {
  const mb = bytes / (1024 * 1024)
  return Number.isInteger(mb) ? `${mb} MB` : `${mb.toFixed(1)} MB`
}

function concatenateChunks(chunks: Uint8Array[], totalLength: number): Uint8Array {
  const merged = new Uint8Array(totalLength)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return merged
}

export type RaceResult<T> =
  | { status: 'ok'; value: T }
  | { status: 'aborted' }
  | { status: 'timeout' }

/**
 * Race a non-abortable SDK promise (e.g. Supabase Storage createSignedUrl) against
 * an AbortSignal and timeout so callers stop waiting promptly. Note: the underlying
 * SDK HTTP request itself cannot be cancelled mid-flight if the SDK lacks AbortSignal.
 */
export async function raceWithTimeoutAndAbort<T>(
  promise: Promise<T>,
  options: { signal?: AbortSignal; timeoutMs?: number } = {}
): Promise<RaceResult<T>> {
  if (options.signal?.aborted) {
    // Prevent unhandled rejections if the caller stops observing the promise.
    promise.catch(() => {})
    return { status: 'aborted' }
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_PREVIEW_TIMEOUT_MS
  let timerId: ReturnType<typeof setTimeout> | null = null
  let onAbort: (() => void) | null = null

  try {
    return await new Promise<RaceResult<T>>((resolve, reject) => {
      let settled = false
      const settle = (fn: () => void) => {
        if (settled) return
        settled = true
        fn()
      }

      if (options.signal) {
        onAbort = () => settle(() => resolve({ status: 'aborted' }))
        options.signal.addEventListener('abort', onAbort, { once: true })
      }

      if (timeoutMs > 0) {
        timerId = setTimeout(() => {
          settle(() => resolve({ status: 'timeout' }))
        }, timeoutMs)
      }

      promise.then(
        (value) => settle(() => resolve({ status: 'ok', value })),
        (err) => settle(() => reject(err))
      )
    })
  } finally {
    if (timerId !== null) clearTimeout(timerId)
    if (options.signal && onAbort) {
      options.signal.removeEventListener('abort', onAbort)
    }
  }
}

/**
 * Fetch and strictly validate a preview response with:
 * - AbortSignal cancellation
 * - Request timeout (default 20s)
 * - Content-Length pre-check when available
 * - Streaming body byte-limit enforcement (default 20 MiB)
 * - Authoritative Content-Type + magic-byte validation
 * Never triggers a download automatically.
 */
export async function fetchAndValidatePreviewResponse(
  url: string,
  options: FetchPreviewOptions = {}
): Promise<FetchPreviewResult> {
  const maxBytes = options.maxBytes ?? DEFAULT_PREVIEW_MAX_BYTES
  const timeoutMs = options.timeoutMs ?? DEFAULT_PREVIEW_TIMEOUT_MS
  const fetchImpl = options.fetchImpl ?? fetch
  const createObjectUrl = options.createObjectUrl ?? ((blob: Blob) => URL.createObjectURL(blob))
  const revokeObjectUrl = options.revokeObjectUrl ?? ((objUrl: string) => URL.revokeObjectURL(objUrl))

  if (options.signal?.aborted) {
    return { status: 'aborted' }
  }

  const controller = new AbortController()
  let timedOut = false

  const onExternalAbort = () => {
    controller.abort()
  }

  if (options.signal) {
    options.signal.addEventListener('abort', onExternalAbort, { once: true })
  }

  const timerId =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true
          controller.abort()
        }, timeoutMs)
      : null

  try {
    const response = await fetchImpl(url, { signal: controller.signal })
    if (!response.ok) {
      if (response.body) {
        await response.body.cancel().catch(() => {})
      }
      return { status: 'error', reason: `Preview fetch failed (${response.status})` }
    }

    const rawContentLength = response.headers.get('content-length')
    if (rawContentLength) {
      const parsedLength = Number(rawContentLength)
      if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
        if (response.body) {
          await response.body.cancel().catch(() => {})
        }
        return {
          status: 'too_large',
          reason: `File exceeds the ${formatLimitMb(maxBytes)} inline preview limit.`,
        }
      }
    }

    let bytes: Uint8Array
    if (response.body && typeof response.body.getReader === 'function') {
      const reader = response.body.getReader()
      const chunks: Uint8Array[] = []
      let total = 0

      while (true) {
        if (controller.signal.aborted) {
          await reader.cancel().catch(() => {})
          return timedOut
            ? { status: 'timeout', reason: 'Preview request timed out.' }
            : { status: 'aborted' }
        }

        const { done, value } = await reader.read()
        if (done) break
        if (!value || value.byteLength === 0) continue

        total += value.byteLength
        if (total > maxBytes) {
          await reader.cancel().catch(() => {})
          return {
            status: 'too_large',
            reason: `File exceeds the ${formatLimitMb(maxBytes)} inline preview limit.`,
          }
        }
        chunks.push(value)
      }

      bytes = concatenateChunks(chunks, total)
    } else {
      const buffer = await response.arrayBuffer()
      if (buffer.byteLength > maxBytes) {
        return {
          status: 'too_large',
          reason: `File exceeds the ${formatLimitMb(maxBytes)} inline preview limit.`,
        }
      }
      bytes = new Uint8Array(buffer)
    }

    // Re-check abort/timeout immediately before validating or allocating any Blob/Object URL.
    if (controller.signal.aborted) {
      return timedOut
        ? { status: 'timeout', reason: 'Preview request timed out.' }
        : { status: 'aborted' }
    }

    const validation = validatePreviewPayload({
      contentType: response.headers.get('content-type'),
      bytes,
    })

    if (!validation.valid) {
      return { status: 'invalid', reason: validation.reason }
    }

    if (validation.kind === 'pdf') {
      return {
        status: 'preview',
        kind: 'pdf',
        bytes,
        mimeType: validation.mimeType,
      }
    }

    if (controller.signal.aborted) {
      return timedOut
        ? { status: 'timeout', reason: 'Preview request timed out.' }
        : { status: 'aborted' }
    }

    const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
      type: validation.mimeType,
    })
    const objectUrl = createObjectUrl(blob)
    return {
      status: 'preview',
      kind: 'image',
      objectUrl,
      mimeType: validation.mimeType,
      revoke: () => revokeObjectUrl(objectUrl),
    }
  } catch (err) {
    if (timedOut) {
      return { status: 'timeout', reason: 'Preview request timed out.' }
    }
    if (
      options.signal?.aborted ||
      controller.signal.aborted ||
      (err instanceof Error && err.name === 'AbortError')
    ) {
      return { status: 'aborted' }
    }
    return {
      status: 'error',
      reason: err instanceof Error ? err.message : 'Unable to load preview.',
    }
  } finally {
    if (timerId !== null) {
      clearTimeout(timerId)
    }
    if (options.signal) {
      options.signal.removeEventListener('abort', onExternalAbort)
    }
  }
}
