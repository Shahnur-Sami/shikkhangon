import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { useLanguage } from '../../contexts/LanguageContext'
import {
  buildPdfDocumentOptions,
  clampPdfZoom,
  computeClampedCanvasSize,
  createCanvasRenderCoordinator,
  destroyPdfResources,
  isPdfRenderCancelledError,
  PDF_MAX_ZOOM,
  PDF_MIN_ZOOM,
  PDF_ZOOM_STEP,
} from '../../lib/pdfConfig'

// Bundle worker locally via Vite asset URL — never load from an external CDN.
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

interface PdfCanvasPreviewProps {
  bytes: Uint8Array
  title: string
  onFallbackDownload: () => void
  downloadBusy?: boolean
}

type PdfPreviewError =
  | { kind: 'load'; detail?: string }
  | { kind: 'render'; detail?: string }
  | { kind: 'canvas' }

export default function PdfCanvasPreview({
  bytes,
  title,
  onFallbackDownload,
  downloadBusy = false,
}: PdfCanvasPreviewProps) {
  const { t } = useLanguage()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const renderCoordinatorRef = useRef(createCanvasRenderCoordinator())
  const loadOwnerRef = useRef(0)

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null)
  const [pageCount, setPageCount] = useState(0)
  const [pageNumber, setPageNumber] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [loadingDoc, setLoadingDoc] = useState(true)
  const [renderingPage, setRenderingPage] = useState(false)
  const [errorState, setErrorState] = useState<PdfPreviewError | null>(null)

  // Load the PDF document into a dedicated local worker and destroy resources safely on bytes change/unmount.
  // Intentionally omits `t` so EN/BN language toggles never reload the PDF or reset page/zoom.
  useEffect(() => {
    let active = true
    const ownerToken = ++loadOwnerRef.current
    const isCanvasOwner = () => loadOwnerRef.current === ownerToken
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null
    let worker: pdfjsLib.PDFWorker | null = null
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null
    const coordinator = renderCoordinatorRef.current
    const canvasAtMount = canvasRef.current

    setLoadingDoc(true)
    setErrorState(null)
    setPdfDoc(null)
    setPageCount(0)
    setPageNumber(1)
    setZoom(1)

    const load = async () => {
      try {
        worker = new pdfjsLib.PDFWorker()
        loadingTask = pdfjsLib.getDocument({
          ...buildPdfDocumentOptions(bytes),
          worker,
        })
        const doc = await loadingTask.promise
        if (!active) {
          await destroyPdfResources({
            doc,
            loadingTask,
            worker,
            canvas: canvasAtMount,
            shouldClearCanvas: isCanvasOwner,
          })
          return
        }
        loadedDoc = doc
        setPdfDoc(doc)
        setPageCount(doc.numPages)
      } catch (err) {
        if (!active) return
        setErrorState({
          kind: 'load',
          detail: err instanceof Error ? err.message : undefined,
        })
      } finally {
        if (active) {
          setLoadingDoc(false)
        }
      }
    }

    void load()

    return () => {
      active = false
      const docToDestroy = loadedDoc
      const taskToDestroy = loadingTask
      const workerToDestroy = worker
      void (async () => {
        await coordinator.cancelActive()
        await destroyPdfResources({
          doc: docToDestroy,
          loadingTask: taskToDestroy,
          worker: workerToDestroy,
          canvas: canvasAtMount,
          shouldClearCanvas: isCanvasOwner,
        })
      })()
    }
  }, [bytes])

  // Render the active page onto the canvas via the serialized coordinator so cancelled renders
  // finish settling before the next render touches the same <canvas>.
  useEffect(() => {
    if (!pdfDoc) return
    const canvas = canvasRef.current
    if (!canvas) return

    let active = true
    const coordinator = renderCoordinatorRef.current
    setRenderingPage(true)
    setErrorState(null)

    const renderPage = async () => {
      try {
        await coordinator.schedule(
          () => active,
          async () => {
            const page = await pdfDoc.getPage(pageNumber)
            if (!active) {
              page.cleanup()
              return null
            }

            const cssViewport = page.getViewport({ scale: zoom })
            const { scaleFactor, pixelWidth, pixelHeight } = computeClampedCanvasSize({
              viewportWidth: cssViewport.width,
              viewportHeight: cssViewport.height,
              devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio : 1,
            })

            const context = canvas.getContext('2d')
            if (!context) {
              page.cleanup()
              if (active) {
                setErrorState({ kind: 'canvas' })
              }
              return null
            }

            canvas.width = pixelWidth
            canvas.height = pixelHeight
            canvas.style.width = `${Math.floor(cssViewport.width)}px`
            canvas.style.height = `${Math.floor(cssViewport.height)}px`

            const renderTask = page.render({
              canvasContext: context,
              viewport: cssViewport,
              transform: scaleFactor !== 1 ? [scaleFactor, 0, 0, scaleFactor, 0, 0] : undefined,
            })

            return {
              cancel: () => renderTask.cancel(),
              promise: renderTask.promise.finally(() => {
                page.cleanup()
              }),
            }
          }
        )
      } catch (err) {
        if (!active || isPdfRenderCancelledError(err)) return
        setErrorState({
          kind: 'render',
          detail: err instanceof Error ? err.message : undefined,
        })
      } finally {
        if (active) {
          setRenderingPage(false)
        }
      }
    }

    void renderPage()

    return () => {
      active = false
      void coordinator.cancelActive()
    }
  }, [pdfDoc, pageNumber, zoom])

  const translatedErrorMsg = errorState
    ? errorState.kind === 'canvas'
      ? t('Canvas context unavailable.', 'ক্যানভাস রেন্ডারিং উপলব্ধ নয়।')
      : errorState.detail ||
        (errorState.kind === 'render'
          ? t('Failed to render PDF page.', 'পিডিএফ পৃষ্ঠা লোড করা যায়নি।')
          : t('Unable to render this PDF inline.', 'এই পিডিএফ ফাইলটি প্রিভিউ করা যাচ্ছে না।'))
    : null

  if (errorState) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
        <AlertTriangle size={32} className="text-amber-600 dark:text-amber-400" />
        <div className="space-y-1 max-w-md">
          <p className="font-semibold text-sm text-brand-dark dark:text-zinc-100">
            {t('PDF preview unavailable', 'পিডিএফ প্রিভিউ উপলব্ধ নয়')}
          </p>
          <p className="text-xs text-brand-dark/65 dark:text-zinc-400 break-words">
            {translatedErrorMsg}
          </p>
        </div>
        <button
          type="button"
          disabled={downloadBusy}
          onClick={onFallbackDownload}
          className="btn-primary py-1.5 px-3 text-xs"
        >
          <Download size={14} /> {t('Download File', 'ফাইল ডাউনলোড')}
        </button>
      </div>
    )
  }

  return (
    <div className="w-full h-full flex flex-col min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-cream-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 rounded-t-lg">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={loadingDoc || pageNumber <= 1}
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            className="btn-outline py-1 px-2 text-xs disabled:opacity-50"
            aria-label={t('Previous page', 'আগের পৃষ্ঠা')}
          >
            <ChevronLeft size={14} />
          </button>
          <span className="text-xs font-medium min-w-[84px] text-center tabular-nums">
            {pageCount > 0 ? t(`Page ${pageNumber} / ${pageCount}`, `পৃষ্ঠা ${pageNumber} / ${pageCount}`) : '—'}
          </span>
          <button
            type="button"
            disabled={loadingDoc || pageNumber >= pageCount}
            onClick={() => setPageNumber((p) => Math.min(pageCount, p + 1))}
            className="btn-outline py-1 px-2 text-xs disabled:opacity-50"
            aria-label={t('Next page', 'পরের পৃষ্ঠা')}
          >
            <ChevronRight size={14} />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={loadingDoc || zoom <= PDF_MIN_ZOOM}
            onClick={() => setZoom((z) => clampPdfZoom(z - PDF_ZOOM_STEP))}
            className="btn-outline py-1 px-2 text-xs disabled:opacity-50"
            aria-label={t('Zoom out', 'ছোট করুন')}
          >
            <ZoomOut size={14} />
          </button>
          <button
            type="button"
            disabled={loadingDoc || zoom === 1}
            onClick={() => setZoom(1)}
            className="text-xs font-medium min-w-[48px] text-center px-1.5 py-1 rounded hover:bg-cream-100 dark:hover:bg-zinc-800 disabled:opacity-50 tabular-nums"
            title={t('Reset zoom', 'জুম রিসেট করুন')}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            disabled={loadingDoc || zoom >= PDF_MAX_ZOOM}
            onClick={() => setZoom((z) => clampPdfZoom(z + PDF_ZOOM_STEP))}
            className="btn-outline py-1 px-2 text-xs disabled:opacity-50"
            aria-label={t('Zoom in', 'বড় করুন')}
          >
            <ZoomIn size={14} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3 flex items-start relative bg-cream-50 dark:bg-zinc-950 rounded-b-lg">
        {(loadingDoc || renderingPage) && (
          <div className="absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/90 dark:bg-zinc-900/90 border border-cream-200 dark:border-zinc-700 text-xs shadow-sm">
            <Loader2 size={13} className="animate-spin" />
            <span>{loadingDoc ? t('Loading PDF...', 'পিডিএফ লোড হচ্ছে...') : t('Rendering...', 'রেন্ডার হচ্ছে...')}</span>
          </div>
        )}

        <canvas
          ref={canvasRef}
          role="img"
          aria-label={title}
          className="mx-auto shrink-0 bg-white shadow-md rounded max-w-none"
        />
      </div>
    </div>
  )
}
