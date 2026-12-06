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
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-cream-200 overflow-hidden animate-fade-in">
        <div className="p-5 flex items-start justify-between gap-3 border-b border-cream-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center flex-shrink-0">
              <AlertTriangle size={20} className="text-brand-red" />
            </div>
            <h3 className="bengali font-bold text-brand-dark text-lg">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="p-1.5 rounded-lg hover:bg-cream-100 text-brand-dark/60"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-5">
          <p className="bengali text-sm text-brand-dark/75 leading-relaxed">{description}</p>
        </div>
        <div className="px-5 py-4 bg-cream-50 border-t border-cream-100 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="px-4 py-2 rounded-lg border border-cream-300 bg-white text-brand-dark text-sm font-semibold hover:bg-cream-100 transition-colors bengali"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-brand-red text-white text-sm font-semibold hover:bg-brand-red/90 transition-colors disabled:opacity-60 bengali"
          >
            {loading ? 'প্রক্রিয়াকরণ...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
