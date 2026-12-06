import { useEffect, useState, useMemo } from 'react'
import { Search, Download, CheckCircle, FileText, Clock, AlertCircle } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { logSupabaseError } from '../../lib/supabaseError'
import AdminLayout from './AdminLayout'
import SubmissionReviewModal from '../../components/SubmissionReviewModal'
import toast from 'react-hot-toast'
import type { Assignment, AssignmentSubmission } from '../../types/database'
import { downloadPrivateFile, formatBytes } from '../../lib/storage'

export default function AdminSubmissions() {
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([])
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterAssignment, setFilterAssignment] = useState('')
  const [filterReview, setFilterReview] = useState('')
  const [reviewTarget, setReviewTarget] = useState<AssignmentSubmission | null>(null)
  const [savingReview, setSavingReview] = useState(false)

  const fetchData = async () => {
    try {
      const [subRes, asgRes] = await Promise.all([
        supabase
          .from('assignment_submissions')
          .select('*, student:profiles(full_name, student_id, email, class_name), assignment:assignments(id, title, class_name, max_marks, subject:subjects(name_bn))')
          .order('submitted_at', { ascending: false }),
        supabase.from('assignments').select('id, title, max_marks').order('created_at', { ascending: false }),
      ])
      if (subRes.error) throw subRes.error
      if (asgRes.error) throw asgRes.error
      setSubmissions((subRes.data as AssignmentSubmission[]) || [])
      setAssignments((asgRes.data as Assignment[]) || [])
    } catch (err) {
      toast.error(logSupabaseError('AdminSubmissions.fetchData', err, 'সাবমিশন লোড করতে সমস্যা হয়েছে'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return submissions.filter((sub) => {
      const matchSearch =
        !q ||
        sub.student?.full_name?.toLowerCase().includes(q) ||
        sub.student?.student_id?.toLowerCase().includes(q) ||
        sub.assignment?.title?.toLowerCase().includes(q) ||
        sub.file_name?.toLowerCase().includes(q)
      const matchAsg = !filterAssignment || sub.assignment_id === filterAssignment
      const matchReview =
        !filterReview ||
        (filterReview === 'reviewed' ? sub.is_reviewed : !sub.is_reviewed)
      return matchSearch && matchAsg && matchReview
    })
  }, [submissions, search, filterAssignment, filterReview])

  const handleSaveReview = async (payload: {
    submissionId: string
    marks: number | null
    maxMarks: number | null
    adminRemarks: string
    feedbackReleased: boolean
  }) => {
    setSavingReview(true)
    try {
      const { error } = await supabase
        .from('assignment_submissions')
        .update({
          is_reviewed: true,
          marks: payload.marks,
          max_marks: payload.maxMarks,
          admin_remarks: payload.adminRemarks || null,
          feedback_released: payload.feedbackReleased,
          reviewed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', payload.submissionId)

      if (error) throw error
      toast.success('সাবমিশন মূল্যায়ন সংরক্ষিত হয়েছে!')
      setReviewTarget(null)
      await fetchData()
    } catch (err) {
      toast.error(logSupabaseError('AdminSubmissions.handleSaveReview', err, 'মূল্যায়ন সংরক্ষণ করতে সমস্যা হয়েছে'))
    } finally {
      setSavingReview(false)
    }
  }

  return (
    <AdminLayout title="জমাকৃত অ্যাসাইনমেন্ট">
      <SubmissionReviewModal
        submission={reviewTarget}
        defaultMaxMarks={reviewTarget?.assignment?.max_marks ?? 100}
        saving={savingReview}
        onClose={() => setReviewTarget(null)}
        onSave={handleSaveReview}
      />

      {/* Summary Badges */}
      <div className="flex gap-3 mb-5 flex-wrap">
        <span className="badge-dark bengali text-sm">মোট সাবমিশন: {submissions.length}</span>
        <span className="badge-red bengali text-sm">
          পর্যালোচনা বাকি: {submissions.filter((s) => !s.is_reviewed).length}
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-dark/40" />
          <input
            type="text"
            placeholder="শিক্ষার্থীর নাম, Student ID বা অ্যাসাইনমেন্ট খুঁজুন..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field pl-9 bengali"
          />
        </div>
        <select
          value={filterAssignment}
          onChange={(e) => setFilterAssignment(e.target.value)}
          className="input-field sm:w-56 bengali"
        >
          <option value="">সকল অ্যাসাইনমেন্ট</option>
          {assignments.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title}
            </option>
          ))}
        </select>
        <select
          value={filterReview}
          onChange={(e) => setFilterReview(e.target.value)}
          className="input-field sm:w-44 bengali"
        >
          <option value="">সকল স্ট্যাটাস</option>
          <option value="pending">মূল্যায়ন বাকি</option>
          <option value="reviewed">মূল্যায়িত</option>
        </select>
      </div>

      {loading ? (
        <div className="text-center py-16 bengali text-brand-dark/40">লোড হচ্ছে...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 card">
          <FileText size={40} className="mx-auto text-brand-dark/20 mb-3" />
          <p className="bengali text-brand-dark/50">কোনো সাবমিশন পাওয়া যায়নি</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-cream-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-cream-200">
                  <th className="table-header bengali">শিক্ষার্থী ও ID</th>
                  <th className="table-header bengali">অ্যাসাইনমেন্ট</th>
                  <th className="table-header bengali">ফাইল ও তারিখ</th>
                  <th className="table-header bengali">অবস্থা ও নম্বর</th>
                  <th className="table-header bengali">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((sub) => (
                  <tr key={sub.id} className="border-b border-cream-100 hover:bg-cream-50 transition-colors">
                    <td className="table-cell">
                      <p className="bengali font-semibold text-brand-dark text-sm">
                        {sub.student?.full_name || '—'}
                      </p>
                      <p className="font-mono text-xs text-brand-red">{sub.student?.student_id || '—'}</p>
                    </td>
                    <td className="table-cell">
                      <p className="bengali font-medium text-brand-dark text-sm">
                        {sub.assignment?.title || '—'}
                      </p>
                      {sub.assignment?.subject?.name_bn && (
                        <p className="bengali text-xs text-brand-dark/50">{sub.assignment.subject.name_bn}</p>
                      )}
                    </td>
                    <td className="table-cell">
                      <p className="text-xs font-medium text-brand-dark truncate max-w-[200px]">{sub.file_name}</p>
                      <p className="text-xs text-brand-dark/50 mt-0.5">
                        {new Date(sub.submitted_at).toLocaleString('bn-BD')}
                        {sub.file_size ? ` · ${formatBytes(sub.file_size)}` : ''}
                      </p>
                    </td>
                    <td className="table-cell">
                      <div className="flex flex-col gap-1 items-start">
                        {sub.is_reviewed ? (
                          <span className="inline-flex items-center gap-1 text-xs text-green-700 bg-green-50 px-2 py-0.5 rounded-full font-semibold bengali">
                            <CheckCircle size={11} /> মূল্যায়িত
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full font-semibold bengali">
                            <Clock size={11} /> পেন্ডিং
                          </span>
                        )}
                        {sub.is_late && (
                          <span className="inline-flex items-center gap-1 text-xs text-orange-700 font-semibold bengali">
                            <AlertCircle size={11} /> দেরিতে
                          </span>
                        )}
                        {sub.marks !== null && sub.marks !== undefined && (
                          <span className="text-xs font-bold text-blue-700">
                            {sub.marks}/{sub.max_marks ?? sub.assignment?.max_marks ?? 100}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="table-cell">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => downloadPrivateFile('assignment-submissions', sub.file_path, sub.file_name)}
                          className="p-1.5 rounded-lg bg-brand-red/10 text-brand-red hover:bg-brand-red/20 transition-colors"
                          title="সাবমিশন ডাউনলোড"
                        >
                          <Download size={15} />
                        </button>
                        <button
                          onClick={() => setReviewTarget(sub)}
                          className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold bengali transition-colors"
                        >
                          {sub.is_reviewed ? 'সম্পাদনা' : 'মূল্যায়ন'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminLayout>
  )
}
