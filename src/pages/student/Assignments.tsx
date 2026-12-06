import { useEffect, useState, useRef, useMemo } from 'react'
import { FileText, Upload, Download, Clock, CheckCircle, AlertCircle, XCircle, Award } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import StudentLayout from './StudentLayout'
import toast from 'react-hot-toast'
import { formatDistanceToNow } from 'date-fns'
import { downloadPrivateFile, formatBytes, sanitizeStorageFileName } from '../../lib/storage'
import type { Assignment, AssignmentSubmission } from '../../types/database'

type SubmissionStatus = 'not_submitted' | 'submitted' | 'reviewed' | 'late' | 'deadline_passed'

function getStatus(assignment: Assignment, submission?: AssignmentSubmission): SubmissionStatus {
  const now = new Date()
  const deadline = assignment.deadline ? new Date(assignment.deadline) : null
  if (submission) {
    if (submission.is_reviewed) return 'reviewed'
    if (submission.is_late) return 'late'
    return 'submitted'
  }
  if (deadline && deadline < now) return 'deadline_passed'
  return 'not_submitted'
}

const statusConfig: Record<SubmissionStatus, { label: string; color: string; icon: typeof Clock }> = {
  not_submitted: { label: 'জমা দেওয়া হয়নি', color: 'text-orange-700 bg-orange-50', icon: Clock },
  submitted: { label: 'জমা দেওয়া হয়েছে', color: 'text-green-700 bg-green-50', icon: CheckCircle },
  reviewed: { label: 'মূল্যায়িত', color: 'text-blue-700 bg-blue-50', icon: Award },
  late: { label: 'দেরিতে জমা', color: 'text-yellow-700 bg-yellow-50', icon: AlertCircle },
  deadline_passed: { label: 'ডেডলাইন পেরিয়েছে', color: 'text-red-700 bg-red-50', icon: XCircle },
}

const MAX_FILE_BYTES = 25 * 1024 * 1024 // 25 MB

export default function StudentAssignments() {
  const { user, profile } = useAuth()
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [submissions, setSubmissions] = useState<Record<string, AssignmentSubmission>>({})
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState<string | null>(null)
  const [showAllClasses, setShowAllClasses] = useState(false)
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({})

  const fetchData = async () => {
    if (!user) return
    try {
      const [a, s] = await Promise.all([
        supabase
          .from('assignments')
          .select('*, subject:subjects(name_bn, name_en)')
          .eq('is_published', true)
          .order('created_at', { ascending: false }),
        // Strictly scoped to this student's own submissions (also enforced by RLS)
        supabase.from('assignment_submissions').select('*').eq('student_id', user.id),
      ])
      setAssignments((a.data as Assignment[]) || [])
      const subMap: Record<string, AssignmentSubmission> = {}
      ;((s.data as AssignmentSubmission[]) || []).forEach((sub) => {
        subMap[sub.assignment_id] = sub
      })
      setSubmissions(subMap)
    } catch (err) {
      console.error('Error fetching assignments:', err)
      toast.error('অ্যাসাইনমেন্ট লোড করতে সমস্যা হয়েছে।')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [user])

  const visibleAssignments = useMemo(() => {
    if (showAllClasses || !profile?.class_name) return assignments
    return assignments.filter((a) => !a.class_name || a.class_name === profile.class_name)
  }, [assignments, showAllClasses, profile?.class_name])

  const handleSubmit = async (assignment: Assignment, file: File) => {
    if (!user) return
    if (file.size > MAX_FILE_BYTES) {
      toast.error('ফাইলের আকার সর্বোচ্চ ২৫ মেগাবাইট হতে পারবে।')
      return
    }
    const deadlinePassed = assignment.deadline ? new Date(assignment.deadline) < new Date() : false
    if (deadlinePassed) {
      toast.error('ডেডলাইন শেষ হয়ে গেছে, এখন জমা দেওয়া যাবে না।')
      return
    }

    setUploading(assignment.id)
    try {
      const safeName = sanitizeStorageFileName(file.name)
      const path = `submissions/${user.id}/${assignment.id}/${Date.now()}-${safeName}`

      const { error: uploadErr } = await supabase.storage
        .from('assignment-submissions')
        .upload(path, file, { upsert: false })

      if (uploadErr) throw uploadErr

      const existing = submissions[assignment.id]
      if (existing) {
        const { error: updErr } = await supabase
          .from('assignment_submissions')
          .update({
            file_path: path,
            file_name: file.name,
            file_size: file.size,
            submitted_at: new Date().toISOString(),
            is_late: deadlinePassed,
          })
          .eq('id', existing.id)
          .eq('student_id', user.id)
        if (updErr) throw updErr
      } else {
        const { error: insErr } = await supabase.from('assignment_submissions').insert([
          {
            assignment_id: assignment.id,
            student_id: user.id,
            file_path: path,
            file_name: file.name,
            file_size: file.size,
            is_late: deadlinePassed,
          },
        ])
        if (insErr) throw insErr
      }

      toast.success('অ্যাসাইনমেন্ট সফলভাবে জমা দেওয়া হয়েছে!')
      await fetchData()
    } catch (err) {
      toast.error('অ্যাসাইনমেন্ট জমা দিতে সমস্যা হয়েছে।')
      console.error(err)
    } finally {
      setUploading(null)
    }
  }

  const downloadAssignment = async (assignment: Assignment) => {
    if (!assignment.file_path || !assignment.file_name) return
    try {
      await downloadPrivateFile('assignments', assignment.file_path, assignment.file_name)
    } catch (err) {
      console.error('Download assignment failed:', err)
      toast.error('ফাইল ডাউনলোড করতে সমস্যা হয়েছে।')
    }
  }

  const downloadOwnSubmission = async (sub: AssignmentSubmission) => {
    try {
      await downloadPrivateFile('assignment-submissions', sub.file_path, sub.file_name)
    } catch (err) {
      console.error('Download own submission failed:', err)
      toast.error('আপনার জমাকৃত ফাইল ডাউনলোড করতে সমস্যা হয়েছে।')
    }
  }

  return (
    <StudentLayout title="অ্যাসাইনমেন্ট" titleEn="Assignments">
      {profile?.account_status === 'pending' && (
        <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
          <AlertCircle size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
          <p className="bengali text-sm text-amber-800">
            আপনার অ্যাকাউন্ট অনুমোদনের অপেক্ষায় আছে। অনুমোদিত হলে প্রকাশিত অ্যাসাইনমেন্ট দেখতে ও জমা দিতে পারবেন।
          </p>
        </div>
      )}

      {profile?.class_name && (
        <div className="flex items-center justify-between gap-3 mb-5 flex-wrap">
          <p className="bengali text-sm text-brand-dark/70">
            {showAllClasses ? 'সকল শ্রেণীর অ্যাসাইনমেন্ট' : `শ্রেণী ${profile.class_name}-এর অ্যাসাইনমেন্ট`}
          </p>
          <button
            onClick={() => setShowAllClasses((s) => !s)}
            className="text-xs font-semibold text-brand-red hover:underline bengali"
          >
            {showAllClasses ? `শুধু শ্রেণী ${profile.class_name} দেখুন` : 'সকল শ্রেণী দেখুন'}
          </button>
        </div>
      )}

      {loading ? (
        <div className="text-center py-16 bengali text-brand-dark/40">লোড হচ্ছে...</div>
      ) : visibleAssignments.length === 0 ? (
        <div className="text-center py-16 card">
          <FileText size={40} className="mx-auto text-brand-dark/20 mb-3" />
          <p className="bengali text-brand-dark/50">কোনো অ্যাসাইনমেন্ট নেই</p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleAssignments.map((a) => {
            const sub = submissions[a.id]
            const status = getStatus(a, sub)
            const statusInfo = statusConfig[status]
            const StatusIcon = statusInfo.icon
            const deadlinePassed = a.deadline ? new Date(a.deadline) < new Date() : false
            const isLoading = uploading === a.id
            const canSubmit = !deadlinePassed

            return (
              <div key={a.id} className="card hover:shadow-md transition-all duration-200">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-2">
                      {a.subject?.name_bn && (
                        <span className="badge-dark bengali text-xs">{a.subject.name_bn}</span>
                      )}
                      {a.class_name && (
                        <span className="badge-cream bengali text-xs">শ্রেণী {a.class_name}</span>
                      )}
                      {a.batch && (
                        <span className="badge-cream bengali text-xs">ব্যাচ: {a.batch}</span>
                      )}
                      <span
                        className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bengali ${statusInfo.color}`}
                      >
                        <StatusIcon size={12} />
                        {statusInfo.label}
                      </span>
                    </div>

                    <h3 className="bengali font-bold text-brand-dark text-lg">{a.title}</h3>
                    {a.instructions && (
                      <p className="bengali text-brand-dark/70 text-sm mt-2 leading-relaxed whitespace-pre-wrap">
                        {a.instructions}
                      </p>
                    )}

                    <div className="flex items-center gap-4 mt-3 flex-wrap">
                      {a.deadline && (
                        <div
                          className={`flex items-center gap-1.5 text-sm font-medium ${
                            deadlinePassed ? 'text-red-500' : 'text-green-600'
                          }`}
                        >
                          <Clock size={14} />
                          <span className="bengali">
                            ডেডলাইন: {new Date(a.deadline).toLocaleString('bn-BD')}
                          </span>
                        </div>
                      )}
                      {a.max_marks && (
                        <span className="text-xs text-brand-dark/50 bengali">পূর্ণমান: {a.max_marks}</span>
                      )}
                    </div>

                    {sub && (
                      <div className="mt-4 p-4 bg-green-50 rounded-xl border border-green-200">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <p className="bengali text-green-800 text-sm font-semibold">
                            ✓ আপনার জমাকৃত অ্যাসাইনমেন্ট
                          </p>
                          <button
                            onClick={() => downloadOwnSubmission(sub)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-green-800 hover:underline bengali"
                          >
                            <Download size={12} /> ফাইল ডাউনলোড
                          </button>
                        </div>
                        <p className="text-xs text-green-700 mt-1">
                          {sub.file_name}
                          {sub.file_size ? ` (${formatBytes(sub.file_size)})` : ''} ·{' '}
                          {formatDistanceToNow(new Date(sub.submitted_at), { addSuffix: true })}
                        </p>

                        {sub.is_reviewed && sub.feedback_released !== false && (
                          <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg space-y-1">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <p className="text-xs text-blue-800 font-semibold bengali">শিক্ষকের মূল্যায়ন</p>
                              {sub.marks !== null && sub.marks !== undefined && (
                                <span className="text-xs font-bold text-blue-900 bg-blue-100 px-2.5 py-0.5 rounded-full">
                                  নম্বর: {sub.marks} / {sub.max_marks ?? a.max_marks ?? 100}
                                </span>
                              )}
                            </div>
                            {sub.admin_remarks && (
                              <p className="bengali text-xs text-blue-700 leading-relaxed">{sub.admin_remarks}</p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-2 flex-shrink-0">
                    {a.file_path && (
                      <button
                        onClick={() => downloadAssignment(a)}
                        className="flex items-center gap-2 px-4 py-2 border border-brand-dark text-brand-dark rounded-lg text-sm hover:bg-cream-100 transition-colors bengali"
                      >
                        <Download size={15} />
                        প্রশ্ন ডাউনলোড
                      </button>
                    )}

                    {canSubmit && (
                      <>
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                          className="hidden"
                          ref={(el) => {
                            fileRefs.current[a.id] = el
                          }}
                          onChange={(e) => {
                            const file = e.target.files?.[0]
                            if (file) handleSubmit(a, file)
                            e.target.value = ''
                          }}
                        />
                        <button
                          onClick={() => fileRefs.current[a.id]?.click()}
                          disabled={isLoading}
                          className="flex items-center gap-2 px-4 py-2 bg-brand-red text-white rounded-lg text-sm font-semibold hover:bg-brand-red/90 transition-colors disabled:opacity-60 bengali"
                        >
                          <Upload size={15} />
                          {isLoading ? 'আপলোড হচ্ছে...' : sub ? 'পুনরায় জমা দিন' : 'ফাইল জমা দিন'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </StudentLayout>
  )
}
