import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  BookOpen,
  Download,
  Edit3,
  Eye,
  Loader2,
  Lock,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../../contexts/AuthContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { supabase } from '../../lib/supabase'
import {
  buildTenantStoragePath,
  downloadPrivateFile,
  fetchValidatedPreview,
  formatBytes,
  getPreviewKind,
  STORAGE_BUCKETS,
} from '../../lib/storage'
import { StaleRequestGuard } from '../../lib/requestGuard'
import { addBusyKey, createCentreOperationTracker, removeBusyKey } from '../../lib/downloadState'
import {
  sanitizeDownloadFileName,
  STUDY_MATERIAL_ACCEPT,
  validateUploadFile,
  validateUploadFileContent,
} from '../../lib/fileSecurity'
import { canTeacherEditOrDeleteMaterial } from '../../lib/permissions'
import ConfirmModal from '../ConfirmModal'
import type {
  CentreClass,
  StudyMaterial,
  Subject,
  TeacherAssignment,
} from '../../types/database'

const PdfCanvasPreview = lazy(() => import('./PdfCanvasPreview'))

type PreviewItem =
  | { material: StudyMaterial; kind: 'pdf'; bytes: Uint8Array }
  | { material: StudyMaterial; kind: 'image'; url: string; revoke: () => void }

const materialTypes = [
  { value: 'class_notes', en: 'Class Notes', bn: 'ক্লাস নোট' },
  { value: 'pdf_notes', en: 'PDF Notes', bn: 'পিডিএফ নোট' },
  { value: 'lecture_slides', en: 'Lecture Slides', bn: 'লেকচার স্লাইড' },
  { value: 'question_paper', en: 'Question Paper', bn: 'প্রশ্নপত্র' },
  { value: 'model_test', en: 'Model Test', bn: 'মডেল টেস্ট' },
  { value: 'question_bank', en: 'Question Bank', bn: 'প্রশ্নব্যাংক' },
  { value: 'other', en: 'Other', bn: 'অন্যান্য' },
] as const

interface MaterialsWorkspaceProps {
  mode: 'admin' | 'teacher' | 'student'
}

export default function MaterialsWorkspace({ mode }: MaterialsWorkspaceProps) {
  const { user, activeCentre, activeMembership } = useAuth()
  const { lang, t } = useLanguage()

  const [materials, setMaterials] = useState<StudyMaterial[]>([])
  const [classes, setClasses] = useState<CentreClass[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [teacherAssignments, setTeacherAssignments] = useState<TeacherAssignment[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [filterClass, setFilterClass] = useState('')
  const [filterSubject, setFilterSubject] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<StudyMaterial | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<StudyMaterial | null>(null)
  const [previewItem, setPreviewItem] = useState<PreviewItem | null>(null)
  const [previewBusyId, setPreviewBusyId] = useState<string | null>(null)
  const [downloadBusyIds, setDownloadBusyIds] = useState<Set<string>>(() => new Set())
  const fileRef = useRef<HTMLInputElement>(null)
  const previewAbortRef = useRef<AbortController | null>(null)
  const requestGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!requestGuardRef.current) requestGuardRef.current = new StaleRequestGuard()

  const [form, setForm] = useState({
    title: '',
    description: '',
    class_id: '',
    subject_id: '',
    chapter: '',
    material_type: 'class_notes' as StudyMaterial['material_type'],
  })

  const fetchData = useCallback(async () => {
    if (!activeCentre) return
    const req = requestGuardRef.current!.begin()
    setLoading(true)
    setErrorMsg(null)
    try {
      const [matRes, clsRes, subRes, taRes] = await Promise.all([
        supabase
          .from('study_materials')
          .select('*, subject:subjects(id, name_bn, name_en)')
          .eq('centre_id', activeCentre.id)
          .eq('is_active', true)
          .order('created_at', { ascending: false }),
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
      const firstErr = [matRes, clsRes, subRes, taRes].find((r) => r.error)?.error
      if (firstErr) throw firstErr

      setMaterials((matRes.data as StudyMaterial[]) || [])
      setClasses((clsRes.data as CentreClass[]) || [])
      setSubjects((subRes.data as Subject[]) || [])
      setTeacherAssignments((taRes.data as TeacherAssignment[]) || [])
    } catch (err) {
      if (!req.isCurrent()) return
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load study materials')
    } finally {
      if (req.isCurrent()) {
        setLoading(false)
      }
    }
  }, [activeCentre, activeMembership, mode])

  useEffect(() => {
    const guard = requestGuardRef.current!
    fetchData()
    return () => {
      guard.invalidate()
    }
  }, [fetchData])

  const uploadableClasses = useMemo(() => {
    if (mode !== 'teacher') return classes
    const allowedClassIds = new Set(teacherAssignments.map((a) => a.class_id))
    return classes.filter((c) => allowedClassIds.has(c.id))
  }, [classes, mode, teacherAssignments])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return materials.filter((m) => {
      const matchSearch =
        !q ||
        m.title.toLowerCase().includes(q) ||
        m.chapter?.toLowerCase().includes(q) ||
        m.file_name.toLowerCase().includes(q)
      const matchClass = !filterClass || m.class_id === filterClass
      const matchSub = !filterSubject || m.subject_id === filterSubject
      return matchSearch && matchClass && matchSub
    })
  }, [materials, search, filterClass, filterSubject])

  const resetForm = () => {
    setForm({
      title: '',
      description: '',
      class_id: uploadableClasses[0]?.id || '',
      subject_id: '',
      chapter: '',
      material_type: 'class_notes',
    })
    if (fileRef.current) fileRef.current.value = ''
    setEditing(null)
    setShowForm(false)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeCentre || !user) return
    if (!form.title.trim()) {
      toast.error(t('Title is required', 'শিরোনাম আবশ্যক'))
      return
    }
    const file = fileRef.current?.files?.[0]
    if (!editing && !file) {
      toast.error(t('Please select a file to upload', 'অনুগ্রহ করে ফাইল নির্বাচন করুন'))
      return
    }
    let canonicalContentType: string | undefined
    if (file) {
      const fileCheck = validateUploadFile(file, 'studyMaterials', {
        allowEmptyMimeForContentCheck: true,
      })
      if (!fileCheck.valid) {
        toast.error(fileCheck.reason)
        return
      }
      const contentCheck = await validateUploadFileContent(file, 'studyMaterials')
      if (!contentCheck.valid) {
        toast.error(contentCheck.reason)
        return
      }
      canonicalContentType = contentCheck.canonicalMime
    }

    setSaving(true)
    try {
      let filePatch: { file_path?: string; file_name?: string; file_size?: number } = {}
      if (file) {
        const path = buildTenantStoragePath({
          centreId: activeCentre.id,
          folder: 'materials',
          fileName: file.name,
          userId: user.id,
        })
        const { error: upErr } = await supabase.storage
          .from(STORAGE_BUCKETS.studyMaterials)
          .upload(path, file, { contentType: canonicalContentType })
        if (upErr) throw upErr
        filePatch = { file_path: path, file_name: file.name, file_size: file.size }
      }

      const payload = {
        centre_id: activeCentre.id,
        title: form.title.trim(),
        description: form.description.trim() || null,
        class_id: form.class_id || null,
        subject_id: form.subject_id || null,
        chapter: form.chapter.trim() || null,
        material_type: form.material_type,
        ...filePatch,
      }

      if (editing) {
        const { error } = await supabase
          .from('study_materials')
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq('id', editing.id)
          .eq('centre_id', activeCentre.id)
        if (error) throw error
        toast.success(t('Material updated!', 'ম্যাটেরিয়াল আপডেট হয়েছে!'))
      } else {
        const { error } = await supabase
          .from('study_materials')
          .insert([{ ...payload, uploaded_by: user.id }])
        if (error) throw error
        toast.success(t('Material uploaded!', 'ম্যাটেরিয়াল আপলোড হয়েছে!'))
      }

      resetForm()
      await fetchData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save material')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget || !activeCentre) return
    try {
      const { error } = await supabase
        .from('study_materials')
        .delete()
        .eq('id', deleteTarget.id)
        .eq('centre_id', activeCentre.id)
      if (error) throw error

      if (deleteTarget.file_path) {
        await supabase.storage
          .from(STORAGE_BUCKETS.studyMaterials)
          .remove([deleteTarget.file_path])
      }
      toast.success(t('Material deleted', 'ম্যাটেরিয়াল মুছে ফেলা হয়েছে'))
      await fetchData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Permission denied or delete failed')
    } finally {
      setDeleteTarget(null)
    }
  }

  const previewGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!previewGuardRef.current) previewGuardRef.current = new StaleRequestGuard()
  const downloadCentreTrackerRef = useRef<ReturnType<typeof createCentreOperationTracker> | null>(null)
  if (!downloadCentreTrackerRef.current) downloadCentreTrackerRef.current = createCentreOperationTracker()

  const closePreview = useCallback(() => {
    previewGuardRef.current!.invalidate()
    if (previewAbortRef.current) {
      previewAbortRef.current.abort()
      previewAbortRef.current = null
    }
    setPreviewBusyId(null)
    setPreviewItem(null)
  }, [])

  // Cancel in-flight previews/downloads and clear open preview when the active centre changes or on unmount.
  useEffect(() => {
    const previewGuard = previewGuardRef.current!
    const downloadTracker = downloadCentreTrackerRef.current!
    setPreviewItem(null)
    setPreviewBusyId(null)
    setDownloadBusyIds(new Set())
    return () => {
      previewGuard.invalidate()
      downloadTracker.invalidateAll()
      if (previewAbortRef.current) {
        previewAbortRef.current.abort()
        previewAbortRef.current = null
      }
    }
  }, [activeCentre?.id])

  // Revoke image Blob URLs whenever a preview is replaced, closed, or unmounted.
  // PDFs stay in Uint8Array memory for canvas rendering and never create Blob URLs.
  useEffect(() => {
    const current = previewItem
    return () => {
      if (current?.kind === 'image') {
        current.revoke()
      }
    }
  }, [previewItem])

  const handleDownload = async (m: StudyMaterial) => {
    const req = downloadCentreTrackerRef.current!.begin()
    setDownloadBusyIds((prev) => addBusyKey(prev, m.id))
    try {
      await downloadPrivateFile(STORAGE_BUCKETS.studyMaterials, m.file_path, m.file_name, {
        shouldProceed: req.isCurrentCentre,
      })
    } catch (err) {
      if (req.isCurrentCentre()) {
        toast.error(err instanceof Error ? err.message : t('Download failed', 'ডাউনলোড ব্যর্থ হয়েছে'))
      }
    } finally {
      if (req.isCurrentCentre()) {
        setDownloadBusyIds((prev) => removeBusyKey(prev, m.id))
      }
    }
  }

  const handlePreview = async (m: StudyMaterial) => {
    const kind = getPreviewKind(m.file_name)
    if (!kind) {
      toast.error(
        t(
          'Inline preview is not supported for this file type. Use Download instead.',
          'এই ফাইলটি ইনলাইন প্রিভিউ করা যায় না। ডাউনলোড বাটন ব্যবহার করুন।'
        )
      )
      return
    }

    if (previewAbortRef.current) {
      previewAbortRef.current.abort()
    }
    const controller = new AbortController()
    previewAbortRef.current = controller

    const req = previewGuardRef.current!.begin()
    setPreviewBusyId(m.id)
    try {
      const result = await fetchValidatedPreview(
        STORAGE_BUCKETS.studyMaterials,
        m.file_path,
        { signal: controller.signal }
      )
      if (!req.isCurrent()) {
        if (result.status === 'preview' && result.kind === 'image') {
          result.revoke()
        }
        return
      }

      if (result.status === 'aborted') {
        return
      }

      if (result.status === 'too_large') {
        toast.error(
          t(
            `${result.reason} Please use Download instead.`,
            'ফাইলটি ২০ MB প্রিভিউ সীমার বেশি। অনুগ্রহ করে ডাউনলোড করুন।'
          )
        )
        return
      }

      if (result.status === 'invalid') {
        toast.error(
          t(
            `Inline preview unavailable: ${result.reason}. Use Download instead.`,
            'এই ফাইলটির ইনলাইন প্রিভিউ নিরাপদ নয় বা সমর্থিত নয়। ডাউনলোড ব্যবহার করুন।'
          )
        )
        return
      }

      if (result.status === 'timeout') {
        toast.error(
          t(
            'Preview request timed out. Please try again or download the file.',
            'প্রিভিউ লোড হতে বেশি সময় লেগেছে। আবার চেষ্টা করুন অথবা ডাউনলোড করুন।'
          )
        )
        return
      }

      if (result.status === 'error') {
        toast.error(result.reason)
        return
      }

      if (result.kind === 'pdf') {
        setPreviewItem({ material: m, kind: 'pdf', bytes: result.bytes })
      } else {
        setPreviewItem({
          material: m,
          kind: 'image',
          url: result.objectUrl,
          revoke: result.revoke,
        })
      }
    } catch (err) {
      if (req.isCurrent() && !controller.signal.aborted) {
        toast.error(err instanceof Error ? err.message : t('Preview unavailable', 'প্রিভিউ উপলব্ধ নয়'))
      }
    } finally {
      if (previewAbortRef.current === controller) {
        previewAbortRef.current = null
      }
      if (req.isCurrent()) {
        setPreviewBusyId((current) => (current === m.id ? null : current))
      }
    }
  }

  const canUpload = mode === 'admin' || mode === 'teacher'

  return (
    <div className="space-y-5">
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={t('Delete Study Material', 'ম্যাটেরিয়াল মুছুন')}
        description={t(
          `Delete "${deleteTarget?.title || ''}"? This removes the file from private centre storage.`,
          `আপনি কি নিশ্চিতভাবে "${deleteTarget?.title || ''}" মুছে ফেলতে চান?`
        )}
        confirmLabel={t('Delete', 'মুছে ফেলুন')}
        cancelLabel={t('Cancel', 'বাতিল')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />

      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-cream-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-bold truncate">{previewItem.material.title}</h3>
                <p className="text-xs text-brand-dark/55 dark:text-zinc-400 truncate">
                  {sanitizeDownloadFileName(previewItem.material.file_name, 'file')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={downloadBusyIds.has(previewItem.material.id)}
                  onClick={() => handleDownload(previewItem.material)}
                  className="btn-primary py-1.5 px-3 text-xs disabled:opacity-50"
                >
                  {downloadBusyIds.has(previewItem.material.id) ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Download size={14} />
                  )}{' '}
                  {t('Download', 'ডাউনলোড')}
                </button>
                <button
                  type="button"
                  onClick={closePreview}
                  className="p-1.5 rounded-lg hover:bg-cream-100 dark:hover:bg-zinc-800"
                  aria-label={t('Close preview', 'প্রিভিউ বন্ধ করুন')}
                >
                  <X size={20} />
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 bg-cream-50 dark:bg-zinc-950 p-2 flex items-center justify-center overflow-auto">
              {previewItem.kind === 'pdf' ? (
                <Suspense
                  fallback={
                    <div className="flex items-center gap-2 text-sm text-brand-dark/60 dark:text-zinc-400">
                      <Loader2 size={16} className="animate-spin" />
                      <span>{t('Loading PDF viewer...', 'পিডিএফ ভিউয়ার লোড হচ্ছে...')}</span>
                    </div>
                  }
                >
                  <PdfCanvasPreview
                    bytes={previewItem.bytes}
                    title={previewItem.material.title}
                    downloadBusy={downloadBusyIds.has(previewItem.material.id)}
                    onFallbackDownload={() => handleDownload(previewItem.material)}
                  />
                </Suspense>
              ) : (
                <img
                  src={previewItem.url}
                  alt={previewItem.material.title}
                  className="max-w-full max-h-full object-contain rounded-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-brand-dark/70 dark:text-zinc-400">
            {t(`Showing ${filtered.length} study materials`, `মোট ${filtered.length}টি স্টাডি ম্যাটেরিয়াল`)}
          </p>
          {mode === 'teacher' && (
            <p className="text-xs text-brand-dark/55 dark:text-zinc-500 flex items-center gap-1 mt-0.5">
              <Lock size={12} />
              {t(
                'You can view all centre materials, and edit/delete only materials you uploaded.',
                'আপনি সেন্টারের সকল ম্যাটেরিয়াল দেখতে পারবেন এবং শুধু নিজের আপলোড করা ম্যাটেরিয়াল সম্পাদনা/মুছতে পারবেন।'
              )}
            </p>
          )}
        </div>

        {canUpload && (
          <button
            type="button"
            onClick={() => {
              if (showForm) {
                resetForm()
              } else {
                setForm({
                  title: '',
                  description: '',
                  class_id: uploadableClasses[0]?.id || '',
                  subject_id: '',
                  chapter: '',
                  material_type: 'class_notes',
                })
                setShowForm(true)
              }
            }}
            className="btn-primary py-2 px-4 text-sm"
          >
            <Plus size={16} />
            <span>{showForm ? t('Close Form', 'ফর্ম বন্ধ করুন') : t('Upload Material', 'নতুন আপলোড')}</span>
          </button>
        )}
      </div>

      {showForm && canUpload && (
        <form onSubmit={handleSave} className="card space-y-4 border-brand-red/30">
          <h3 className="font-bold text-base">
            {editing
              ? t('Edit Study Material', 'ম্যাটেরিয়াল সম্পাদনা')
              : t('Upload New Study Material', 'নতুন স্টাডি ম্যাটেরিয়াল আপলোড')}
          </h3>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label">{t('Title *', 'শিরোনাম *')}</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label">{t('Material Type', 'ধরন')}</label>
              <select
                value={form.material_type}
                onChange={(e) =>
                  setForm((f) => ({ ...f, material_type: e.target.value as StudyMaterial['material_type'] }))
                }
                className="input-field"
              >
                {materialTypes.map((mt) => (
                  <option key={mt.value} value={mt.value}>
                    {lang === 'bn' ? mt.bn : mt.en}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">{t('Class', 'শ্রেণী')}</label>
              <select
                value={form.class_id}
                onChange={(e) => setForm((f) => ({ ...f, class_id: e.target.value }))}
                className="input-field"
              >
                {mode === 'admin' && <option value="">{t('All Classes', 'সকল শ্রেণী')}</option>}
                {uploadableClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">{t('Subject', 'বিষয়')}</label>
              <select
                value={form.subject_id}
                onChange={(e) => setForm((f) => ({ ...f, subject_id: e.target.value }))}
                className="input-field"
              >
                <option value="">{t('General / Unspecified', 'সাধারণ')}</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {lang === 'bn' ? s.name_bn : s.name_en}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">{t('Chapter / Topic', 'অধ্যায়')}</label>
              <input
                type="text"
                value={form.chapter}
                onChange={(e) => setForm((f) => ({ ...f, chapter: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label">{editing ? t('Replace File (Optional)', 'নতুন ফাইল (ঐচ্ছিক)') : t('File *', 'ফাইল *')}</label>
              <input
                ref={fileRef}
                type="file"
                accept={STUDY_MATERIAL_ACCEPT}
                className="input-field py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="label">{t('Description', 'বিবরণ')}</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="input-field resize-none"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={resetForm} className="btn-outline py-2 px-4 text-sm">
              {t('Cancel', 'বাতিল')}
            </button>
            <button type="submit" disabled={saving} className="btn-primary py-2 px-4 text-sm">
              {saving ? t('Saving...', 'সংরক্ষণ হচ্ছে...') : t('Save Material', 'সংরক্ষণ করুন')}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-dark/40" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search title, chapter, or file...', 'শিরোনাম বা অধ্যায় খুঁজুন...')}
            className="input-field pl-9"
          />
        </div>
        <select
          value={filterClass}
          onChange={(e) => setFilterClass(e.target.value)}
          className="input-field sm:w-44"
        >
          <option value="">{t('All Classes', 'সকল শ্রেণী')}</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select
          value={filterSubject}
          onChange={(e) => setFilterSubject(e.target.value)}
          className="input-field sm:w-44"
        >
          <option value="">{t('All Subjects', 'সকল বিষয়')}</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>{lang === 'bn' ? s.name_bn : s.name_en}</option>
          ))}
        </select>
      </div>

      {/* Materials List */}
      {loading ? (
        <div className="card text-center py-12 text-sm text-brand-dark/50 dark:text-zinc-400">
          {t('Loading materials...', 'লোড হচ্ছে...')}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card text-center py-14">
          <BookOpen size={36} className="mx-auto text-brand-dark/25 dark:text-zinc-600 mb-3" />
          <p className="font-semibold">{t('No study materials found', 'কোনো স্টাডি ম্যাটেরিয়াল পাওয়া যায়নি')}</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {filtered.map((m) => {
            const canModify = canTeacherEditOrDeleteMaterial({
              membership: activeMembership,
              material: { centre_id: activeCentre?.id || '', uploaded_by: m.uploaded_by },
            })
            const classObj = classes.find((c) => c.id === m.class_id)
            return (
              <div key={m.id} className="card flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap mb-2">
                    {m.subject && (
                      <span className="badge-dark text-xs">
                        {lang === 'bn' ? m.subject.name_bn : m.subject.name_en}
                      </span>
                    )}
                    {classObj && <span className="badge-cream text-xs">{classObj.name}</span>}
                    {m.chapter && (
                      <span className="text-xs text-brand-dark/55 dark:text-zinc-400">{m.chapter}</span>
                    )}
                  </div>
                  <h3 className="font-bold text-base">{m.title}</h3>
                  {m.description && (
                    <p className="text-xs text-brand-dark/70 dark:text-zinc-400 mt-1 line-clamp-2">
                      {m.description}
                    </p>
                  )}
                  <p className="text-xs text-brand-dark/50 dark:text-zinc-500 mt-2">
                    {sanitizeDownloadFileName(m.file_name, 'file')} {m.file_size ? `· ${formatBytes(m.file_size)}` : ''}
                    {m.uploader_name ? ` · By ${m.uploader_name}` : ''}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-cream-200 dark:border-zinc-800">
                  <div className="flex items-center gap-2">
                    {getPreviewKind(m.file_name) && (
                      <button
                        type="button"
                        disabled={previewBusyId === m.id}
                        onClick={() => handlePreview(m)}
                        className="btn-outline py-1.5 px-3 text-xs disabled:opacity-50"
                      >
                        {previewBusyId === m.id ? <Loader2 size={13} className="animate-spin" /> : <Eye size={13} />}{' '}
                        {t('Preview', 'দেখুন')}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={downloadBusyIds.has(m.id)}
                      onClick={() => handleDownload(m)}
                      className="btn-primary py-1.5 px-3 text-xs disabled:opacity-50"
                    >
                      {downloadBusyIds.has(m.id) ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}{' '}
                      {t('Download', 'ডাউনলোড')}
                    </button>
                  </div>

                  {canModify && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(m)
                          setForm({
                            title: m.title,
                            description: m.description || '',
                            class_id: m.class_id || '',
                            subject_id: m.subject_id || '',
                            chapter: m.chapter || '',
                            material_type: m.material_type,
                          })
                          setShowForm(true)
                        }}
                        className="p-2 rounded-lg hover:bg-cream-100 dark:hover:bg-zinc-800 text-blue-600"
                        title="Edit"
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(m)}
                        className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600"
                        title="Delete"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
