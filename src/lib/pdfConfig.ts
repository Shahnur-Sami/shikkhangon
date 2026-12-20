export const PDF_MAX_CANVAS_DIMENSION = 4096
export const PDF_MAX_DEVICE_PIXEL_RATIO = 2
export const PDF_MIN_ZOOM = 0.5
export const PDF_MAX_ZOOM = 2.5
export const PDF_ZOOM_STEP = 0.25

/**
 * Security-hardened options passed to PDF.js getDocument().
 * Explicitly disables eval/dynamic JS evaluation, XFA forms, eager fetching, and local font probing.
 * Copies input bytes because worker message transfer detaches the underlying ArrayBuffer.
 */
export function buildPdfDocumentOptions(bytes: Uint8Array) {
  return {
    data: bytes.slice(),
    isEvalSupported: false,
    disableAutoFetch: true,
    disableStream: true,
    enableXfa: false,
    useSystemFonts: false,
  } as const
}

/**
 * Clamp PDF canvas dimensions and DPR so malformed/oversized page boxes cannot exhaust GPU memory.
 * Never allows a minimum scale floor to override PDF_MAX_CANVAS_DIMENSION.
 */
export function computeClampedCanvasSize(params: {
  viewportWidth: number
  viewportHeight: number
  devicePixelRatio: number
}): { scaleFactor: number; pixelWidth: number; pixelHeight: number } {
  const rawDpr = Number.isFinite(params.devicePixelRatio)
    ? Math.min(Math.max(params.devicePixelRatio, 1), PDF_MAX_DEVICE_PIXEL_RATIO)
    : 1

  if (
    !Number.isFinite(params.viewportWidth) ||
    !Number.isFinite(params.viewportHeight) ||
    params.viewportWidth <= 0 ||
    params.viewportHeight <= 0
  ) {
    return { scaleFactor: 1, pixelWidth: 1, pixelHeight: 1 }
  }

  const maxScaleX = PDF_MAX_CANVAS_DIMENSION / params.viewportWidth
  const maxScaleY = PDF_MAX_CANVAS_DIMENSION / params.viewportHeight
  const scaleFactor = Math.min(rawDpr, maxScaleX, maxScaleY)

  return {
    scaleFactor,
    pixelWidth: Math.min(PDF_MAX_CANVAS_DIMENSION, Math.max(1, Math.floor(params.viewportWidth * scaleFactor))),
    pixelHeight: Math.min(PDF_MAX_CANVAS_DIMENSION, Math.max(1, Math.floor(params.viewportHeight * scaleFactor))),
  }
}

export function clampPdfZoom(nextZoom: number): number {
  if (!Number.isFinite(nextZoom)) return 1
  return Math.min(PDF_MAX_ZOOM, Math.max(PDF_MIN_ZOOM, Math.round(nextZoom * 100) / 100))
}

export function isPdfRenderCancelledError(err: unknown): boolean {
  if (!(err instanceof Error)) return false
  return (
    err.name === 'RenderingCancelledException' ||
    err.message.includes('Rendering cancelled') ||
    err.message.includes('Cannot use the same canvas during multiple render() operations')
  )
}

export interface CancellableRenderTask {
  promise: Promise<unknown>
  cancel: () => void
}

export const DEFAULT_RENDER_CANCEL_TIMEOUT_MS = 5000

/**
 * Serializes render tasks targeting a single <canvas>: cancelling the active task
 * and tracking/awaiting settlement of ALL in-flight or late-resolving superseded tasks
 * before allowing a newer render to start. Includes a safety timeout to prevent hangs.
 */
export function createCanvasRenderCoordinator(options: { cancelTimeoutMs?: number } = {}) {
  const cancelTimeoutMs = options.cancelTimeoutMs ?? DEFAULT_RENDER_CANCEL_TIMEOUT_MS
  let activeTask: CancellableRenderTask | null = null
  const pendingSettlements = new Set<Promise<void>>()
  let sequence = 0

  const trackSettlement = (promise: Promise<unknown>): Promise<void> => {
    const settled = promise.then(
      () => undefined,
      () => undefined
    )
    pendingSettlements.add(settled)
    void settled.finally(() => {
      pendingSettlements.delete(settled)
    })
    return settled
  }

  const waitForPendingSettlements = async (): Promise<void> => {
    if (pendingSettlements.size === 0) return

    const drain = async () => {
      while (pendingSettlements.size > 0) {
        await Promise.all(Array.from(pendingSettlements))
      }
    }

    if (cancelTimeoutMs <= 0) {
      await drain()
      return
    }

    let timerId: ReturnType<typeof setTimeout> | null = null
    try {
      await Promise.race([
        drain(),
        new Promise<void>((resolve) => {
          timerId = setTimeout(resolve, cancelTimeoutMs)
        }),
      ])
    } finally {
      if (timerId !== null) clearTimeout(timerId)
    }
  }

  const cancelActive = async (): Promise<void> => {
    const task = activeTask
    if (task) {
      activeTask = null
      try {
        task.cancel()
      } catch {
        // Ignore cancellation errors on already-finished tasks
      }
    }
    await waitForPendingSettlements()
  }

  const schedule = async (
    isStillActive: () => boolean,
    startRender: () => Promise<CancellableRenderTask | null>
  ): Promise<'completed' | 'cancelled'> => {
    const mySeq = ++sequence
    await cancelActive()

    if (!isStillActive() || mySeq !== sequence) {
      return 'cancelled'
    }

    const task = await startRender()
    if (!task) {
      return 'cancelled'
    }

    const settlement = trackSettlement(task.promise)

    // If superseded while startRender() (e.g. getPage) was awaiting, cancel immediately
    // and keep settlement tracked so subsequent renders never overlap this unwinding task.
    if (!isStillActive() || mySeq !== sequence) {
      try {
        task.cancel()
      } catch {
        // Ignore cancellation errors
      }
      await settlement
      return 'cancelled'
    }

    activeTask = task
    void settlement.finally(() => {
      if (activeTask === task) {
        activeTask = null
      }
    })

    await task.promise
    return 'completed'
  }

  return { schedule, cancelActive }
}

export interface DestroyablePdfResources {
  doc?: { destroy: () => Promise<unknown> } | null
  loadingTask?: { destroy: () => Promise<unknown> } | null
  worker?: { destroy: () => void } | null
  canvas?: {
    width: number
    height: number
    style?: { width: string; height: string }
  } | null
  /** Optional ownership guard so stale cleanups never clear a canvas owned by a newer load. */
  shouldClearCanvas?: () => boolean
}

/**
 * Tear down PDF.js document, loading task, worker, and canvas backing store in safe order.
 * Clears canvas dimensions/styles only when shouldClearCanvas() allows (or is omitted),
 * and awaits async document/task destruction before terminating the worker.
 */
export async function destroyPdfResources(resources: DestroyablePdfResources): Promise<void> {
  if (resources.canvas && (!resources.shouldClearCanvas || resources.shouldClearCanvas())) {
    resources.canvas.width = 0
    resources.canvas.height = 0
    if (resources.canvas.style) {
      resources.canvas.style.width = ''
      resources.canvas.style.height = ''
    }
  }

  if (resources.doc) {
    await resources.doc.destroy().catch(() => {})
  }
  if (resources.loadingTask) {
    await resources.loadingTask.destroy().catch(() => {})
  }
  if (resources.worker) {
    try {
      resources.worker.destroy()
    } catch {
      // Ignore already-destroyed worker errors
    }
  }
}
