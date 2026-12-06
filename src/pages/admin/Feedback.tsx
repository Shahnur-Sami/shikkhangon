import { useEffect, useState, useMemo } from 'react'
import { Star, MessageSquare, CheckCircle, Trash2, Search, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { logSupabaseError } from '../../lib/supabaseError'
import AdminLayout from './AdminLayout'
import ConfirmModal from '../../components/ConfirmModal'
import toast from 'react-hot-toast'
import { formatDistanceToNow } from 'date-fns'
import type { StudentFeedback } from '../../types/database'

const categoryLabels: Record<string, string> = {
  teaching_quality: 'শিক্ষার মান',
  study_materials: 'স্টাডি ম্যাটেরিয়াল',
  class_environment: 'ক্লাসের পরিবেশ',
  subject_difficulty: 'বিষয়ের কঠিনত্ব',
  suggestions: 'পরামর্শ',
  general: 'সাধারণ',
}

export default function AdminFeedback() {
  const [feedbacks, setFeedbacks] = useState<StudentFeedback[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterCategory, setFilterCategory] = useState('')
  const [filterReviewed, setFilterReviewed] = useState('')
  const [filterRating, setFilterRating] = useState('')

  const [reviewTarget, setReviewTarget] = useState<StudentFeedback | null>(null)
  const [adminResponse, setAdminResponse] = useState('')
  const [savingReview, setSavingReview] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<StudentFeedback | null>(null)

  const fetchFeedbacks = async () => {
    try {
      let query = supabase
        .from('student_feedback')
        .select('*, student:profiles(full_name, student_id)')
        .order('created_at', { ascending: false })
      if (filterCategory) query = query.eq('category', filterCategory)
      if (filterReviewed === 'reviewed') query = query.eq('is_reviewed', true)
      if (filterReviewed === 'pending') query = query.eq('is_reviewed', false)
      if (filterRating) query = query.eq('rating', Number(filterRating))
      const { data, error } = await query
      if (error) throw error
      setFeedbacks((data as StudentFeedback[]) || [])
    } catch (err) {
      toast.error(logSupabaseError('AdminFeedback.fetchFeedbacks', err, 'ফিডব্যাক লোড করতে সমস্যা হয়েছে'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchFeedbacks()
  }, [filterCategory, filterReviewed, filterRating])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return feedbacks
    return feedbacks.filter(
      (fb) =>
        fb.message?.toLowerCase().includes(q) ||
        (!fb.is_anonymous && fb.student?.full_name?.toLowerCase().includes(q)) ||
        (!fb.is_anonymous && fb.student?.student_id?.toLowerCase().includes(q))
    )
  }, [feedbacks, search])

  const openReviewModal = (fb: StudentFeedback) => {
    setReviewTarget(fb)
    setAdminResponse(fb.admin_response || '')
  }

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!reviewTarget) return
    setSavingReview(true)
    try {
      const { error } = await supabase
        .from('student_feedback')
        .update({
          is_reviewed: true,
          admin_response: adminResponse.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', reviewTarget.id)
      if (error) throw error
      toast.success('ফিডব্যাক পর্যালোচনা সংরক্ষিত হয়েছে')
      setReviewTarget(null)
      await fetchFeedbacks()
    } catch (err) {
      toast.error(logSupabaseError('AdminFeedback.handleReviewSubmit', err, 'সংরক্ষণ করতে সমস্যা হয়েছে'))
    } finally {
      setSavingReview(false)
    }
  }

  const approvePublic = async (id: string, current: boolean) => {
    const { error } = await supabase
      .from('student_feedback')
      .update({ is_approved_public: !current })
      .eq('id', id)
    if (error) {
      toast.error(logSupabaseError('AdminFeedback.approvePublic', error, 'আপডেট করা যায়নি'))
      return
    }
    toast.success(!current ? 'পাবলিক টেস্টিমোনিয়ালে যোগ করা হয়েছে' : 'সরিয়ে নেওয়া হয়েছে')
    await fetchFeedbacks()
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    const { error } = await supabase.from('student_feedback').delete().eq('id', confirmDelete.id)
    if (error) {
      toast.error(logSupabaseError('AdminFeedback.handleDelete', error, 'মুছে ফেলতে সমস্যা হয়েছে'))
    } else {
      toast.success('ফিডব্যাক মুছে দেওয়া হয়েছে')
      await fetchFeedbacks()
    }
    setConfirmDelete(null)
  }

  return (
    <AdminLayout title="ফিডব্যাক ব্যবস্থাপনা">
      <ConfirmModal
        open={Boolean(confirmDelete)}
        title="ফিডব্যাক মুছুন"
        description="আপনি কি নিশ্চিতভাবে এই অপ্রয়োজনীয়/অনুপযুক্ত ফিডব্যাকটি মুছে ফেলতে চান?"
        confirmLabel="মুছে ফেলুন"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={handleDelete}
      />

      {/* Review & Reply Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-dark/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-5 border-b border-cream-200 flex items-center justify-between">
              <h3 className="bengali font-bold text-brand-dark text-lg">ফিডব্যাক পর্যালোচনা ও উত্তর</h3>
              <button onClick={() => setReviewTarget(null)} className="p-1.5 rounded-lg hover:bg-cream-100">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleReviewSubmit} className="p-5 space-y-4">
              <div className="p-3 bg-cream-50 rounded-xl border border-cream-200">
                <p className="bengali text-sm text-brand-dark">{reviewTarget.message}</p>
              </div>
              <div>
                <label className="label bengali">শিক্ষার্থীর জন্য ব্যক্তিগত উত্তর (ঐচ্ছিক)</label>
                <textarea
                  value={adminResponse}
                  onChange={(e) => setAdminResponse(e.target.value)}
                  rows={4}
                  className="input-field bengali resize-none"
                  placeholder="আপনার উত্তর বা পদক্ষেপ লিখুন..."
                />
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setReviewTarget(null)} className="btn-outline py-2 px-4 text-sm bengali">
                  বাতিল
                </button>
                <button type="submit" disabled={savingReview} className="btn-primary py-2 px-5 text-sm">
                  <CheckCircle size={15} />
                  <span className="bengali">{savingReview ? 'সংরক্ষণ...' : 'সংরক্ষণ করুন'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-dark/40" />
          <input
            type="text"
            placeholder="মন্তব্য বা নাম খুঁজুন..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field pl-9 bengali"
          />
        </div>
        <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} className="input-field bengali">
          <option value="">সকল বিভাগ</option>
          {Object.entries(categoryLabels).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select value={filterRating} onChange={(e) => setFilterRating(e.target.value)} className="input-field bengali">
          <option value="">সকল রেটিং</option>
          <option value="5">৫ স্টার</option>
          <option value="4">৪ স্টার</option>
          <option value="3">৩ স্টার</option>
          <option value="2">২ স্টার</option>
          <option value="1">১ স্টার</option>
        </select>
        <select value={filterReviewed} onChange={(e) => setFilterReviewed(e.target.value)} className="input-field bengali">
          <option value="">সকল অবস্থা</option>
          <option value="pending">পেন্ডিং</option>
          <option value="reviewed">পর্যালোচিত</option>
        </select>
      </div>

      {loading ? (
        <div className="text-center py-16 bengali text-brand-dark/40">লোড হচ্ছে...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 card">
          <MessageSquare size={40} className="mx-auto text-brand-dark/20 mb-3" />
          <p className="bengali text-brand-dark/50">কোনো ফিডব্যাক নেই</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((fb) => (
            <div key={fb.id} className={`card hover:shadow-sm transition-all ${!fb.is_reviewed ? 'border-amber-200' : ''}`}>
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 flex-wrap mb-2">
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          size={14}
                          className={s <= fb.rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'}
                        />
                      ))}
                    </div>
                    <span className="badge-cream bengali text-xs">{categoryLabels[fb.category] || fb.category}</span>
                    {fb.is_anonymous ? (
                      <span className="text-xs text-gray-500 bengali">বেনামি</span>
                    ) : (
                      <span className="bengali text-xs text-brand-dark/65">
                        {fb.student?.full_name || 'Student'} · {fb.student?.student_id || ''}
                      </span>
                    )}
                    {!fb.is_reviewed ? (
                      <span className="w-2 h-2 rounded-full bg-amber-500 flex-shrink-0" title="পেন্ডিং" />
                    ) : (
                      <span className="text-xs text-green-600 font-semibold bengali">✓ পর্যালোচিত</span>
                    )}
                  </div>
                  <p className="bengali text-brand-dark text-sm leading-relaxed">{fb.message}</p>
                  {fb.admin_response && (
                    <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                      <p className="text-xs text-blue-700 font-semibold mb-1 bengali">আপনার উত্তর:</p>
                      <p className="bengali text-blue-700 text-sm">{fb.admin_response}</p>
                    </div>
                  )}
                  <p className="text-xs text-brand-dark/40 mt-2">
                    {formatDistanceToNow(new Date(fb.created_at), { addSuffix: true })}
                  </p>
                </div>

                <div className="flex flex-col gap-2 flex-shrink-0">
                  <button
                    onClick={() => openReviewModal(fb)}
                    className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-green-50 text-green-700 rounded-lg text-xs font-semibold hover:bg-green-100 transition-colors bengali"
                  >
                    <CheckCircle size={13} /> {fb.is_reviewed ? 'উত্তর সম্পাদনা' : 'পর্যালোচনা করুন'}
                  </button>
                  <button
                    onClick={() => approvePublic(fb.id, fb.is_approved_public)}
                    className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors bengali ${
                      fb.is_approved_public ? 'bg-purple-100 text-purple-700' : 'bg-cream-100 text-brand-dark/60 hover:bg-cream-200'
                    }`}
                  >
                    {fb.is_approved_public ? '✓ পাবলিক' : 'পাবলিক করুন'}
                  </button>
                  <button
                    onClick={() => setConfirmDelete(fb)}
                    className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-red-50 text-red-600 rounded-lg text-xs font-semibold hover:bg-red-100 transition-colors bengali"
                  >
                    <Trash2 size={13} /> মুছুন
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </AdminLayout>
  )
}
