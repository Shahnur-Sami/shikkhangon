import { useEffect, useState } from 'react'
import { Phone, CheckCircle, ClipboardList, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { logSupabaseError } from '../../lib/supabaseError'
import AdminLayout from './AdminLayout'
import toast from 'react-hot-toast'
import { formatDistanceToNow } from 'date-fns'
import type { AdmissionInquiry } from '../../types/database'

export default function AdminInquiries() {
  const [inquiries, setInquiries] = useState<AdmissionInquiry[]>([])
  const [loading, setLoading] = useState(true)
  const [filterReviewed, setFilterReviewed] = useState('')
  const [reviewTarget, setReviewTarget] = useState<AdmissionInquiry | null>(null)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const fetchInquiries = async () => {
    try {
      let query = supabase.from('admission_inquiries').select('*').order('created_at', { ascending: false })
      if (filterReviewed === 'reviewed') query = query.eq('is_reviewed', true)
      if (filterReviewed === 'pending') query = query.eq('is_reviewed', false)
      const { data, error } = await query
      if (error) throw error
      setInquiries((data as AdmissionInquiry[]) || [])
    } catch (err) {
      toast.error(logSupabaseError('AdminInquiries.fetchInquiries', err, 'ভর্তি আবেদন লোড করতে সমস্যা হয়েছে'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchInquiries()
  }, [filterReviewed])

  const openReview = (inq: AdmissionInquiry) => {
    setReviewTarget(inq)
    setNotes(inq.admin_notes || '')
  }

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!reviewTarget) return
    setSaving(true)
    try {
      const { error } = await supabase
        .from('admission_inquiries')
        .update({
          is_reviewed: true,
          admin_notes: notes.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', reviewTarget.id)
      if (error) throw error
      toast.success('পর্যালোচনা সম্পন্ন')
      setReviewTarget(null)
      await fetchInquiries()
    } catch (err) {
      toast.error(logSupabaseError('AdminInquiries.handleSaveReview', err, 'সংরক্ষণ করতে সমস্যা হয়েছে'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <AdminLayout title="ভর্তি আবেদন">
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-dark/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-5 border-b border-cream-200 flex items-center justify-between">
              <h3 className="bengali font-bold text-brand-dark text-lg">ভর্তি আবেদন পর্যালোচনা</h3>
              <button onClick={() => setReviewTarget(null)} className="p-1.5 rounded-lg hover:bg-cream-100">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveReview} className="p-5 space-y-4">
              <div className="p-3 bg-cream-50 rounded-xl text-sm bengali space-y-1">
                <p className="font-bold text-brand-dark">{reviewTarget.student_name}</p>
                <p className="text-brand-dark/70">ফোন: {reviewTarget.phone}</p>
                {reviewTarget.message && <p className="text-brand-dark/70">বার্তা: {reviewTarget.message}</p>}
              </div>
              <div>
                <label className="label bengali">অভ্যন্তরীণ নোট (ঐচ্ছিক)</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  className="input-field bengali resize-none"
                  placeholder="যোগাযোগের বিবরণ বা নোট..."
                />
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setReviewTarget(null)} className="btn-outline py-2 px-4 text-sm bengali">
                  বাতিল
                </button>
                <button type="submit" disabled={saving} className="btn-primary py-2 px-5 text-sm">
                  <CheckCircle size={15} />
                  <span className="bengali">{saving ? 'সংরক্ষণ...' : 'সম্পন্ন করুন'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="flex gap-3 mb-5 flex-wrap items-center">
        <select value={filterReviewed} onChange={(e) => setFilterReviewed(e.target.value)} className="input-field sm:w-40 bengali">
          <option value="">সকল</option>
          <option value="pending">পেন্ডিং</option>
          <option value="reviewed">পর্যালোচিত</option>
        </select>
        <div className="flex gap-2">
          <span className="badge-dark bengali text-sm">মোট: {inquiries.length}</span>
          <span className="badge-red bengali text-sm">পেন্ডিং: {inquiries.filter((i) => !i.is_reviewed).length}</span>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-16 bengali text-brand-dark/40">লোড হচ্ছে...</div>
      ) : inquiries.length === 0 ? (
        <div className="text-center py-16 card">
          <ClipboardList size={40} className="mx-auto text-brand-dark/20 mb-3" />
          <p className="bengali text-brand-dark/50">কোনো আবেদন নেই</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-cream-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-cream-200">
                  <th className="table-header bengali">নাম</th>
                  <th className="table-header">ফোন</th>
                  <th className="table-header bengali">স্কুল</th>
                  <th className="table-header bengali">বিষয়</th>
                  <th className="table-header bengali">সময়</th>
                  <th className="table-header bengali">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody>
                {inquiries.map((inq) => (
                  <tr
                    key={inq.id}
                    className={`border-b border-cream-100 hover:bg-cream-50 transition-colors ${
                      !inq.is_reviewed ? 'bg-amber-50/30' : ''
                    }`}
                  >
                    <td className="table-cell">
                      <div className="flex items-center gap-2">
                        {!inq.is_reviewed && <span className="w-2 h-2 rounded-full bg-brand-red flex-shrink-0" />}
                        <div>
                          <p className="bengali font-semibold text-brand-dark text-sm">{inq.student_name}</p>
                          {inq.guardian_name && (
                            <p className="bengali text-xs text-brand-dark/50">অভিভাবক: {inq.guardian_name}</p>
                          )}
                          {inq.admin_notes && (
                            <p className="bengali text-xs text-blue-700 mt-0.5">নোট: {inq.admin_notes}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="table-cell">
                      <a href={`tel:${inq.phone}`} className="flex items-center gap-1 text-brand-red hover:underline text-sm font-medium">
                        <Phone size={13} /> {inq.phone}
                      </a>
                    </td>
                    <td className="table-cell bengali text-sm text-brand-dark/70">{inq.school || '—'}</td>
                    <td className="table-cell">
                      <div className="flex flex-wrap gap-1">
                        {(inq.subjects || []).map((s: string) => (
                          <span key={s} className="badge-cream bengali text-xs">
                            {s}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="table-cell text-xs text-brand-dark/50">
                      {formatDistanceToNow(new Date(inq.created_at), { addSuffix: true })}
                    </td>
                    <td className="table-cell">
                      {!inq.is_reviewed ? (
                        <button
                          onClick={() => openReview(inq)}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-green-50 text-green-700 rounded-lg text-xs font-semibold hover:bg-green-100 bengali"
                        >
                          <CheckCircle size={13} /> পর্যালোচনা
                        </button>
                      ) : (
                        <button
                          onClick={() => openReview(inq)}
                          className="text-xs text-green-600 font-semibold hover:underline bengali"
                        >
                          ✓ সম্পন্ন
                        </button>
                      )}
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
