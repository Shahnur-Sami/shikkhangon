import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  buildPdfDocumentOptions,
  clampPdfZoom,
  computeClampedCanvasSize,
  createCanvasRenderCoordinator,
  destroyPdfResources,
  isPdfRenderCancelledError,
  PDF_MAX_CANVAS_DIMENSION,
  PDF_MAX_DEVICE_PIXEL_RATIO,
  PDF_MAX_ZOOM,
  PDF_MIN_ZOOM,
} from '../src/lib/pdfConfig.ts'
import {
  DEFAULT_PREVIEW_MAX_BYTES,
  fetchAndValidatePreviewResponse,
  raceWithTimeoutAndAbort,
} from '../src/lib/previewFetch.ts'
import {
  addBusyKey,
  createCentreOperationTracker,
  removeBusyKey,
} from '../src/lib/downloadState.ts'

const PDF_BYTES = new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n')
const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52,
])
const HTML_BYTES = new TextEncoder().encode('<!DOCTYPE html><html><script>alert(1)</script></html>')
const GIF_BYTES = new TextEncoder().encode('GIF89a\x01\x00\x01\x00\x00\x00\x00;')

function makeChunkedResponse(
  chunks: Uint8Array[],
  headers: Record<string, string>,
  onCancel?: () => void
): Response {
  let index = 0
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (index < chunks.length) {
        controller.enqueue(chunks[index++])
      } else {
        controller.close()
      }
    },
    cancel() {
      onCancel?.()
    },
  })
  return new Response(stream, { status: 200, headers })
}

test('PDF.js document options disable JS eval, XFA, streaming, auto-fetch, and system fonts', () => {
  const source = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37])
  const opts = buildPdfDocumentOptions(source)

  assert.equal(opts.isEvalSupported, false)
  assert.equal(opts.enableXfa, false)
  assert.equal(opts.disableAutoFetch, true)
  assert.equal(opts.disableStream, true)
  assert.equal(opts.useSystemFonts, false)
  assert.notEqual(opts.data.buffer, source.buffer, 'data must be a defensive copy')
  assert.deepEqual(Array.from(opts.data), Array.from(source))
})

test('PDF canvas size clamping strictly enforces 4096px cap even for extreme MediaBoxes', () => {
  const normal = computeClampedCanvasSize({
    viewportWidth: 800,
    viewportHeight: 1000,
    devicePixelRatio: 4,
  })
  assert.equal(normal.scaleFactor, PDF_MAX_DEVICE_PIXEL_RATIO)
  assert.equal(normal.pixelWidth, 1600)
  assert.equal(normal.pixelHeight, 2000)

  for (const [w, h] of [
    [10000, 8000],
    [50000, 50000],
    [200000, 1000],
    [1000, 300000],
  ]) {
    const clamped = computeClampedCanvasSize({ viewportWidth: w, viewportHeight: h, devicePixelRatio: 2 })
    assert.equal(clamped.pixelWidth <= PDF_MAX_CANVAS_DIMENSION, true, `width exceeded for ${w}x${h}: ${clamped.pixelWidth}`)
    assert.equal(clamped.pixelHeight <= PDF_MAX_CANVAS_DIMENSION, true, `height exceeded for ${w}x${h}: ${clamped.pixelHeight}`)
    assert.equal(clamped.pixelWidth >= 1 && clamped.pixelHeight >= 1, true)
  }

  const degenerate = computeClampedCanvasSize({ viewportWidth: 0, viewportHeight: Number.NaN, devicePixelRatio: Number.NaN })
  assert.deepEqual(degenerate, { scaleFactor: 1, pixelWidth: 1, pixelHeight: 1 })

  assert.equal(clampPdfZoom(0.1), PDF_MIN_ZOOM)
  assert.equal(clampPdfZoom(99), PDF_MAX_ZOOM)
  assert.equal(clampPdfZoom(Number.NaN), 1)
  assert.equal(clampPdfZoom(1.25), 1.25)
})

test('Canvas render coordinator serializes rapid page/zoom renders with zero overlap', async () => {
  const coordinator = createCanvasRenderCoordinator()
  let activeCount = 0
  let maxConcurrent = 0
  const events: string[] = []

  const makeTask = (label: string) => {
    let settle!: () => void
    let cancelled = false
    const promise = new Promise<void>((resolve) => {
      settle = resolve
    })
    return {
      cancel: () => {
        cancelled = true
        events.push(`cancel:${label}`)
        setTimeout(() => {
          activeCount -= 1
          events.push(`settled:${label}`)
          settle()
        }, 10)
      },
      promise,
      finish: () => {
        if (!cancelled) {
          activeCount -= 1
          events.push(`settled:${label}`)
          settle()
        }
      },
    }
  }

  let active1 = true
  let active2 = true
  let active3 = true
  const task1 = makeTask('p1')
  const task3 = makeTask('p3')

  const p1 = coordinator.schedule(() => active1, async () => {
    activeCount += 1
    maxConcurrent = Math.max(maxConcurrent, activeCount)
    events.push('start:p1')
    return task1
  })

  await new Promise((r) => setTimeout(r, 5))
  active1 = false
  const p2 = coordinator.schedule(() => active2, async () => {
    events.push('start:p2-should-skip')
    return makeTask('p2')
  })
  active2 = false
  const p3 = coordinator.schedule(() => active3, async () => {
    activeCount += 1
    maxConcurrent = Math.max(maxConcurrent, activeCount)
    events.push('start:p3')
    return task3
  })

  await new Promise((r) => setTimeout(r, 30))
  task3.finish()

  const [r1, r2, r3] = await Promise.all([p1, p2, p3])
  assert.equal(maxConcurrent, 1, 'Canvas renders must never overlap')
  assert.equal(r2, 'cancelled')
  assert.equal(r3, 'completed')
  assert.equal(events.includes('start:p2-should-skip'), false)
  assert.equal(events.indexOf('settled:p1') < events.indexOf('start:p3'), true)
  // task1 resolves cleanly via cancel path
  assert.equal(r1, 'completed')
})

test('destroyPdfResources awaits doc and loadingTask before worker destroy and clears canvas', async () => {
  const order: string[] = []
  const canvas = { width: 800, height: 600, style: { width: '800px', height: '600px' } }

  await destroyPdfResources({
    canvas,
    doc: {
      destroy: async () => {
        order.push('doc:start')
        await new Promise((r) => setTimeout(r, 15))
        order.push('doc:done')
        throw new Error('benign teardown error')
      },
    },
    loadingTask: {
      destroy: async () => {
        order.push('task:start')
        await new Promise((r) => setTimeout(r, 10))
        order.push('task:done')
      },
    },
    worker: {
      destroy: () => {
        order.push('worker:destroy')
      },
    },
  })

  assert.equal(canvas.width, 0)
  assert.equal(canvas.height, 0)
  assert.equal(canvas.style.width, '')
  assert.equal(canvas.style.height, '')
  assert.deepEqual(order, ['doc:start', 'doc:done', 'task:start', 'task:done', 'worker:destroy'])

  const cancelErr = new Error('Cancelled')
  cancelErr.name = 'RenderingCancelledException'
  assert.equal(isPdfRenderCancelledError(cancelErr), true)
  assert.equal(isPdfRenderCancelledError(new Error('Cannot use the same canvas during multiple render() operations.')), true)
  assert.equal(isPdfRenderCancelledError(new Error('Corrupt PDF stream')), false)
})

test('Render coordinator tracks late-resolving superseded startRender tasks and avoids hangs/rejections', async () => {
  const coordinator = createCanvasRenderCoordinator({ cancelTimeoutMs: 500 })
  const events: string[] = []
  let active1 = true
  let active2 = true
  let releaseLateGetPage!: () => void
  const lateGetPageGate = new Promise<void>((resolve) => {
    releaseLateGetPage = resolve
  })

  // p1 hangs inside startRender (simulating slow getPage), then returns a task that takes 25ms to settle after cancel
  const p1 = coordinator.schedule(() => active1, async () => {
    await lateGetPageGate
    events.push('lateTask:returned')
    let settleLate!: () => void
    const promise = new Promise<void>((_res, rej) => {
      settleLate = () => rej(new Error('Rendering cancelled'))
    })
    return {
      cancel: () => {
        events.push('lateTask:cancel')
        setTimeout(() => {
          events.push('lateTask:settled')
          settleLate()
        }, 25)
      },
      promise,
    }
  })

  // Supersede p1 while getPage is still pending
  active1 = false
  const p2 = coordinator.schedule(() => active2, async () => {
    events.push('p2:skipped-or-started')
    return { cancel: () => {}, promise: Promise.resolve() }
  })

  // Release p1's slow getPage so it returns a task while already superseded, then schedule p3
  releaseLateGetPage()
  await new Promise((r) => setTimeout(r, 5))
  active2 = false
  const p3 = coordinator.schedule(() => true, async () => {
    events.push('p3:started')
    return { cancel: () => {}, promise: Promise.resolve() }
  })

  const [r1, , r3] = await Promise.all([p1, p2, p3])
  assert.equal(r1, 'cancelled')
  assert.equal(r3, 'completed')
  assert.equal(events.indexOf('lateTask:settled') < events.indexOf('p3:started'), true)

  // Safety timeout prevents waiting indefinitely on a hung render task
  const shortCoord = createCanvasRenderCoordinator({ cancelTimeoutMs: 30 })
  const hungPromise = shortCoord.schedule(() => true, async () => ({
    cancel: () => {},
    promise: new Promise<void>(() => {}),
  }))
  await new Promise((r) => setTimeout(r, 5))
  const startWait = Date.now()
  await shortCoord.cancelActive()
  assert.equal(Date.now() - startWait < 250, true)
  // Clean up test awareness: hungPromise intentionally remains pending (never rejects)
  void hungPromise
})

test('destroyPdfResources skips canvas clearing when stale load no longer owns canvas', async () => {
  const order: string[] = []
  const sharedCanvas = { width: 1024, height: 768, style: { width: '512px', height: '384px' } }

  // Simulate StrictMode / rapid bytes change where a newer load already claimed ownership
  await destroyPdfResources({
    canvas: sharedCanvas,
    shouldClearCanvas: () => false,
    doc: { destroy: async () => { order.push('doc:old') } },
    loadingTask: { destroy: async () => { order.push('task:old') } },
    worker: { destroy: () => { order.push('worker:old') } },
  })

  assert.equal(sharedCanvas.width, 1024)
  assert.equal(sharedCanvas.height, 768)
  assert.equal(sharedCanvas.style.width, '512px')
  assert.equal(sharedCanvas.style.height, '384px')
  assert.deepEqual(order, ['doc:old', 'task:old', 'worker:old'])

  // When ownership still matches (actual unmount), canvas is cleared
  await destroyPdfResources({
    canvas: sharedCanvas,
    shouldClearCanvas: () => true,
  })
  assert.equal(sharedCanvas.width, 0)
  assert.equal(sharedCanvas.height, 0)
  assert.equal(sharedCanvas.style.width, '')
  assert.equal(sharedCanvas.style.height, '')
})

test('Concurrent busy-key state and centre-version tracker isolate simultaneous ops and invalidate stale centres', () => {
  let downloadSet: ReadonlySet<string> = new Set()
  downloadSet = addBusyKey(downloadSet, 'sub:A')
  downloadSet = addBusyKey(downloadSet, 'sub:B')
  assert.equal(downloadSet.has('sub:A'), true)
  assert.equal(downloadSet.has('sub:B'), true)
  downloadSet = removeBusyKey(downloadSet, 'sub:A')
  assert.equal(downloadSet.has('sub:A'), false)
  assert.equal(downloadSet.has('sub:B'), true)

  const tracker = createCentreOperationTracker()
  const centreADownload1 = tracker.begin()
  const centreADownload2 = tracker.begin()
  assert.equal(centreADownload1.isCurrentCentre(), true)
  assert.equal(centreADownload2.isCurrentCentre(), true)

  // Switching centres invalidates all in-flight operations from Centre A
  tracker.invalidateAll()
  assert.equal(centreADownload1.isCurrentCentre(), false)
  assert.equal(centreADownload2.isCurrentCentre(), false)

  const centreBDownload = tracker.begin()
  assert.equal(centreBDownload.isCurrentCentre(), true)
})

test('raceWithTimeoutAndAbort handles resolution, abort, timeout, and late rejection safely', async () => {
  const ok = await raceWithTimeoutAndAbort(Promise.resolve('signed-url'))
  assert.deepEqual(ok, { status: 'ok', value: 'signed-url' })

  const ac = new AbortController()
  const never = new Promise<string>((_res, rej) => {
    setTimeout(() => rej(new Error('late failure')), 40)
  })
  setTimeout(() => ac.abort(), 10)
  assert.deepEqual(await raceWithTimeoutAndAbort(never, { signal: ac.signal, timeoutMs: 200 }), {
    status: 'aborted',
  })

  const slow = new Promise<string>(() => {})
  assert.deepEqual(await raceWithTimeoutAndAbort(slow, { timeoutMs: 15 }), { status: 'timeout' })
})

test('fetchAndValidatePreviewResponse returns raw PDF bytes without creating Blob URLs', async () => {
  let blobUrlCalls = 0
  const result = await fetchAndValidatePreviewResponse('https://storage.local/doc.pdf', {
    fetchImpl: async () =>
      makeChunkedResponse([PDF_BYTES], {
        'content-type': 'application/pdf',
        'content-length': String(PDF_BYTES.byteLength),
      }),
    createObjectUrl: () => {
      blobUrlCalls += 1
      return 'blob:should-not-happen'
    },
  })

  assert.equal(result.status, 'preview')
  assert.equal(result.kind, 'pdf')
  if (result.status === 'preview' && result.kind === 'pdf') {
    assert.deepEqual(Array.from(result.bytes), Array.from(PDF_BYTES))
  }
  assert.equal(blobUrlCalls, 0)
})

test('fetchAndValidatePreviewResponse creates and revokes Blob URLs for validated images', async () => {
  const revoked: string[] = []
  const result = await fetchAndValidatePreviewResponse('https://storage.local/img.png', {
    fetchImpl: async () =>
      makeChunkedResponse([PNG_BYTES], { 'content-type': 'image/png' }),
    createObjectUrl: () => 'blob:mock-png',
    revokeObjectUrl: (url) => revoked.push(url),
  })

  assert.equal(result.status, 'preview')
  assert.equal(result.kind, 'image')
  if (result.status === 'preview' && result.kind === 'image') {
    assert.equal(result.objectUrl, 'blob:mock-png')
    result.revoke()
    assert.deepEqual(revoked, ['blob:mock-png'])
  }
})

test('fetchAndValidatePreviewResponse does not allocate Blob URL if aborted right as final chunk finishes', async () => {
  const ac = new AbortController()
  let blobUrlCalls = 0
  let delivered = false

  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (!delivered) {
        delivered = true
        controller.enqueue(PNG_BYTES)
        // Abort immediately after final chunk is queued before closing stream
        ac.abort()
      } else {
        controller.close()
      }
    },
  })

  const result = await fetchAndValidatePreviewResponse('https://storage.local/race.png', {
    signal: ac.signal,
    fetchImpl: async () => new Response(stream, { status: 200, headers: { 'content-type': 'image/png' } }),
    createObjectUrl: () => {
      blobUrlCalls += 1
      return 'blob:must-not-create'
    },
  })

  assert.equal(result.status, 'aborted')
  assert.equal(blobUrlCalls, 0)
})

test('fetchAndValidatePreviewResponse enforces Content-Length, streaming cap, non-numeric header, and body cancel on HTTP error', async () => {
  assert.equal(DEFAULT_PREVIEW_MAX_BYTES, 20 * 1024 * 1024)
  let oversizedCancelled = false
  const oversized = await fetchAndValidatePreviewResponse('https://storage.local/huge.pdf', {
    maxBytes: 100,
    fetchImpl: async () =>
      makeChunkedResponse(
        [new Uint8Array(200)],
        { 'content-type': 'application/pdf', 'content-length': '150' },
        () => {
          oversizedCancelled = true
        }
      ),
  })
  assert.equal(oversized.status, 'too_large')
  assert.equal(oversizedCancelled, true)

  let streamCancelled = false
  let chunksPulled = 0
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      chunksPulled += 1
      controller.enqueue(new Uint8Array(40))
      if (chunksPulled > 10) controller.close()
    },
    cancel() {
      streamCancelled = true
    },
  })
  const streamed = await fetchAndValidatePreviewResponse('https://storage.local/stream.pdf', {
    maxBytes: 100,
    fetchImpl: async () =>
      new Response(stream, { status: 200, headers: { 'content-type': 'application/pdf', 'content-length': 'not-a-number' } }),
  })
  assert.equal(streamed.status, 'too_large')
  assert.equal(streamCancelled, true)
  assert.equal(chunksPulled <= 4, true)

  let errorBodyCancelled = false
  const errStream = new ReadableStream<Uint8Array>({
    pull(controller) {
      controller.enqueue(new Uint8Array([1, 2, 3]))
    },
    cancel() {
      errorBodyCancelled = true
    },
  })
  const httpErr = await fetchAndValidatePreviewResponse('https://storage.local/forbidden.pdf', {
    fetchImpl: async () => new Response(errStream, { status: 403 }),
  })
  assert.equal(httpErr.status, 'error')
  assert.equal(errorBodyCancelled, true)
})

test('fetchAndValidatePreviewResponse handles pre-aborted, in-flight abort, timeout, and invalid payloads without Blob URLs', async () => {
  let blobUrlCalls = 0
  const createObjectUrl = () => {
    blobUrlCalls += 1
    return 'blob:unexpected'
  }

  const preAborted = new AbortController()
  preAborted.abort()
  let fetchCalled = false
  assert.equal(
    (
      await fetchAndValidatePreviewResponse('https://storage.local/doc.pdf', {
        signal: preAborted.signal,
        fetchImpl: async () => {
          fetchCalled = true
          return new Response(PDF_BYTES)
        },
        createObjectUrl,
      })
    ).status,
    'aborted'
  )
  assert.equal(fetchCalled, false)

  const inFlight = new AbortController()
  const abortPromise = fetchAndValidatePreviewResponse('https://storage.local/slow.pdf', {
    signal: inFlight.signal,
    fetchImpl: (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('Aborted')
          err.name = 'AbortError'
          reject(err)
        })
      }),
    createObjectUrl,
  })
  setTimeout(() => inFlight.abort(), 15)
  assert.equal((await abortPromise).status, 'aborted')

  const timeoutResult = await fetchAndValidatePreviewResponse('https://storage.local/timeout.pdf', {
    timeoutMs: 25,
    fetchImpl: (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('Aborted')
          err.name = 'AbortError'
          reject(err)
        })
      }),
    createObjectUrl,
  })
  assert.equal(timeoutResult.status, 'timeout')

  assert.equal(
    (
      await fetchAndValidatePreviewResponse('https://storage.local/fake.pdf', {
        fetchImpl: async () => makeChunkedResponse([HTML_BYTES], { 'content-type': 'application/pdf' }),
        createObjectUrl,
      })
    ).status,
    'invalid'
  )

  assert.equal(
    (
      await fetchAndValidatePreviewResponse('https://storage.local/anim.gif', {
        fetchImpl: async () => makeChunkedResponse([GIF_BYTES], { 'content-type': 'image/gif' }),
        createObjectUrl,
      })
    ).status,
    'invalid'
  )

  assert.equal(blobUrlCalls, 0)
})

test('Structural invariants: no iframe, no CDN worker, and language toggle excluded from PDF effect deps', () => {
  const root = process.cwd()
  const viewerSrc = fs.readFileSync(
    path.join(root, 'src', 'components', 'academics', 'PdfCanvasPreview.tsx'),
    'utf8'
  )
  const materialsSrc = fs.readFileSync(
    path.join(root, 'src', 'components', 'academics', 'MaterialsWorkspace.tsx'),
    'utf8'
  )

  assert.equal(materialsSrc.includes('<iframe'), false)
  assert.equal(viewerSrc.includes('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'), true)
  assert.equal(/https?:\/\//.test(viewerSrc), false)
  assert.match(viewerSrc, /\},\s*\[bytes\]\)/)
  assert.match(viewerSrc, /\},\s*\[pdfDoc,\s*pageNumber,\s*zoom\]\)/)
  assert.equal(/overflow-auto[^"]*justify-center/.test(viewerSrc), false)
  assert.match(viewerSrc, /<canvas[\s\S]*className="[^"]*\bmx-auto\b[^"]*\bshrink-0\b/)
})
