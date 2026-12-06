import { useEffect, useState, useRef } from 'react'
import { Plus, Trash2, Eye, Download, CheckCircle, FileText, Edit3 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { logSupabaseError } from '../../lib/supabaseError'
import AdminLayout from './AdminLayout'
import ConfirmModal from '../../components/ConfirmModal'
import SubmissionReviewModal from '../../components/SubmissionReviewModal'
import toast from 'react-hot-toast'
import { formatDistanceToNow } from 'date-fns'
import type { Assignment, AssignmentSubmission, Subject } from '../../types/database'
import { downloadPrivateFile, sanitizeStorageFileName } from '../../lib/storage'

const emptyForm = {
  title: '',
  instructions: '',
  subject_id: '',
  class_name: '',
  batch: '',
  deadline: '',
  max_marks: '100',
  is_published: true,
}

function toLocalDatetimeInput(iso: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function AdminAssignments() {
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([])
  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null)
  const [reviewTarget, setReviewTarget] = useState<AssignmentSubmission | null>(null)
  const [savingReview, setSavingReview] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<Assignment | null>(null)
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState(emptyForm)

  const fetchData = async () => {
    try {
      const [a, s] = await Promise.all([
        supabase
          .from('assignments')
          .select('*, subject:subjects(id, name_bn, name_en)')
          .order('created_at', { ascending: false }),
        supabase.from('subjects').select('*').eq('is_active', true).order('display_order'),
      ])
      if (a.error) throw a.error
      if (s.error) throw s.error
      setAssignments((a.data as Assignment[]) || [])
      setSubjects((s.data as Subject[]) || [])
    } catch (err) {
      toast.error(logSupabaseError('AdminAssignments.fetchData', err, 'অ্যাসাইনমেন্ট লোড করতে সমস্যা হয়েছে'))
    } finally {
      setLoading(false)
    }
  }

  const fetchSubmissions = async (assignment: Assignment) => {
    const { data, error } = await supabase
      .from('assignment_submissions')
      .select('*, student:profiles(full_name, student_id, email)')
      .eq('assignment_id', assignment.id)
      .order('submitted_at', { ascending: false })
    if (error) {
      toast.error(logSupabaseError('AdminAssignments.fetchSubmissions', error, 'সাবমিশন লোড করতে সমস্যা হয়েছে'))
      return
    }
    setSubmissions((data as AssignmentSubmission[]) || [])
    setSelectedAssignment(assignment)
  }

  useEffect(() => {
    fetchData()
  }, [])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) {
      toast.error('শিরোনাম আবশ্যক')
      return
    }
    setSubmitting(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const file = fileRef.current?.files?.[0]
      let fileFields: { file_path?: string; file_name?: string } = {}

      if (file) {
        const path = `assignments/${Date.now()}-${sanitizeStorageFileName(file.name)}`
        const { error: uploadErr } = await supabase.storage.from('assignments').upload(path, file)
        if (uploadErr) throw uploadErr
        fileFields = { file_path: path, file_name: file.name }
      }

      const payload = {
        title: form.title.trim(),
        instructions: form.instructions.trim() || null,
        subject_id: form.subject_id || null,
        class_name: form.class_name || null,
        batch: form.batch.trim() || null,
        deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
        max_marks: form.max_marks ? Number(form.max_marks) : 100,
        is_published: form.is_published,
        ...fileFields,
      }

      if (editingId) {
        const { error } = await supabase
          .from('assignments')
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq('id', editingId)
        if (error) throw error
        toast.success('অ্যাসাইনমেন্ট আপডেট হয়েছে!')
      } else {
        const { error } = await supabase.from('assignments').insert([
          { ...payload, created_by: user?.id },
        ])
        if (error) throw error
        toast.success('অ্যাসাইনমেন্ট তৈরি হয়েছে!')
      }

      setForm(emptyForm)
      if (fileRef.current) fileRef.current.value = ''
      setEditingId(null)
      setShowForm(false)
      await fetchData()
    } catch (err) {
      toast.error(logSupabaseError('AdminAssignments.handleSave', err, 'অ্যাসাইনমেন্ট সংরক্ষণ করতে সমস্যা হয়েছে'))
    } finally {
      setSubmitting(false)
    }
  }

  const startEdit = (a: Assignment) => {
    setForm({
      title: a.title,
      instructions: a.instructions || '',
      subject_id: a.subject_id || '',
      class_name: a.class_name || '',
      batch: a.batch || '',
      deadline: toLocalDatetimeInput(a.deadline),
      max_marks: a.max_marks ? String(a.max_marks) : '100',
      is_published: a.is_published,
    })
    if (fileRef.current) fileRef.current.value = ''
    setEditingId(a.id)
    setShowForm(true)
  }

  const togglePublish = async (id: string, current: boolean) => {
    const { error } = await supabase.from('assignments').update({ is_published: !current }).eq('id', id)
    if (error) {
      toast.error(logSupabaseError('AdminAssignments.togglePublish', error, 'স্ট্যাটাস পরিবর্তন করা যায়নি'))
      return
    }
    await fetchData()
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    const { error } = await supabase.from('assignments').delete().eq('id', confirmDelete.id)
    if (error) {
      toast.error(logSupabaseError('AdminAssignments.handleDelete', error, 'মুছে ফেলতে সমস্যা হয়েছে'))
    } else {
      toast.success('অ্যাসাইনমেন্ট মুছে দেওয়া হয়েছে')
      await fetchData()
    }
    setConfirmDelete(null)
  }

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
      toast.success('মূল্যায়ন সংরক্ষিত হয়েছে!')
      setReviewTarget(null)
      if (selectedAssignment) await fetchSubmissions(selectedAssignment)
    } catch (err) {
      toast.error(logSupabaseError('AdminAssignments.handleSaveReview', err, 'মূল্যায়ন সংরক্ষণ করতে সমস্যা হয়েছে'))
    } finally {
      setSavingReview(false)
    }
  }

  return (
    <AdminLayout title="অ্যাসাইনমেন্ট ব্যবস্থাপনা">
      <ConfirmModal
        open={Boolean(confirmDelete)}
        title="অ্যাসাইনমেন্ট মুছুন"
        description={`আপনি কি নিশ্চিতভাবে "${confirmDelete?.title || ''}" অ্যাসাইনমেন্টটি মুছে ফেলতে চান? এর সাথে সম্পর্কিত সাবমিশনগুলোও মুছে যাবে।`}
        confirmLabel="মুছে ফেলুন"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={handleDelete}
      />

      <SubmissionReviewModal
        submission={reviewTarget}
        defaultMaxMarks={selectedAssignment?.max_marks ?? 100}
        saving={savingReview}
        onClose={() => setReviewTarget(null)}
        onSave={handleSaveReview}
      />

      {/* Submissions panel */}
      {selectedAssignment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-dark/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-5 border-b border-cream-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="bengali font-bold text-brand-dark text-lg truncate">{selectedAssignment.title}</h3>
                <p className="bengali text-xs text-brand-dark/60">মোট সাবমিশন: {submissions.length}টি</p>
              </div>
              <button
                onClick={() => setSelectedAssignment(null)}
                className="px-3 py-1.5 hover:bg-cream-100 rounded-lg bengali text-sm font-medium"
              >
                বন্ধ করুন
              </button>
            </div>
            <div className="p-5">
              {submissions.length === 0 ? (
                <p className="bengali text-brand-dark/50 text-center py-8">কোনো সাবমিশন নেই</p>
              ) : (
                <div className="space-y-3">
                  {submissions.map((sub) => (
                    <div key={sub.id} className="p-4 bg-cream-50 rounded-xl border border-cream-200">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div>
                          <p className="bengali font-bold text-brand-dark">{sub.student?.full_name || '—'}</p>
                          <p className="font-mono text-xs text-brand-red">{sub.student?.student_id}</p>
                          <p className="text-xs text-brand-dark/50 mt-1">
                            {sub.file_name} · {formatDistanceToNow(new Date(sub.submitted_at), { addSuffix: true })}
                            {sub.is_late && <span className="ml-1 text-orange-600 font-semibold">· দেরিতে</span>}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => downloadPrivateFile('assignment-submissions', sub.file_path, sub.file_name)}
                            className="p-1.5 bg-brand-red/10 text-brand-red rounded-lg hover:bg-brand-red/20 transition-colors"
                            title="ডাউনলোড"
                          >
                            <Download size={15} />
                          </button>
                          <button
                            onClick={() => setReviewTarget(sub)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold bengali inline-flex items-center gap-1 transition-colors ${
                              sub.is_reviewed
                                ? 'bg-green-50 text-green-700 hover:bg-green-100'
                                : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                            }`}
                          >
                            <CheckCircle size={13} />
                            {sub.is_reviewed ? 'মূল্যায়িত (সম্পাদনা)' : 'মূল্যায়ন করুন'}
                          </button>
                        </div>
                      </div>
                      {(sub.marks !== null && sub.marks !== undefined) && (
                        <p className="mt-2 text-xs font-semibold text-blue-700">
                          নম্বর: {sub.marks} / {sub.max_marks ?? selectedAssignment.max_marks ?? 100}
                        </p>
                      )}
                      {sub.admin_remarks && (
                        <p className="mt-1 text-xs text-brand-dark/70 bengali italic">মন্তব্য: {sub.admin_remarks}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex justify-between items-center mb-5">
        <p className="bengali text-brand-dark/60 text-sm">মোট: {assignments.length}টি অ্যাসাইনমেন্ট</p>
        <button
          onClick={() => {
            setShowForm(!showForm)
            setEditingId(null)
            setForm(emptyForm)
          }}
          className="btn-primary text-sm"
        >
          <Plus size={16} />
          <span className="bengali">নতুন অ্যাসাইনমেন্ট</span>
        </button>
      </div>

      {showForm && (
        <div className="card mb-6 border-brand-red/20">
          <h3 className="bengali font-bold text-brand-dark mb-4">
            {editingId ? 'অ্যাসাইনমেন্ট সম্পাদনা করুন' : 'নতুন অ্যাসাইনমেন্ট তৈরি করুন'}
          </h3>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="label bengali">শিরোনাম *</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                className="input-field bengali"
                required
              />
            </div>
            <div>
              <label className="label bengali">নির্দেশনা</label>
              <textarea
                value={form.instructions}
                onChange={(e) => setForm((f) => ({ ...f, instructions: e.target.value }))}
                rows={4}
                className="input-field bengali resize-none"
                placeholder="বিস্তারিত নির্দেশনা..."
              />
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div>
                <label className="label bengali">বিষয়</label>
                <select
                  value={form.subject_id}
                  onChange={(e) => setForm((f) => ({ ...f, subject_id: e.target.value }))}
                  className="input-field bengali"
                >
                  <option value="">নির্বাচন করুন</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name_bn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label bengali">শ্রেণী</label>
                <select
                  value={form.class_name}
                  onChange={(e) => setForm((f) => ({ ...f, class_name: e.target.value }))}
                  className="input-field bengali"
                >
                  <option value="">সকল শ্রেণী</option>
                  <option value="9">নবম (9)</option>
                  <option value="10">দশম (10)</option>
                  <option value="11">একাদশ (11)</option>
                  <option value="12">দ্বাদশ (12)</option>
                </select>
              </div>
              <div>
                <label className="label bengali">ব্যাচ (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={form.batch}
                  onChange={(e) => setForm((f) => ({ ...f, batch: e.target.value }))}
                  className="input-field bengali"
                  placeholder="যেমন: Morning"
                />
              </div>
              <div>
                <label className="label bengali">পূর্ণমান</label>
                <input
                  type="number"
                  min="1"
                  value={form.max_marks}
                  onChange={(e) => setForm((f) => ({ ...f, max_marks: e.target.value }))}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label bengali">ডেডলাইন</label>
                <input
                  type="datetime-local"
                  value={form.deadline}
                  onChange={(e) => setForm((f) => ({ ...f, deadline: e.target.value }))}
                  className="input-field"
                />
              </div>
            </div>
            <div>
              <label className="label bengali">
                অ্যাসাইনমেন্ট PDF / ফাইল {editingId ? '(পরিবর্তন করতে চাইলে নতুন দিন)' : '(ঐচ্ছিক)'}
              </label>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.doc,.docx,.jpg,.png"
                className="block w-full text-sm text-brand-dark file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-brand-dark file:text-white hover:file:bg-brand-dark/90"
              />
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_published}
                onChange={(e) => setForm((f) => ({ ...f, is_published: e.target.checked }))}
                className="rounded"
              />
              <span className="bengali text-sm">প্রকাশ করুন</span>
            </label>
            <div className="flex gap-3">
              <button type="submit" disabled={submitting} className="btn-primary">
                <span className="bengali">
                  {submitting ? 'সংরক্ষণ হচ্ছে...' : editingId ? 'আপডেট করুন' : 'অ্যাসাইনমেন্ট তৈরি করুন'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false)
                  setEditingId(null)
                }}
                className="btn-outline bengali"
              >
                বাতিল
              </button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <div className="text-center py-16 bengali text-brand-dark/40">লোড হচ্ছে...</div>
      ) : (
        <div className="space-y-3">
          {assignments.map((a) => (
            <div key={a.id} className="card hover:shadow-sm transition-all">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    {a.subject?.name_bn && <span className="badge-dark bengali text-xs">{a.subject.name_bn}</span>}
                    {a.class_name && <span className="badge-cream bengali text-xs">শ্রেণী {a.class_name}</span>}
                    {a.batch && <span className="badge-cream bengali text-xs">ব্যাচ: {a.batch}</span>}
                    {!a.is_published && <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full font-semibold">খসড়া</span>}
                  </div>
                  <h3 className="bengali font-bold text-brand-dark">{a.title}</h3>
                  {a.deadline && (
                    <p className={`text-xs mt-1 ${new Date(a.deadline) < new Date() ? 'text-red-500' : 'text-green-600'}`}>
                      ডেডলাইন: {new Date(a.deadline).toLocaleString('bn-BD')}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    onClick={() => fetchSubmissions(a)}
                    className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors"
                    title="সাবমিশন দেখুন"
                  >
                    <Eye size={15} />
                  </button>
                  <button
                    onClick={() => startEdit(a)}
                    className="p-1.5 rounded-lg bg-cream-100 text-brand-dark hover:bg-cream-200 transition-colors"
                    title="সম্পাদনা"
                  >
                    <Edit3 size={15} />
                  </button>
                  <button
                    onClick={() => togglePublish(a.id, a.is_published)}
                    className={`px-2 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      a.is_published ? 'bg-green-50 text-green-700' : 'bg-cream-100 text-brand-dark/50'
                    }`}
                    title={a.is_published ? 'অপ্রকাশ করুন' : 'প্রকাশ করুন'}
                  >
                    {a.is_published ? '✓' : '○'}
                  </button>
                  <button
                    onClick={() => setConfirmDelete(a)}
                    className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100"
                    title="মুছুন"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </div>
          ))}
          {assignments.length === 0 && (
            <div className="text-center py-16 card">
              <FileText size={40} className="mx-auto text-brand-dark/20 mb-3" />
              <p className="bengali text-brand-dark/50">কোনো অ্যাসাইনমেন্ট নেই</p>
            </div>
          )}
        </div>
      )}
    </AdminLayout>
  )
}
