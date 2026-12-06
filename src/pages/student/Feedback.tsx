import { useState, useEffect } from 'react'
import { Star, Send, MessageSquare } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { supabase } from '../../lib/supabase'
import StudentLayout from './StudentLayout'
import toast from 'react-hot-toast'
import { formatDistanceToNow } from 'date-fns'

const categories = [
  { value: 'teaching_quality', label: 'শিক্ষার মান' },
  { value: 'study_materials', label: 'স্টাডি ম্যাটেরিয়াল' },
  { value: 'class_environment', label: 'ক্লাসের পরিবেশ' },
  { value: 'subject_difficulty', label: 'বিষয়ের কঠিনত্ব' },
  { value: 'suggestions', label: 'পরামর্শ' },
  { value: 'general', label: 'সাধারণ' },
]

function StarRating({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hover, setHover] = useState(0)
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          onMouseEnter={() => setHover(star)}
          onMouseLeave={() => setHover(0)}
          onClick={() => onChange(star)}
          className="transition-transform hover:scale-110"
        >
          <Star
            size={28}
            className={`transition-colors ${star <= (hover || value) ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'}`}
          />
        </button>
      ))}
    </div>
  )
}

export default function StudentFeedback() {
  const { user } = useAuth()
  const [form, setForm] = useState({ category: 'teaching_quality', rating: 0, message: '', is_anonymous: false })
  const [myFeedbacks, setMyFeedbacks] = useState<any[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [loading, setLoading] = useState(true)

  const fetchFeedbacks = async () => {
    if (!user) return
    try {
      const { data, error } = await supabase
        .from('student_feedback')
        .select('*')
        .eq('student_id', user.id)
        .order('created_at', { ascending: false })
      if (error) throw error
      setMyFeedbacks(data || [])
    } catch (err) {
      console.error('Error loading feedback:', err)
      toast.error('ফিডব্যাক লোড করতে সমস্যা হয়েছে।')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchFeedbacks() }, [user])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) return
    if (form.rating === 0) { toast.error('রেটিং দিন'); return }
    if (!form.message.trim()) { toast.error('ফিডব্যাক লিখুন'); return }

    setSubmitting(true)
    try {
      const { error } = await supabase.from('student_feedback').insert([{
        student_id: user.id,
        category: form.category,
        rating: form.rating,
        message: form.message,
        is_anonymous: form.is_anonymous,
      }])
      if (error) throw error
      toast.success('ফিডব্যাক পাঠানো হয়েছে!')
      setForm({ category: 'teaching_quality', rating: 0, message: '', is_anonymous: false })
      await fetchFeedbacks()
    } catch (err) {
      toast.error('ফিডব্যাক পাঠাতে সমস্যা হয়েছে।')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <StudentLayout title="ফিডব্যাক" titleEn="Feedback">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Submit form */}
        <div className="card">
          <h3 className="bengali font-bold text-brand-dark text-lg mb-5">ফিডব্যাক দিন</h3>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label bengali">বিভাগ</label>
              <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="input-field bengali">
                {categories.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>

            <div>
              <label className="label bengali">রেটিং *</label>
              <StarRating value={form.rating} onChange={v => setForm(f => ({ ...f, rating: v }))} />
              {form.rating > 0 && (
                <p className="bengali text-sm text-brand-dark/50 mt-1">
                  {['', 'খুব খারাপ', 'খারাপ', 'ঠিক আছে', 'ভালো', 'চমৎকার'][form.rating]}
                </p>
              )}
            </div>

            <div>
              <label className="label bengali">আপনার ফিডব্যাক *</label>
              <textarea
                value={form.message}
                onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
                rows={4}
                className="input-field bengali resize-none"
                placeholder="আপনার মতামত লিখুন..."
                required
              />
            </div>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_anonymous}
                onChange={e => setForm(f => ({ ...f, is_anonymous: e.target.checked }))}
                className="w-4 h-4 text-brand-red rounded border-cream-300"
              />
              <span className="bengali text-brand-dark/70 text-sm">বেনামিতে পাঠান (নাম গোপন রাখুন)</span>
            </label>

            <button type="submit" disabled={submitting} className="btn-primary w-full justify-center">
              <Send size={16} />
              <span className="bengali">{submitting ? 'পাঠানো হচ্ছে...' : 'ফিডব্যাক পাঠান'}</span>
            </button>
          </form>
        </div>

        {/* My feedbacks */}
        <div className="card">
          <h3 className="bengali font-bold text-brand-dark text-lg mb-4">আমার ফিডব্যাক</h3>
          {loading ? (
            <div className="text-center py-8 bengali text-brand-dark/40">লোড হচ্ছে...</div>
          ) : myFeedbacks.length === 0 ? (
            <div className="text-center py-8">
              <MessageSquare size={32} className="mx-auto text-brand-dark/20 mb-2" />
              <p className="bengali text-brand-dark/50 text-sm">এখনো কোনো ফিডব্যাক দেননি</p>
            </div>
          ) : (
            <div className="space-y-3">
              {myFeedbacks.map((fb) => (
                <div key={fb.id} className="p-4 bg-cream-50 rounded-xl">
                  <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                    <div className="flex items-center gap-1">
                      {[1,2,3,4,5].map(s => (
                        <Star key={s} size={14} className={s <= fb.rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'} />
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      {fb.is_anonymous && <span className="badge-cream text-xs bengali">বেনামি</span>}
                      {fb.is_reviewed && <span className="text-xs text-green-600 font-semibold">✓ পর্যালোচনা হয়েছে</span>}
                    </div>
                  </div>
                  <p className="bengali text-brand-dark text-sm">{fb.message}</p>
                  {fb.admin_response && (
                    <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                      <p className="text-xs text-blue-700 font-semibold mb-1">শিক্ষকের উত্তর:</p>
                      <p className="bengali text-blue-700 text-sm">{fb.admin_response}</p>
                    </div>
                  )}
                  <p className="text-xs text-brand-dark/40 mt-2">
                    {formatDistanceToNow(new Date(fb.created_at), { addSuffix: true })}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </StudentLayout>
  )
}
