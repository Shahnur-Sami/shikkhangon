import { useEffect, useState } from 'react'
import { Plus, Pin, Eye, EyeOff, Trash2, Bell, Edit3 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { logSupabaseError } from '../../lib/supabaseError'
import AdminLayout from './AdminLayout'
import ConfirmModal from '../../components/ConfirmModal'
import toast from 'react-hot-toast'
import type { Notice } from '../../types/database'

const categories = [
  { value: 'general', label: 'সাধারণ' },
  { value: 'examination', label: 'পরীক্ষা' },
  { value: 'class_schedule', label: 'ক্লাস শিডিউল' },
  { value: 'holiday', label: 'ছুটি' },
  { value: 'admission', label: 'ভর্তি' },
  { value: 'results', label: 'ফলাফল' },
  { value: 'important', label: 'গুরুত্বপূর্ণ' },
]

const todayIso = () => new Date().toISOString().split('T')[0]

const emptyForm = {
  title: '',
  content: '',
  category: 'general',
  notice_date: todayIso(),
  is_pinned: false,
  is_published: true,
}

export default function AdminNotices() {
  const [notices, setNotices] = useState<Notice[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [submitting, setSubmitting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<Notice | null>(null)

  const fetchNotices = async () => {
    try {
      const { data, error } = await supabase
        .from('notices')
        .select('*')
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false })
      if (error) throw error
      setNotices((data as Notice[]) || [])
    } catch (err) {
      toast.error(logSupabaseError('AdminNotices.fetchNotices', err, 'নোটিশ লোড করতে সমস্যা হয়েছে'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchNotices()
  }, [])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim() || !form.content.trim()) {
      toast.error('শিরোনাম ও বিষয়বস্তু আবশ্যক')
      return
    }
    setSubmitting(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const payload = {
        title: form.title.trim(),
        content: form.content.trim(),
        category: form.category,
        notice_date: form.notice_date || todayIso(),
        is_pinned: form.is_pinned,
        is_published: form.is_published,
      }

      if (editingId) {
        const { error } = await supabase
          .from('notices')
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq('id', editingId)
        if (error) throw error
        toast.success('নোটিশ আপডেট হয়েছে!')
      } else {
        const { error } = await supabase.from('notices').insert([
          { ...payload, published_by: user?.id },
        ])
        if (error) throw error
        toast.success('নোটিশ তৈরি হয়েছে!')
      }

      setForm(emptyForm)
      setEditingId(null)
      setShowForm(false)
      await fetchNotices()
    } catch (err) {
      toast.error(logSupabaseError('AdminNotices.handleSave', err, 'নোটিশ সংরক্ষণ করতে সমস্যা হয়েছে'))
    } finally {
      setSubmitting(false)
    }
  }

  const startEdit = (n: Notice) => {
    setForm({
      title: n.title,
      content: n.content,
      category: n.category,
      notice_date: n.notice_date || n.created_at.split('T')[0],
      is_pinned: n.is_pinned,
      is_published: n.is_published,
    })
    setEditingId(n.id)
    setShowForm(true)
  }

  const togglePublish = async (id: string, current: boolean) => {
    const { error } = await supabase.from('notices').update({ is_published: !current }).eq('id', id)
    if (error) {
      toast.error(logSupabaseError('AdminNotices.togglePublish', error, 'আপডেট করা যায়নি'))
      return
    }
    toast.success(!current ? 'প্রকাশিত হয়েছে' : 'অপ্রকাশিত হয়েছে')
    await fetchNotices()
  }

  const togglePin = async (id: string, current: boolean) => {
    const { error } = await supabase.from('notices').update({ is_pinned: !current }).eq('id', id)
    if (error) {
      toast.error(logSupabaseError('AdminNotices.togglePin', error, 'আপডেট করা যায়নি'))
      return
    }
    await fetchNotices()
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    const { error } = await supabase.from('notices').delete().eq('id', confirmDelete.id)
    if (error) {
      toast.error(logSupabaseError('AdminNotices.handleDelete', error, 'মুছে ফেলতে সমস্যা হয়েছে'))
    } else {
      toast.success('নোটিশ মুছে দেওয়া হয়েছে')
      await fetchNotices()
    }
    setConfirmDelete(null)
  }

  return (
    <AdminLayout title="নোটিশ ব্যবস্থাপনা">
      <ConfirmModal
        open={Boolean(confirmDelete)}
        title="নোটিশ মুছুন"
        description={`আপনি কি নিশ্চিতভাবে "${confirmDelete?.title || ''}" নোটিশটি মুছে ফেলতে চান?`}
        confirmLabel="মুছে ফেলুন"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={handleDelete}
      />

      <div className="flex justify-between items-center mb-5">
        <p className="bengali text-brand-dark/60 text-sm">মোট: {notices.length}টি নোটিশ</p>
        <button
          onClick={() => {
            setShowForm(!showForm)
            setEditingId(null)
            setForm(emptyForm)
          }}
          className="btn-primary text-sm"
        >
          <Plus size={16} />
          <span className="bengali">নতুন নোটিশ</span>
        </button>
      </div>

      {showForm && (
        <div className="card mb-6 border-brand-red/20">
          <h3 className="bengali font-bold text-brand-dark mb-4">
            {editingId ? 'নোটিশ সম্পাদনা করুন' : 'নতুন নোটিশ তৈরি করুন'}
          </h3>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="label bengali">শিরোনাম *</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                className="input-field bengali"
                placeholder="নোটিশের শিরোনাম"
                required
              />
            </div>
            <div>
              <label className="label bengali">বিষয়বস্তু *</label>
              <textarea
                value={form.content}
                onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
                rows={5}
                className="input-field bengali resize-none"
                placeholder="নোটিশের বিস্তারিত..."
                required
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="label bengali">বিভাগ</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  className="input-field bengali"
                >
                  {categories.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label bengali">তারিখ</label>
                <input
                  type="date"
                  value={form.notice_date}
                  onChange={(e) => setForm((f) => ({ ...f, notice_date: e.target.value }))}
                  className="input-field"
                />
              </div>
            </div>
            <div className="flex items-center gap-6">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_pinned}
                  onChange={(e) => setForm((f) => ({ ...f, is_pinned: e.target.checked }))}
                  className="rounded"
                />
                <span className="bengali text-sm">গুরুত্বপূর্ণ হিসেবে পিন করুন</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_published}
                  onChange={(e) => setForm((f) => ({ ...f, is_published: e.target.checked }))}
                  className="rounded"
                />
                <span className="bengali text-sm">প্রকাশ করুন</span>
              </label>
            </div>
            <div className="flex gap-3">
              <button type="submit" disabled={submitting} className="btn-primary">
                <span className="bengali">
                  {submitting ? 'সংরক্ষণ হচ্ছে...' : editingId ? 'আপডেট করুন' : 'নোটিশ তৈরি করুন'}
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
          {notices.map((notice) => (
            <div key={notice.id} className={`card hover:shadow-sm transition-all ${notice.is_pinned ? 'border-brand-red/30' : ''}`}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    {notice.is_pinned && <span className="text-brand-red text-xs font-semibold">📌 পিন</span>}
                    <span className="badge-cream bengali text-xs">
                      {categories.find((c) => c.value === notice.category)?.label || notice.category}
                    </span>
                    {!notice.is_published && (
                      <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full font-semibold">
                        খসড়া (Unpublished)
                      </span>
                    )}
                  </div>
                  <h3 className="bengali font-bold text-brand-dark">{notice.title}</h3>
                  <p className="bengali text-brand-dark/60 text-sm mt-1 line-clamp-2">{notice.content}</p>
                  <p className="text-xs text-brand-dark/45 mt-2">
                    তারিখ: {new Date(notice.notice_date || notice.created_at).toLocaleDateString('bn-BD')}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    onClick={() => togglePin(notice.id, notice.is_pinned)}
                    className={`p-1.5 rounded-lg transition-colors ${
                      notice.is_pinned
                        ? 'bg-brand-red/10 text-brand-red'
                        : 'bg-cream-100 text-brand-dark/50 hover:text-brand-red hover:bg-brand-red/10'
                    }`}
                    title={notice.is_pinned ? 'আনপিন' : 'পিন'}
                  >
                    <Pin size={15} />
                  </button>
                  <button
                    onClick={() => togglePublish(notice.id, notice.is_published)}
                    className={`p-1.5 rounded-lg transition-colors ${
                      notice.is_published ? 'bg-green-50 text-green-600' : 'bg-cream-100 text-brand-dark/50'
                    }`}
                    title={notice.is_published ? 'অপ্রকাশ করুন' : 'প্রকাশ করুন'}
                  >
                    {notice.is_published ? <Eye size={15} /> : <EyeOff size={15} />}
                  </button>
                  <button
                    onClick={() => startEdit(notice)}
                    className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors"
                    title="সম্পাদনা"
                  >
                    <Edit3 size={15} />
                  </button>
                  <button
                    onClick={() => setConfirmDelete(notice)}
                    className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                    title="মুছুন"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </div>
          ))}
          {notices.length === 0 && (
            <div className="text-center py-16 card">
              <Bell size={40} className="mx-auto text-brand-dark/20 mb-3" />
              <p className="bengali text-brand-dark/50">কোনো নোটিশ নেই</p>
            </div>
          )}
        </div>
      )}
    </AdminLayout>
  )
}
