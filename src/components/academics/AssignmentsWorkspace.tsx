import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileText,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../../contexts/AuthContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { supabase } from '../../lib/supabase'
import {
  buildTenantStoragePath,
  downloadPrivateFile,
  formatBytes,
  STORAGE_BUCKETS,
} from '../../lib/storage'
import { ASSIGNMENT_ACCEPT, sanitizeDownloadFileName, validateUploadFile, validateUploadFileContent } from '../../lib/fileSecurity'
import ConfirmModal from '../ConfirmModal'
import { StaleRequestGuard } from '../../lib/requestGuard'
import { addBusyKey, createCentreOperationTracker, removeBusyKey } from '../../lib/downloadState'
import SubmissionReviewModal from '../SubmissionReviewModal'
import type {
  Assignment,
  AssignmentSubmission,
  CentreClass,
  Subject,
  TeacherAssignment,
} from '../../types/database'

interface AssignmentsWorkspaceProps {
  mode: 'admin' | 'teacher' | 'student'
}

export default function AssignmentsWorkspace({ mode }: AssignmentsWorkspaceProps) {
  const { user, activeCentre, activeMembership } = useAuth()
  const { lang, t } = useLanguage()
  const requestGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!requestGuardRef.current) requestGuardRef.current = new StaleRequestGuard()

  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([])
  const [classes, setClasses] = useState<CentreClass[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [teacherAssignments, setTeacherAssignments] = useState<TeacherAssignment[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Assignment | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Assignment | null>(null)

  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null)
  const [reviewTarget, setReviewTarget] = useState<AssignmentSubmission | null>(null)
  const [savingReview, setSavingReview] = useState(false)
  const [uploadingAsgId, setUploadingAsgId] = useState<string | null>(null)
  const [downloadBusyKeys, setDownloadBusyKeys] = useState<Set<string>>(() => new Set())
  const downloadCentreTrackerRef = useRef<ReturnType<typeof createCentreOperationTracker> | null>(null)
  if (!downloadCentreTrackerRef.current) downloadCentreTrackerRef.current = createCentreOperationTracker()

  useEffect(() => {
    const tracker = downloadCentreTrackerRef.current!
    setDownloadBusyKeys(new Set())
    return () => {
      tracker.invalidateAll()
    }
  }, [activeCentre?.id])

  const handleDownloadFile = async (
    key: string,
    bucket: string,
    filePath: string,
    fileName: string
  ) => {
    const req = downloadCentreTrackerRef.current!.begin()
    setDownloadBusyKeys((prev) => addBusyKey(prev, key))
    try {
      await downloadPrivateFile(bucket, filePath, fileName, {
        shouldProceed: req.isCurrentCentre,
      })
    } catch (err) {
      if (req.isCurrentCentre()) {
        toast.error(err instanceof Error ? err.message : t('Download failed', 'ডাউনলোড ব্যর্থ হয়েছে'))
      }
    } finally {
      if (req.isCurrentCentre()) {
        setDownloadBusyKeys((prev) => removeBusyKey(prev, key))
      }
    }
  }

  const asgFileRef = useRef<HTMLInputElement>(null)
  const studentFileRefs = useRef<Record<string, HTMLInputElement | null>>({})

  const [form, setForm] = useState({
    title: '',
    instructions: '',
    class_id: '',
    subject_id: '',
    deadline: '',
    max_marks: '100',
    is_published: true,
  })

  const fetchData = useCallback(async () => {
    if (!activeCentre || !user) return
    const req = requestGuardRef.current!.begin()
    setLoading(true)
    setErrorMsg(null)
    try {
      const [asgRes, subRes, clsRes, subjectRes, taRes] = await Promise.all([
        supabase
          .from('assignments')
          .select('*, subject:subjects(id, name_bn, name_en)')
          .eq('centre_id', activeCentre.id)
          .order('created_at', { ascending: false }),
        mode === 'student'
          ? supabase
              .from('assignment_submissions')
              .select('*')
              .eq('centre_id', activeCentre.id)
              .eq('student_id', user.id)
          : supabase
              .from('assignment_submissions')
              .select('*, student:profiles!assignment_submissions_student_id_fkey(full_name, email)')
              .eq('centre_id', activeCentre.id)
              .order('submitted_at', { ascending: false }),
        supabase
          .from('classes')
          .select('*')
          .eq('centre_id', activeCentre.id)
          .eq('is_active', true)
          .order('display_order'),
        supabase
          .from('subjects')
          .select('*')
          .eq('centre_id', activeCentre.id)
          .eq('is_active', true)
          .order('display_order'),
        mode === 'teacher' && activeMembership
          ? supabase
              .from('teacher_assignments')
              .select('*')
              .eq('centre_id', activeCentre.id)
              .eq('teacher_membership_id', activeMembership.id)
              .eq('is_active', true)
          : Promise.resolve({ data: [], error: null }),
      ])

      if (!req.isCurrent()) return
      const firstErr = [asgRes, subRes, clsRes, subjectRes, taRes].find((r) => r.error)?.error
      if (firstErr) throw firstErr

      setAssignments((asgRes.data as Assignment[]) || [])
      setSubmissions((subRes.data as AssignmentSubmission[]) || [])
      setClasses((clsRes.data as CentreClass[]) || [])
      setSubjects((subjectRes.data as Subject[]) || [])
      setTeacherAssignments((taRes.data as TeacherAssignment[]) || [])
    } catch (err) {
      if (!req.isCurrent()) return
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load assignments')
    } finally {
      if (req.isCurrent()) {
        setLoading(false)
      }
    }
  }, [activeCentre, activeMembership, mode, user])

  useEffect(() => {
    const guard = requestGuardRef.current!
    fetchData()
    return () => {
      guard.invalidate()
    }
  }, [fetchData])

  const manageableClasses = useMemo(() => {
    if (mode !== 'teacher') return classes
    const ids = new Set(teacherAssignments.map((a) => a.class_id))
    return classes.filter((c) => ids.has(c.id))
  }, [classes, mode, teacherAssignments])

  const studentSubMap = useMemo(() => {
    const map: Record<string, AssignmentSubmission> = {}
    submissions.forEach((s) => {
      map[s.assignment_id] = s
    })
    return map
  }, [submissions])

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeCentre || !user) return
    if (!form.title.trim()) {
      toast.error('Title is required')
      return
    }
    if (mode === 'teacher' && !form.class_id) {
      toast.error('Please select an assigned class')
      return
    }

    const file = asgFileRef.current?.files?.[0]
    let canonicalContentType: string | undefined
    if (file) {
      const fileCheck = validateUploadFile(file, 'assignments', {
        allowEmptyMimeForContentCheck: true,
      })
      if (!fileCheck.valid) {
        toast.error(fileCheck.reason)
        return
      }
      const contentCheck = await validateUploadFileContent(file, 'assignments')
      if (!contentCheck.valid) {
        toast.error(contentCheck.reason)
        return
      }
      canonicalContentType = contentCheck.canonicalMime
    }

    setSaving(true)
    try {
      let filePatch: { file_path?: string; file_name?: string } = {}
      if (file) {
        const path = buildTenantStoragePath({
          centreId: activeCentre.id,
          folder: 'assignments',
          fileName: file.name,
        })
        const { error: upErr } = await supabase.storage
          .from(STORAGE_BUCKETS.assignments)
          .upload(path, file, { contentType: canonicalContentType })
        if (upErr) throw upErr
        filePatch = { file_path: path, file_name: file.name }
      }

      const payload = {
        centre_id: activeCentre.id,
        title: form.title.trim(),
        instructions: form.instructions.trim() || null,
        class_id: form.class_id || null,
        subject_id: form.subject_id || null,
        deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
        max_marks: Number(form.max_marks) || 100,
        is_published: form.is_published,
        ...filePatch,
      }

      if (editing) {
        const { error } = await supabase
          .from('assignments')
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq('id', editing.id)
          .eq('centre_id', activeCentre.id)
        if (error) throw error
        toast.success('Assignment updated!')
      } else {
        const { error } = await supabase
          .from('assignments')
          .insert([{ ...payload, created_by: user.id }])
        if (error) throw error
        toast.success('Assignment created!')
      }

      setShowForm(false)
      setEditing(null)
      if (asgFileRef.current) asgFileRef.current.value = ''
      await fetchData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save assignment')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteAssignment = async () => {
    if (!deleteTarget || !activeCentre) return
    try {
      const { error } = await supabase
        .from('assignments')
        .delete()
        .eq('id', deleteTarget.id)
        .eq('centre_id', activeCentre.id)
      if (error) throw error
      toast.success('Assignment deleted')
      await fetchData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setDeleteTarget(null)
    }
  }

  const handleStudentSubmit = async (assignment: Assignment, file: File) => {
    if (!activeCentre || !activeMembership || !user) return
    const fileCheck = validateUploadFile(file, 'assignmentSubmissions', {
      allowEmptyMimeForContentCheck: true,
    })
    if (!fileCheck.valid) {
      toast.error(fileCheck.reason)
      if (studentFileRefs.current[assignment.id]) {
        studentFileRefs.current[assignment.id]!.value = ''
      }
      return
    }
    const contentCheck = await validateUploadFileContent(file, 'assignmentSubmissions')
    if (!contentCheck.valid) {
      toast.error(contentCheck.reason)
      if (studentFileRefs.current[assignment.id]) {
        studentFileRefs.current[assignment.id]!.value = ''
      }
      return
    }
    setUploadingAsgId(assignment.id)
    try {
      const path = buildTenantStoragePath({
        centreId: activeCentre.id,
        folder: 'submissions',
        fileName: file.name,
        userId: user.id,
        entityId: assignment.id,
      })
      const { error: upErr } = await supabase.storage
        .from(STORAGE_BUCKETS.assignmentSubmissions)
        .upload(path, file, { contentType: contentCheck.canonicalMime })
      if (upErr) throw upErr

      const isLate = assignment.deadline ? new Date(assignment.deadline) < new Date() : false
      const existing = studentSubMap[assignment.id]

      if (existing) {
        const { error } = await supabase
          .from('assignment_submissions')
          .update({
            file_path: path,
            file_name: file.name,
            file_size: file.size,
            submitted_at: new Date().toISOString(),
            is_late: isLate,
          })
          .eq('id', existing.id)
          .eq('student_id', user.id)
        if (error) throw error
      } else {
        const { error } = await supabase.from('assignment_submissions').insert([
          {
            centre_id: activeCentre.id,
            assignment_id: assignment.id,
            student_id: user.id,
            student_membership_id: activeMembership.id,
            file_path: path,
            file_name: file.name,
            file_size: file.size,
            is_late: isLate,
          },
        ])
        if (error) throw error
      }
      toast.success(t('Assignment submitted!', 'অ্যাসাইনমেন্ট জমা হয়েছে!'))
      await fetchData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Submission failed')
    } finally {
      setUploadingAsgId(null)
    }
  }

  const handleSaveReview = async (payload: {
    submissionId: string
    marks: number | null
    maxMarks: number | null
    adminRemarks: string
    feedbackReleased: boolean
  }) => {
    if (!activeCentre || !user) return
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
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', payload.submissionId)
        .eq('centre_id', activeCentre.id)
      if (error) throw error
      toast.success(t('Review saved!', 'মূল্যায়ন সংরক্ষিত হয়েছে!'))
      setReviewTarget(null)
      await fetchData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save review')
    } finally {
      setSavingReview(false)
    }
  }

  const canManage = mode === 'admin' || mode === 'teacher'
  const selectedSubmissions = useMemo(
    () =>
      selectedAssignment
        ? submissions.filter((s) => s.assignment_id === selectedAssignment.id)
        : [],
    [selectedAssignment, submissions]
  )

  return (
    <div className="space-y-5">
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={t('Delete Assignment', 'অ্যাসাইনমেন্ট মুছুন')}
        description={`Delete "${deleteTarget?.title || ''}" and its submissions?`}
        confirmLabel={t('Delete', 'মুছুন')}
        cancelLabel={t('Cancel', 'বাতিল')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteAssignment}
      />

      <SubmissionReviewModal
        submission={reviewTarget}
        defaultMaxMarks={selectedAssignment?.max_marks ?? 100}
        saving={savingReview}
        onClose={() => setReviewTarget(null)}
        onSave={handleSaveReview}
      />

      {errorMsg && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {canManage && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-brand-dark/70 dark:text-zinc-400">
            {t(`${assignments.length} assignments · ${submissions.length} submissions`, `${assignments.length}টি অ্যাসাইনমেন্ট`)}
          </p>
          <button
            type="button"
            onClick={() => {
              setEditing(null)
              setForm({
                title: '',
                instructions: '',
                class_id: manageableClasses[0]?.id || '',
                subject_id: '',
                deadline: '',
                max_marks: '100',
                is_published: true,
              })
              setShowForm((v) => !v)
            }}
            className="btn-primary py-2 px-4 text-sm"
          >
            <Plus size={16} /> {showForm ? t('Close Form', 'বন্ধ করুন') : t('New Assignment', 'নতুন অ্যাসাইনমেন্ট')}
          </button>
        </div>
      )}

      {showForm && canManage && (
        <form onSubmit={handleSaveAssignment} className="card space-y-4 border-brand-red/30">
          <h3 className="font-bold text-base">
            {editing ? 'Edit Assignment' : 'Create Assignment'}
          </h3>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Title *</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label">Class {mode === 'teacher' ? '*' : ''}</label>
              <select
                value={form.class_id}
                onChange={(e) => setForm((f) => ({ ...f, class_id: e.target.value }))}
                className="input-field"
                required={mode === 'teacher'}
              >
                {mode === 'admin' && <option value="">All Classes</option>}
                {manageableClasses.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Subject</label>
              <select
                value={form.subject_id}
                onChange={(e) => setForm((f) => ({ ...f, subject_id: e.target.value }))}
                className="input-field"
              >
                <option value="">General</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{lang === 'bn' ? s.name_bn : s.name_en}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Deadline</label>
              <input
                type="datetime-local"
                value={form.deadline}
                onChange={(e) => setForm((f) => ({ ...f, deadline: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label">Max Marks</label>
              <input
                type="number"
                min={1}
                value={form.max_marks}
                onChange={(e) => setForm((f) => ({ ...f, max_marks: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label">Attachment (Optional)</label>
              <input ref={asgFileRef} type="file" accept={ASSIGNMENT_ACCEPT} className="input-field py-2 text-xs" />
            </div>
          </div>
          <div>
            <label className="label">Instructions</label>
            <textarea
              rows={3}
              value={form.instructions}
              onChange={(e) => setForm((f) => ({ ...f, instructions: e.target.value }))}
              className="input-field resize-none"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.is_published}
              onChange={(e) => setForm((f) => ({ ...f, is_published: e.target.checked }))}
            />
            <span>Publish immediately</span>
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="btn-outline py-2 px-4 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary py-2 px-4 text-sm">
              {saving ? 'Saving...' : 'Save Assignment'}
            </button>
          </div>
        </form>
      )}

      {/* Submissions Drawer Modal for Staff */}
      {selectedAssignment && canManage && (
        <div className="card border-2 border-brand-red/30 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-base">Submissions: {selectedAssignment.title}</h3>
              <p className="text-xs text-brand-dark/60 dark:text-zinc-400">
                {selectedSubmissions.length} submission(s)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedAssignment(null)}
              className="btn-outline py-1.5 px-3 text-xs"
            >
              Close
            </button>
          </div>
          {selectedSubmissions.length === 0 ? (
            <p className="text-sm text-brand-dark/50 dark:text-zinc-400 py-4">No student submissions yet.</p>
          ) : (
            <div className="space-y-2.5">
              {selectedSubmissions.map((sub) => (
                <div
                  key={sub.id}
                  className="p-3 rounded-xl bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-sm">
                      {sub.student?.full_name || sub.student?.email || 'Student'}
                    </p>
                    <p className="text-xs text-brand-dark/55 dark:text-zinc-400">
                      {sanitizeDownloadFileName(sub.file_name, 'submission')} {sub.file_size ? `· ${formatBytes(sub.file_size)}` : ''}
                      {sub.is_reviewed && sub.marks !== null && sub.marks !== undefined
                        ? ` · Score: ${sub.marks}/${sub.max_marks ?? selectedAssignment.max_marks ?? 100}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={downloadBusyKeys.has(`sub:${sub.id}`)}
                      onClick={() =>
                        handleDownloadFile(
                          `sub:${sub.id}`,
                          STORAGE_BUCKETS.assignmentSubmissions,
                          sub.file_path,
                          sub.file_name
                        )
                      }
                      className="btn-outline py-1.5 px-3 text-xs disabled:opacity-50"
                    >
                      <Download size={13} />{' '}
                      {downloadBusyKeys.has(`sub:${sub.id}`) ? t('Downloading...', 'ডাউনলোড হচ্ছে...') : t('Download', 'ডাউনলোড')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewTarget(sub)}
                      className="btn-primary py-1.5 px-3 text-xs"
                    >
                      {sub.is_reviewed ? 'Edit Review' : 'Grade / Review'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="card text-center py-12 text-sm text-brand-dark/50 dark:text-zinc-400">
          Loading assignments...
        </div>
      ) : assignments.length === 0 ? (
        <div className="card text-center py-14">
          <FileText size={36} className="mx-auto text-brand-dark/25 dark:text-zinc-600 mb-3" />
          <p className="font-semibold">{t('No assignments available', 'কোনো অ্যাসাইনমেন্ট নেই')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {assignments.map((a) => {
            const sub = studentSubMap[a.id]
            const countForAsg = submissions.filter((s) => s.assignment_id === a.id).length
            const cls = classes.find((c) => c.id === a.class_id)
            return (
              <div key={a.id} className="card space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      {cls && <span className="badge-cream text-xs">{cls.name}</span>}
                      {a.subject && (
                        <span className="badge-dark text-xs">
                          {lang === 'bn' ? a.subject.name_bn : a.subject.name_en}
                        </span>
                      )}
                      {a.deadline && (
                        <span className="text-xs text-brand-dark/60 dark:text-zinc-400 inline-flex items-center gap-1">
                          <Clock size={12} /> Due {new Date(a.deadline).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-lg">{a.title}</h3>
                    {a.instructions && (
                      <p className="text-sm text-brand-dark/70 dark:text-zinc-400 mt-1 whitespace-pre-wrap">
                        {a.instructions}
                      </p>
                    )}
                  </div>

                  {a.file_path && a.file_name && (
                    <button
                      type="button"
                      disabled={downloadBusyKeys.has(`asg:${a.id}`)}
                      onClick={() =>
                        handleDownloadFile(
                          `asg:${a.id}`,
                          STORAGE_BUCKETS.assignments,
                          a.file_path!,
                          a.file_name!
                        )
                      }
                      className="btn-outline py-1.5 px-3 text-xs disabled:opacity-50"
                    >
                      <Download size={13} />{' '}
                      {downloadBusyKeys.has(`asg:${a.id}`)
                        ? t('Downloading...', 'ডাউনলোড হচ্ছে...')
                        : sanitizeDownloadFileName(a.file_name, 'attachment')}
                    </button>
                  )}
                </div>

                {canManage ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-cream-200 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => setSelectedAssignment(a)}
                      className="btn-primary py-1.5 px-3 text-xs"
                    >
                      View Submissions ({countForAsg})
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(a)
                          setForm({
                            title: a.title,
                            instructions: a.instructions || '',
                            class_id: a.class_id || '',
                            subject_id: a.subject_id || '',
                            deadline: a.deadline ? a.deadline.slice(0, 16) : '',
                            max_marks: String(a.max_marks ?? 100),
                            is_published: a.is_published,
                          })
                          setShowForm(true)
                        }}
                        className="p-2 rounded-lg hover:bg-cream-100 dark:hover:bg-zinc-800 text-blue-600"
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(a)}
                        className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-cream-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                    {sub ? (
                      <div className="space-y-1">
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-green-700 dark:text-green-400">
                          <CheckCircle2 size={14} /> Submitted: {sanitizeDownloadFileName(sub.file_name, 'submission')}
                        </div>
                        {sub.is_reviewed && sub.feedback_released !== false && (
                          <div className="text-xs text-blue-700 dark:text-blue-400 flex items-center gap-1.5">
                            <Award size={14} />
                            <span>
                              Marks: {sub.marks ?? '—'}/{sub.max_marks ?? a.max_marks ?? 100}
                              {sub.admin_remarks ? ` — "${sub.admin_remarks}"` : ''}
                            </span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-amber-700 dark:text-amber-400 font-semibold">
                        Not submitted yet
                      </span>
                    )}

                    {(!sub || !sub.is_reviewed) && (
                      <div>
                        <input
                          ref={(el) => {
                            studentFileRefs.current[a.id] = el
                          }}
                          type="file"
                          accept={ASSIGNMENT_ACCEPT}
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            if (f) handleStudentSubmit(a, f)
                          }}
                        />
                        <button
                          type="button"
                          disabled={uploadingAsgId === a.id}
                          onClick={() => studentFileRefs.current[a.id]?.click()}
                          className="btn-primary py-1.5 px-3 text-xs"
                        >
                          <Upload size={13} />
                          {uploadingAsgId === a.id
                            ? 'Uploading...'
                            : sub
                            ? 'Replace File'
                            : 'Submit File'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
