import { AlertTriangle, X } from 'lucide-react'

interface ConfirmModalProps {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Reusable in-app confirmation modal for destructive actions. */
export default function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'নিশ্চিত করুন',
  cancelLabel = 'বাতিল',
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-dark/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl max-w-md w-full border border-cream-200 dark:border-zinc-800 overflow-hidden animate-fade-in">
        <div className="p-5 flex items-start justify-between gap-3 border-b border-cream-100 dark:border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-center justify-center flex-shrink-0">
              <AlertTriangle size={20} className="text-brand-red" />
            </div>
            <h3 className="bengali font-bold text-brand-dark dark:text-white text-lg">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="p-1.5 rounded-lg hover:bg-cream-100 dark:hover:bg-zinc-800 text-brand-dark/60 dark:text-zinc-400"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-5">
          <p className="bengali text-sm text-brand-dark/75 dark:text-zinc-300 leading-relaxed">{description}</p>
        </div>
        <div className="px-5 py-4 bg-cream-50 dark:bg-zinc-950 border-t border-cream-100 dark:border-zinc-800 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="px-4 py-2 rounded-lg border border-cream-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-brand-dark dark:text-zinc-200 text-sm font-semibold hover:bg-cream-100 dark:hover:bg-zinc-800 transition-colors bengali"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-brand-red text-white text-sm font-semibold hover:bg-brand-red/90 transition-colors disabled:opacity-60 bengali"
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
