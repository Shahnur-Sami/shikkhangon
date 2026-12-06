import { useEffect, useState, useRef } from 'react'
import { Plus, Trash2, Edit3, User, Eye, EyeOff } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { logSupabaseError } from '../../lib/supabaseError'
import AdminLayout from './AdminLayout'
import ConfirmModal from '../../components/ConfirmModal'
import toast from 'react-hot-toast'
import type { Teacher } from '../../types/database'
import { sanitizeStorageFileName } from '../../lib/storage'

const availableSubjectOptions = ['পদার্থবিজ্ঞান', 'রসায়ন', 'উচ্চতর গণিত', 'সাধারণ গণিত']

const emptyForm = {
  name: '',
  name_bn: '',
  university: '',
  department: '',
  designation: '',
  qualification: '',
  experience: '',
  bio: '',
  phone: '',
  email: '',
  subjects: [] as string[],
  is_active: true,
  is_ex_bgcian: true,
  display_order: 0,
}

export default function AdminTeachers() {
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [customSubject, setCustomSubject] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<Teacher | null>(null)
  const photoRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState(emptyForm)

  const fetchTeachers = async () => {
    try {
      const { data, error } = await supabase.from('teachers').select('*').order('display_order')
      if (error) throw error
      setTeachers((data as Teacher[]) || [])
    } catch (err) {
      toast.error(logSupabaseError('AdminTeachers.fetchTeachers', err, 'শিক্ষকদের তালিকা লোড করতে সমস্যা হয়েছে'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchTeachers()
  }, [])

  const toggleSubject = (sub: string) => {
    setForm((f) => ({
      ...f,
      subjects: f.subjects.includes(sub) ? f.subjects.filter((s) => s !== sub) : [...f.subjects, sub],
    }))
  }

  const addCustomSubject = () => {
    const trimmed = customSubject.trim()
    if (!trimmed) return
    if (!form.subjects.includes(trimmed)) {
      setForm((f) => ({ ...f, subjects: [...f.subjects, trimmed] }))
    }
    setCustomSubject('')
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) {
      toast.error('নাম আবশ্যক')
      return
    }
    setSaving(true)
    try {
      let photoUrl: string | undefined
      const photoFile = photoRef.current?.files?.[0]
      if (photoFile) {
        const path = `teachers/${Date.now()}-${sanitizeStorageFileName(photoFile.name)}`
        const { error: uploadErr } = await supabase.storage.from('teachers').upload(path, photoFile)
        if (uploadErr) throw uploadErr
        const { data: { publicUrl } } = supabase.storage.from('teachers').getPublicUrl(path)
        photoUrl = publicUrl
      }

      const payload = {
        name: form.name.trim(),
        name_bn: form.name_bn.trim() || null,
        university: form.university.trim() || 'CUET',
        department: form.department.trim() || 'Science',
        designation: form.designation.trim() || null,
        qualification: form.qualification.trim() || null,
        experience: form.experience.trim() || null,
        bio: form.bio.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        subjects: form.subjects,
        is_active: form.is_active,
        is_ex_bgcian: form.is_ex_bgcian,
        display_order: Number(form.display_order) || 0,
        ...(photoUrl ? { photo_url: photoUrl } : {}),
      }

      if (editingId) {
        const { error } = await supabase
          .from('teachers')
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq('id', editingId)
        if (error) throw error
        toast.success('শিক্ষকের তথ্য আপডেট হয়েছে!')
      } else {
        const { error } = await supabase.from('teachers').insert([payload])
        if (error) throw error
        toast.success('নতুন শিক্ষক যোগ করা হয়েছে!')
      }

      setForm(emptyForm)
      if (photoRef.current) photoRef.current.value = ''
      setShowForm(false)
      setEditingId(null)
      await fetchTeachers()
    } catch (err) {
      toast.error(logSupabaseError('AdminTeachers.handleSave', err, 'সংরক্ষণ করতে সমস্যা হয়েছে'))
    } finally {
      setSaving(false)
    }
  }

  const startEdit = (t: Teacher) => {
    setForm({
      name: t.name,
      name_bn: t.name_bn || '',
      university: t.university,
      department: t.department,
      designation: t.designation || '',
      qualification: t.qualification || '',
      experience: t.experience || '',
      bio: t.bio || '',
      phone: t.phone || '',
      email: t.email || '',
      subjects: t.subjects || [],
      is_active: t.is_active,
      is_ex_bgcian: t.is_ex_bgcian,
      display_order: t.display_order,
    })
    setEditingId(t.id)
    setShowForm(true)
  }

  const toggleActive = async (t: Teacher) => {
    const { error } = await supabase
      .from('teachers')
      .update({ is_active: !t.is_active, updated_at: new Date().toISOString() })
      .eq('id', t.id)
    if (error) {
      toast.error(logSupabaseError('AdminTeachers.toggleActive', error, 'স্ট্যাটাস পরিবর্তন করা যায়নি'))
      return
    }
    toast.success(!t.is_active ? 'শিক্ষক প্রোফাইল প্রকাশিত হয়েছে' : 'শিক্ষক প্রোফাইল লুকানো হয়েছে')
    await fetchTeachers()
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    const { error } = await supabase.from('teachers').delete().eq('id', confirmDelete.id)
    if (error) {
      toast.error(logSupabaseError('AdminTeachers.handleDelete', error, 'মুছে ফেলতে সমস্যা হয়েছে'))
    } else {
      toast.success('শিক্ষকের প্রোফাইল মুছে দেওয়া হয়েছে')
      await fetchTeachers()
    }
    setConfirmDelete(null)
  }

  return (
    <AdminLayout title="শিক্ষক ব্যবস্থাপনা">
      <ConfirmModal
        open={Boolean(confirmDelete)}
        title="শিক্ষক প্রোফাইল মুছুন"
        description={`আপনি কি নিশ্চিতভাবে "${confirmDelete?.name_bn || confirmDelete?.name || ''}"-এর প্রোফাইলটি মুছে ফেলতে চান?`}
        confirmLabel="মুছে ফেলুন"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={handleDelete}
      />

      <div className="flex justify-between items-center mb-5 flex-wrap gap-3">
        <p className="bengali text-brand-dark/60 text-sm">মোট: {teachers.length}জন শিক্ষক</p>
        <button
          onClick={() => {
            setShowForm(!showForm)
            setEditingId(null)
            setForm({ ...emptyForm, display_order: teachers.length + 1 })
          }}
          className="btn-primary text-sm"
        >
          <Plus size={16} />
          <span className="bengali">শিক্ষক যোগ করুন</span>
        </button>
      </div>

      {showForm && (
        <div className="card mb-6 border-brand-red/20">
          <h3 className="bengali font-bold text-brand-dark mb-4">
            {editingId ? 'শিক্ষকের তথ্য সম্পাদনা' : 'নতুন শিক্ষক যোগ করুন'}
          </h3>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="label bengali">নাম (ইংরেজি) *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="input-field"
                  required
                />
              </div>
              <div>
                <label className="label bengali">নাম (বাংলা)</label>
                <input
                  type="text"
                  value={form.name_bn}
                  onChange={(e) => setForm((f) => ({ ...f, name_bn: e.target.value }))}
                  className="input-field bengali"
                />
              </div>
              <div>
                <label className="label bengali">পদবি (Designation)</label>
                <input
                  type="text"
                  value={form.designation}
                  onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))}
                  className="input-field bengali"
                  placeholder="যেমন: Senior Physics Instructor"
                />
              </div>
              <div>
                <label className="label bengali">শিক্ষাগত যোগ্যতা (Qualification)</label>
                <input
                  type="text"
                  value={form.qualification}
                  onChange={(e) => setForm((f) => ({ ...f, qualification: e.target.value }))}
                  className="input-field bengali"
                  placeholder="যেমন: B.Sc. in CSE, CUET"
                />
              </div>
              <div>
                <label className="label bengali">বিশ্ববিদ্যালয়</label>
                <input
                  type="text"
                  value={form.university}
                  onChange={(e) => setForm((f) => ({ ...f, university: e.target.value }))}
                  className="input-field"
                  placeholder="CUET, USTC..."
                />
              </div>
              <div>
                <label className="label bengali">বিভাগ</label>
                <input
                  type="text"
                  value={form.department}
                  onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                  className="input-field"
                  placeholder="CSE, ETE..."
                />
              </div>
              <div>
                <label className="label bengali">অভিজ্ঞতা (Experience)</label>
                <input
                  type="text"
                  value={form.experience}
                  onChange={(e) => setForm((f) => ({ ...f, experience: e.target.value }))}
                  className="input-field bengali"
                  placeholder="যেমন: ৪+ বছরের পাঠদানের অভিজ্ঞতা"
                />
              </div>
              <div>
                <label className="label bengali">প্রদর্শন ক্রম (Order)</label>
                <input
                  type="number"
                  value={form.display_order}
                  onChange={(e) => setForm((f) => ({ ...f, display_order: Number(e.target.value) }))}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label bengali">ফোন</label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label bengali">ইমেইল</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  className="input-field"
                />
              </div>

              {/* Subjects selector */}
              <div className="sm:col-span-2">
                <label className="label bengali">পাঠদানের বিষয়</label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {availableSubjectOptions.map((sub) => {
                    const active = form.subjects.includes(sub)
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => toggleSubject(sub)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold bengali transition-colors ${
                          active
                            ? 'bg-brand-red text-white'
                            : 'bg-cream-100 text-brand-dark hover:bg-cream-200'
                        }`}
                      >
                        {active ? `✓ ${sub}` : sub}
                      </button>
                    )
                  })}
                  {form.subjects
                    .filter((s) => !availableSubjectOptions.includes(s))
                    .map((custom) => (
                      <button
                        key={custom}
                        type="button"
                        onClick={() => toggleSubject(custom)}
                        className="px-3 py-1.5 rounded-full text-xs font-semibold bengali bg-brand-dark text-white"
                      >
                        ✓ {custom} ×
                      </button>
                    ))}
                </div>
                <div className="flex gap-2 max-w-sm">
                  <input
                    type="text"
                    value={customSubject}
                    onChange={(e) => setCustomSubject(e.target.value)}
                    placeholder="অন্য বিষয় যোগ করুন..."
                    className="input-field py-2 text-sm bengali"
                  />
                  <button
                    type="button"
                    onClick={addCustomSubject}
                    className="px-3 py-2 rounded-lg border border-cream-300 text-xs font-semibold hover:bg-cream-50 bengali"
                  >
                    যোগ করুন
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="label bengali">সংক্ষিপ্ত পরিচিতি (Biography)</label>
                <textarea
                  value={form.bio}
                  onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
                  rows={3}
                  className="input-field bengali resize-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label bengali">প্রোফাইল ফটো</label>
                <input
                  ref={photoRef}
                  type="file"
                  accept="image/*"
                  className="block w-full text-sm text-brand-dark file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-brand-dark file:text-white hover:file:bg-brand-dark/90"
                />
              </div>
            </div>

            <div className="flex items-center gap-6">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_ex_bgcian}
                  onChange={(e) => setForm((f) => ({ ...f, is_ex_bgcian: e.target.checked }))}
                  className="rounded"
                />
                <span className="text-sm">Ex-BGCian</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                  className="rounded"
                />
                <span className="bengali text-sm">প্রকাশিত / দৃশ্যমান (Visible)</span>
              </label>
            </div>

            <div className="flex gap-3">
              <button type="submit" disabled={saving} className="btn-primary">
                <span className="bengali">{saving ? 'সংরক্ষণ হচ্ছে...' : editingId ? 'আপডেট করুন' : 'যোগ করুন'}</span>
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
        <div className="grid md:grid-cols-2 gap-4">
          {teachers.map((t) => (
            <div key={t.id} className={`card hover:shadow-md transition-all ${!t.is_active ? 'opacity-65' : ''}`}>
              <div className="flex items-start gap-4">
                {t.photo_url ? (
                  <img
                    src={t.photo_url}
                    alt={t.name}
                    className="w-16 h-16 rounded-xl object-cover border-2 border-cream-200 flex-shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-cream-100 border-2 border-cream-200 flex items-center justify-center text-2xl font-bold text-brand-dark flex-shrink-0">
                    {t.name?.charAt(0)}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="bengali font-bold text-brand-dark">{t.name_bn || t.name}</p>
                      <p className="text-brand-dark/60 text-sm">{t.name}</p>
                      {t.designation && <p className="bengali text-xs text-brand-red font-semibold">{t.designation}</p>}
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <span className="text-brand-red font-bold text-xs">{t.university}</span>
                        <span className="text-brand-dark/30">·</span>
                        <span className="text-brand-red font-bold text-xs">{t.department}</span>
                        {t.is_ex_bgcian && <span className="badge-cream text-xs ml-1">Ex-BGCian</span>}
                      </div>
                    </div>
                    <div className="flex gap-1.5 flex-shrink-0">
                      <button
                        onClick={() => toggleActive(t)}
                        className={`p-1.5 rounded-lg ${t.is_active ? 'bg-green-50 text-green-600' : 'bg-cream-100 text-gray-500'}`}
                        title={t.is_active ? 'লুকান' : 'প্রকাশ করুন'}
                      >
                        {t.is_active ? <Eye size={14} /> : <EyeOff size={14} />}
                      </button>
                      <button
                        onClick={() => startEdit(t)}
                        className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100"
                        title="সম্পাদনা"
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        onClick={() => setConfirmDelete(t)}
                        className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100"
                        title="মুছুন"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  {(t.qualification || t.experience) && (
                    <p className="bengali text-xs text-brand-dark/60 mt-1.5">
                      {[t.qualification, t.experience].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {t.subjects && t.subjects.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {t.subjects.map((sub) => (
                        <span key={sub} className="badge-cream text-[11px] px-2 py-0.5 bengali">
                          {sub}
                        </span>
                      ))}
                    </div>
                  )}
                  {t.bio && <p className="bengali text-brand-dark/60 text-xs mt-2 line-clamp-2">{t.bio}</p>}
                </div>
              </div>
            </div>
          ))}
          {teachers.length === 0 && (
            <div className="col-span-2 text-center py-16 card">
              <User size={40} className="mx-auto text-brand-dark/20 mb-3" />
              <p className="bengali text-brand-dark/50">কোনো শিক্ষক নেই</p>
            </div>
          )}
        </div>
      )}
    </AdminLayout>
  )
}
