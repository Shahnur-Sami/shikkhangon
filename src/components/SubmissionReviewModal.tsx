import { useState, useEffect } from 'react'
import { X, CheckCircle } from 'lucide-react'
import type { AssignmentSubmission } from '../types/database'

interface SubmissionReviewModalProps {
  submission: AssignmentSubmission | null
  defaultMaxMarks?: number
  saving?: boolean
  onClose: () => void
  onSave: (payload: {
    submissionId: string
    marks: number | null
    maxMarks: number | null
    adminRemarks: string
    feedbackReleased: boolean
  }) => Promise<void>
}

export default function SubmissionReviewModal({
  submission,
  defaultMaxMarks = 100,
  saving = false,
  onClose,
  onSave,
}: SubmissionReviewModalProps) {
  const [marks, setMarks] = useState('')
  const [maxMarks, setMaxMarks] = useState(String(defaultMaxMarks))
  const [remarks, setRemarks] = useState('')
  const [released, setReleased] = useState(true)

  useEffect(() => {
    if (submission) {
      setMarks(submission.marks !== null && submission.marks !== undefined ? String(submission.marks) : '')
      setMaxMarks(
        submission.max_marks !== null && submission.max_marks !== undefined
          ? String(submission.max_marks)
          : String(defaultMaxMarks)
      )
      setRemarks(submission.admin_remarks || '')
      setReleased(submission.feedback_released !== false)
    }
  }, [submission, defaultMaxMarks])

  if (!submission) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    await onSave({
      submissionId: submission.id,
      marks: marks.trim() === '' ? null : Number(marks),
      maxMarks: maxMarks.trim() === '' ? null : Number(maxMarks),
      adminRemarks: remarks.trim(),
      feedbackReleased: released,
    })
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-brand-dark/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden">
        <div className="p-5 border-b border-cream-200 flex items-center justify-between">
          <div>
            <h3 className="bengali font-bold text-brand-dark text-lg">সাবমিশন মূল্যায়ন</h3>
            <p className="text-xs text-brand-dark/60 bengali">
              {submission.student?.full_name || 'Student'} ({submission.student?.student_id || '—'})
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-cream-100" aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label bengali">প্রাপ্ত নম্বর (Marks)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={marks}
                onChange={(e) => setMarks(e.target.value)}
                className="input-field"
                placeholder="যেমন: ১৮"
              />
            </div>
            <div>
              <label className="label bengali">পূর্ণমান (Max Marks)</label>
              <input
                type="number"
                step="1"
                min="1"
                value={maxMarks}
                onChange={(e) => setMaxMarks(e.target.value)}
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label className="label bengali">মন্তব্য / ফিডব্যাক</label>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={4}
              className="input-field bengali resize-none"
              placeholder="শিক্ষার্থীর কাজের উপর মন্তব্য লিখুন..."
            />
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={released}
              onChange={(e) => setReleased(e.target.checked)}
              className="rounded"
            />
            <span className="bengali text-sm text-brand-dark">শিক্ষার্থীর কাছে নম্বর ও মন্তব্য প্রকাশ করুন</span>
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="btn-outline py-2 px-4 text-sm bengali">
              বাতিল
            </button>
            <button type="submit" disabled={saving} className="btn-primary py-2 px-5 text-sm">
              <CheckCircle size={15} />
              <span className="bengali">{saving ? 'সংরক্ষণ...' : 'মূল্যায়ন সংরক্ষণ'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
