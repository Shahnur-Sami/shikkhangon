import { useEffect, useState, useMemo } from 'react'
import { Bell, Pin, Search, X, AlertCircle, Check } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import StudentLayout from './StudentLayout'
import type { Notice } from '../../types/database'
import { formatDistanceToNow } from 'date-fns'
import toast from 'react-hot-toast'

const categoryLabels: Record<string, { label: string; color: string }> = {
  general: { label: 'সাধারণ', color: 'bg-blue-100 text-blue-700' },
  examination: { label: 'পরীক্ষা', color: 'bg-red-100 text-red-700' },
  class_schedule: { label: 'ক্লাস শিডিউল', color: 'bg-green-100 text-green-700' },
  holiday: { label: 'ছুটি', color: 'bg-orange-100 text-orange-700' },
  admission: { label: 'ভর্তি', color: 'bg-purple-100 text-purple-700' },
  results: { label: 'ফলাফল', color: 'bg-yellow-100 text-yellow-700' },
  important: { label: 'গুরুত্বপূর্ণ', color: 'bg-brand-red/10 text-brand-red' },
}

export default function StudentNotices() {
  const { user, profile } = useAuth()
  const [notices, setNotices] = useState<Notice[]>([])
  const [readIds, setReadIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [filterCategory, setFilterCategory] = useState('')
  const [search, setSearch] = useState('')
  const [selectedNotice, setSelectedNotice] = useState<Notice | null>(null)

  useEffect(() => {
    const fetchNotices = async () => {
      try {
        const [noticesRes, readsRes] = await Promise.all([
          supabase
            .from('notices')
            .select('*')
            .eq('is_published', true)
            .order('is_pinned', { ascending: false })
            .order('created_at', { ascending: false }),
          user
            ? supabase.from('notice_reads').select('notice_id').eq('student_id', user.id)
            : Promise.resolve({ data: [] as { notice_id: string }[] }),
        ])
        setNotices((noticesRes.data as Notice[]) || [])
        setReadIds(new Set(((readsRes.data as { notice_id: string }[]) || []).map((r) => r.notice_id)))
      } catch (err) {
        console.error('Error fetching notices:', err)
        toast.error('নোটিশ লোড করতে সমস্যা হয়েছে।')
      } finally {
        setLoading(false)
      }
    }
    fetchNotices()
  }, [user])

  const openNotice = async (notice: Notice) => {
    setSelectedNotice(notice)
    if (user && !readIds.has(notice.id)) {
      setReadIds((prev) => new Set(prev).add(notice.id))
      await supabase
        .from('notice_reads')
        .upsert({ notice_id: notice.id, student_id: user.id }, { onConflict: 'notice_id,student_id' })
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return notices.filter((n) => {
      const matchCat = !filterCategory || n.category === filterCategory
      const matchSearch =
        !q || n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
      return matchCat && matchSearch
    })
  }, [notices, filterCategory, search])

  return (
    <StudentLayout title="নোটিশ বোর্ড" titleEn="Notice Board">
      {selectedNotice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-dark/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-5 border-b border-cream-200 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap mb-1.5">
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full font-semibold bengali ${
                      (categoryLabels[selectedNotice.category] || { color: 'bg-gray-100 text-gray-700' }).color
                    }`}
                  >
                    {(categoryLabels[selectedNotice.category] || { label: selectedNotice.category }).label}
                  </span>
                  {selectedNotice.is_pinned && (
                    <span className="inline-flex items-center gap-1 text-xs text-brand-red font-semibold">
                      <Pin size={12} /> পিন করা
                    </span>
                  )}
                </div>
                <h2 className="bengali text-xl font-bold text-brand-dark">{selectedNotice.title}</h2>
                <p className="text-xs text-brand-dark/50 mt-1">
                  প্রকাশের তারিখ:{' '}
                  {new Date(selectedNotice.notice_date || selectedNotice.created_at).toLocaleDateString('bn-BD')}
                </p>
              </div>
              <button
                onClick={() => setSelectedNotice(null)}
                className="p-1.5 rounded-lg hover:bg-cream-100 text-brand-dark"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">
              <div className="bengali text-brand-dark/80 text-sm sm:text-base leading-relaxed whitespace-pre-wrap">
                {selectedNotice.content}
              </div>
            </div>
            <div className="px-5 py-3 bg-cream-50 border-t border-cream-200 flex justify-end">
              <button onClick={() => setSelectedNotice(null)} className="btn-secondary py-2 px-5 text-sm bengali">
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {profile?.account_status === 'pending' && (
        <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
          <AlertCircle size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
          <p className="bengali text-sm text-amber-800">
            আপনার অ্যাকাউন্ট অনুমোদনের অপেক্ষায় আছে। অনুমোদিত হলে প্রকাশিত নোটিশগুলো এখানে দেখতে পাবেন।
          </p>
        </div>
      )}

      <div className="space-y-3 mb-6">
        <div className="relative max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-dark/40" />
          <input
            type="text"
            placeholder="নোটিশ খুঁজুন..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field pl-9 bengali"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setFilterCategory('')}
            className={`px-3 py-1.5 rounded-full text-sm font-medium transition-all bengali ${
              !filterCategory ? 'bg-brand-dark text-white' : 'bg-white border border-cream-200 text-brand-dark hover:bg-cream-100'
            }`}
          >
            সব ({notices.length})
          </button>
          {Object.entries(categoryLabels).map(([k, v]) => (
            <button
              key={k}
              onClick={() => setFilterCategory(k)}
              className={`px-3 py-1.5 rounded-full text-sm font-medium transition-all bengali ${
                filterCategory === k
                  ? 'bg-brand-red text-white'
                  : 'bg-white border border-cream-200 text-brand-dark hover:bg-cream-100'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="text-center py-16 bengali text-brand-dark/40">লোড হচ্ছে...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 card">
          <Bell size={40} className="mx-auto text-brand-dark/20 mb-3" />
          <p className="bengali text-brand-dark/50">কোনো নোটিশ নেই</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((notice) => {
            const cat = categoryLabels[notice.category] || {
              label: notice.category,
              color: 'bg-gray-100 text-gray-700',
            }
            const isImportant = notice.is_pinned || notice.category === 'important'
            const isRead = readIds.has(notice.id)
            return (
              <div
                key={notice.id}
                onClick={() => openNotice(notice)}
                className={`card cursor-pointer hover:shadow-md transition-all duration-200 ${
                  isImportant ? 'border-l-4 border-l-brand-red border-brand-red/30 bg-red-50/20' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  {notice.is_pinned && <Pin size={16} className="text-brand-red flex-shrink-0 mt-1" />}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1.5">
                      <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold bengali ${cat.color}`}>
                        {cat.label}
                      </span>
                      {notice.is_pinned && (
                        <span className="text-xs text-brand-red font-semibold bengali">📌 গুরুত্বপূর্ণ পিন</span>
                      )}
                      {isRead ? (
                        <span className="inline-flex items-center gap-1 text-xs text-green-700 bg-green-50 px-2 py-0.5 rounded-full ml-auto bengali">
                          <Check size={11} /> পঠিত
                        </span>
                      ) : (
                        <span className="text-xs text-brand-red font-semibold bg-brand-red/10 px-2 py-0.5 rounded-full ml-auto bengali">
                          নতুন
                        </span>
                      )}
                    </div>
                    <h3 className="bengali font-bold text-brand-dark text-base">{notice.title}</h3>
                    <p className="bengali text-brand-dark/65 text-sm mt-1 line-clamp-2">{notice.content}</p>
                    <p className="text-xs text-brand-dark/45 mt-2 bengali">
                      {new Date(notice.notice_date || notice.created_at).toLocaleDateString('bn-BD')} ·{' '}
                      {formatDistanceToNow(new Date(notice.created_at), { addSuffix: true })} · বিস্তারিত পড়তে ক্লিক করুন
                    </p>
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
