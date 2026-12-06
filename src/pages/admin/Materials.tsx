import { useEffect, useState, useRef, useMemo } from 'react'
import { Plus, Trash2, Edit3, Upload, BookOpen, Search, Download } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { logSupabaseError } from '../../lib/supabaseError'
import AdminLayout from './AdminLayout'
import ConfirmModal from '../../components/ConfirmModal'
import toast from 'react-hot-toast'
import type { StudyMaterial, Subject } from '../../types/database'
import { downloadPrivateFile, formatBytes, sanitizeStorageFileName } from '../../lib/storage'

const materialTypes = [
  { value: 'class_notes', label: 'ক্লাস নোট' },
  { value: 'pdf_notes', label: 'পিডিএফ নোট' },
  { value: 'lecture_slides', label: 'লেকচার স্লাইড' },
  { value: 'question_paper', label: 'প্রশ্নপত্র' },
  { value: 'model_test', label: 'মডেল টেস্ট' },
  { value: 'question_bank', label: 'প্রশ্নব্যাংক' },
  { value: 'other', label: 'অন্যান্য' },
]

const todayIso = () => new Date().toISOString().split('T')[0]

const emptyForm = {
  title: '',
  description: '',
  subject_id: '',
  chapter: '',
  class_name: '',
  material_type: 'class_notes',
  upload_date: todayIso(),
}

export default function AdminMaterials() {
  const [materials, setMaterials] = useState<StudyMaterial[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [search, setSearch] = useState('')
  const [filterClass, setFilterClass] = useState('')
  const [filterSubject, setFilterSubject] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<StudyMaterial | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState(emptyForm)

  const fetchData = async () => {
    try {
      const [m, s] = await Promise.all([
        supabase
          .from('study_materials')
          .select('*, subject:subjects(id, name_bn, name_en)')
          .eq('is_active', true)
          .order('created_at', { ascending: false }),
        supabase.from('subjects').select('*').eq('is_active', true).order('display_order'),
      ])
      if (m.error) throw m.error
      if (s.error) throw s.error
      setMaterials((m.data as StudyMaterial[]) || [])
      setSubjects((s.data as Subject[]) || [])
    } catch (err) {
      toast.error(logSupabaseError('AdminMaterials.fetchData', err, 'ম্যাটেরিয়াল লোড করতে সমস্যা হয়েছে'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return materials.filter((m) => {
      const matchSearch =
        !q ||
        m.title?.toLowerCase().includes(q) ||
        m.chapter?.toLowerCase().includes(q) ||
        m.file_name?.toLowerCase().includes(q)
      const matchClass = !filterClass || m.class_name === filterClass
      const matchSubject = !filterSubject || m.subject_id === filterSubject
      return matchSearch && matchClass && matchSubject
    })
  }, [materials, search, filterClass, filterSubject])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) {
      toast.error('শিরোনাম আবশ্যক')
      return
    }
    const file = fileRef.current?.files?.[0]
    if (!editingId && !file) {
      toast.error('ফাইল নির্বাচন করুন')
      return
    }

    setUploading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      let fileFields: { file_path?: string; file_name?: string; file_size?: number } = {}

      if (file) {
        const safeName = sanitizeStorageFileName(file.name)
        const path = `materials/${Date.now()}-${safeName}`
        const { error: uploadErr } = await supabase.storage.from('study-materials').upload(path, file)
        if (uploadErr) throw uploadErr
        fileFields = {
          file_path: path,
          file_name: file.name,
          file_size: file.size,
        }
      }

      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        subject_id: form.subject_id || null,
        chapter: form.chapter.trim() || null,
        class_name: form.class_name || null,
        material_type: form.material_type,
        upload_date: form.upload_date || todayIso(),
        ...fileFields,
      }

      if (editingId) {
        const { error } = await supabase
          .from('study_materials')
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq('id', editingId)
        if (error) throw error
        toast.success('ম্যাটেরিয়াল আপডেট হয়েছে!')
      } else {
        const { error } = await supabase.from('study_materials').insert([
          { ...payload, uploaded_by: user?.id },
        ])
        if (error) throw error
        toast.success('ম্যাটেরিয়াল আপলোড হয়েছে!')
      }

      setForm(emptyForm)
      if (fileRef.current) fileRef.current.value = ''
      setEditingId(null)
      setShowForm(false)
      await fetchData()
    } catch (err) {
      toast.error(logSupabaseError('AdminMaterials.handleSave', err, 'সংরক্ষণ করতে সমস্যা হয়েছে'))
    } finally {
      setUploading(false)
    }
  }

  const startEdit = (m: StudyMaterial) => {
    setForm({
      title: m.title,
      description: m.description || '',
      subject_id: m.subject_id || '',
      chapter: m.chapter || '',
      class_name: m.class_name || '',
      material_type: m.material_type,
      upload_date: m.upload_date || m.created_at.split('T')[0],
    })
    if (fileRef.current) fileRef.current.value = ''
    setEditingId(m.id)
    setShowForm(true)
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    try {
      const { error } = await supabase
        .from('study_materials')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('id', confirmDelete.id)
      if (error) throw error
      // Also clean up file from storage if possible
      if (confirmDelete.file_path) {
        await supabase.storage.from('study-materials').remove([confirmDelete.file_path])
      }
      toast.success('ম্যাটেরিয়াল মুছে দেওয়া হয়েছে')
      await fetchData()
    } catch (err) {
      toast.error(logSupabaseError('AdminMaterials.handleDelete', err, 'মুছে ফেলতে সমস্যা হয়েছে'))
    } finally {
      setConfirmDelete(null)
    }
  }

  return (
    <AdminLayout title="স্টাডি ম্যাটেরিয়াল ব্যবস্থাপনা">
      <ConfirmModal
        open={Boolean(confirmDelete)}
        title="ম্যাটেরিয়াল মুছুন"
        description={`আপনি কি নিশ্চিতভাবে "${confirmDelete?.title || ''}" ম্যাটেরিয়ালটি মুছে ফেলতে চান?`}
        confirmLabel="মুছে ফেলুন"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={handleDelete}
      />

      <div className="flex justify-between items-center mb-5 flex-wrap gap-3">
        <p className="bengali text-brand-dark/60 text-sm">মোট: {materials.length}টি ম্যাটেরিয়াল</p>
        <button
          onClick={() => {
            setShowForm(!showForm)
            setEditingId(null)
            setForm(emptyForm)
          }}
          className="btn-primary text-sm"
        >
          <Plus size={16} />
          <span className="bengali">নতুন আপলোড</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-dark/40" />
          <input
            type="text"
            placeholder="শিরোনাম বা অধ্যায় খুঁজুন..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field pl-9 bengali"
          />
        </div>
        <select value={filterClass} onChange={(e) => setFilterClass(e.target.value)} className="input-field sm:w-40 bengali">
          <option value="">সকল শ্রেণী</option>
          <option value="9">নবম (9)</option>
          <option value="10">দশম (10)</option>
          <option value="11">একাদশ (11)</option>
          <option value="12">দ্বাদশ (12)</option>
        </select>
        <select value={filterSubject} onChange={(e) => setFilterSubject(e.target.value)} className="input-field sm:w-48 bengali">
          <option value="">সকল বিষয়</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name_bn}
            </option>
          ))}
        </select>
      </div>

      {/* Upload / Edit Form */}
      {showForm && (
        <div className="card mb-6 border-brand-red/20">
          <h3 className="bengali font-bold text-brand-dark mb-4">
            {editingId ? 'ম্যাটেরিয়াল সম্পাদনা করুন' : 'নতুন স্টাডি ম্যাটেরিয়াল আপলোড'}
          </h3>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="label bengali">শিরোনাম *</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  className="input-field bengali"
                  placeholder="ম্যাটেরিয়ালের নাম"
                  required
                />
              </div>
              <div>
                <label className="label bengali">বিষয়</label>
                <select
                  value={form.subject_id}
                  onChange={(e) => setForm((f) => ({ ...f, subject_id: e.target.value }))}
                  className="input-field bengali"
                >
                  <option value="">বিষয় নির্বাচন করুন</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name_bn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label bengali">ধরন</label>
                <select
                  value={form.material_type}
                  onChange={(e) => setForm((f) => ({ ...f, material_type: e.target.value }))}
                  className="input-field bengali"
                >
                  {materialTypes.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label bengali">অধ্যায় / টপিক</label>
                <input
                  type="text"
                  value={form.chapter}
                  onChange={(e) => setForm((f) => ({ ...f, chapter: e.target.value }))}
                  className="input-field bengali"
                  placeholder="অধ্যায়ের নাম"
                />
              </div>
              <div>
                <label className="label bengali">শ্রেণী</label>
                <select
                  value={form.class_name}
                  onChange={(e) => setForm((f) => ({ ...f, class_name: e.target.value }))}
                  className="input-field bengali"
                >
                  <option value="">সকল শ্রেণী</option>
                  <option value="9">নবম শ্রেণী (9)</option>
                  <option value="10">দশম শ্রেণী (10)</option>
                  <option value="11">একাদশ শ্রেণী (11)</option>
                  <option value="12">দ্বাদশ শ্রেণী (12)</option>
                </select>
              </div>
              <div>
                <label className="label bengali">আপলোডের তারিখ</label>
                <input
                  type="date"
                  value={form.upload_date}
                  onChange={(e) => setForm((f) => ({ ...f, upload_date: e.target.value }))}
                  className="input-field"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label bengali">বিবরণ</label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  rows={2}
                  className="input-field bengali resize-none"
                  placeholder="সংক্ষিপ্ত বিবরণ"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label bengali">
                  ফাইল নির্বাচন {editingId ? '(পরিবর্তন করতে চাইলে নতুন ফাইল দিন)' : '*'}
                </label>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png"
                  className="block w-full text-sm text-brand-dark file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-brand-red file:text-white hover:file:bg-brand-red/90"
                />
              </div>
            </div>
            <div className="flex gap-3">
              <button type="submit" disabled={uploading} className="btn-primary">
                <Upload size={16} />
                <span className="bengali">
                  {uploading ? 'সংরক্ষণ হচ্ছে...' : editingId ? 'আপডেট করুন' : 'আপলোড করুন'}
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

      {/* Materials list */}
      {loading ? (
        <div className="text-center py-16 bengali text-brand-dark/40">লোড হচ্ছে...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 card">
          <BookOpen size={40} className="mx-auto text-brand-dark/20 mb-3" />
          <p className="bengali text-brand-dark/50">কোনো ম্যাটেরিয়াল নেই</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-cream-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-cream-200">
                  <th className="table-header bengali">ম্যাটেরিয়াল</th>
                  <th className="table-header bengali">বিষয় ও শ্রেণী</th>
                  <th className="table-header bengali">ধরন</th>
                  <th className="table-header bengali">তারিখ</th>
                  <th className="table-header bengali">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((m) => (
                  <tr key={m.id} className="border-b border-cream-100 hover:bg-cream-50 transition-colors">
                    <td className="table-cell">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-brand-red/10 rounded-lg flex items-center justify-center flex-shrink-0">
                          <BookOpen size={16} className="text-brand-red" />
                        </div>
                        <div className="min-w-0">
                          <p className="bengali font-semibold text-brand-dark text-sm">{m.title}</p>
                          <p className="text-xs text-brand-dark/50 truncate">
                            {m.chapter ? `${m.chapter} · ` : ''}
                            {m.file_name}
                            {m.file_size ? ` (${formatBytes(m.file_size)})` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="table-cell bengali text-sm">
                      <div>{m.subject?.name_bn || '—'}</div>
                      {m.class_name && <div className="text-xs text-brand-dark/50">শ্রেণী {m.class_name}</div>}
                    </td>
                    <td className="table-cell">
                      <span className="badge-cream bengali text-xs">
                        {materialTypes.find((t) => t.value === m.material_type)?.label || m.material_type}
                      </span>
                    </td>
                    <td className="table-cell text-sm text-brand-dark/60">
                      {new Date(m.upload_date || m.created_at).toLocaleDateString('bn-BD')}
                    </td>
                    <td className="table-cell">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => downloadPrivateFile('study-materials', m.file_path, m.file_name)}
                          className="p-1.5 rounded-lg bg-cream-100 text-brand-dark hover:bg-cream-200 transition-colors"
                          title="ডাউনলোড"
                        >
                          <Download size={15} />
                        </button>
                        <button
                          onClick={() => startEdit(m)}
                          className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors"
                          title="সম্পাদনা"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          onClick={() => setConfirmDelete(m)}
                          className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                          title="মুছুন"
                        >
                          <Trash2 size={15} />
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
