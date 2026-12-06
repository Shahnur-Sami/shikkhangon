import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BookOpen, Bell, FileText, MessageSquare, Clock, AlertCircle,
  Users, User, CheckCircle2, XCircle, Pin, ArrowRight
} from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { supabase } from '../../lib/supabase'
import StudentLayout from './StudentLayout'
import type { Notice, Assignment, StudyMaterial, AssignmentSubmission } from '../../types/database'
import { formatDistanceToNow } from 'date-fns'

const noticeCategoryColors: Record<string, string> = {
  general: 'bg-blue-100 text-blue-700',
  examination: 'bg-red-100 text-red-700',
  class_schedule: 'bg-green-100 text-green-700',
  holiday: 'bg-orange-100 text-orange-700',
  admission: 'bg-purple-100 text-purple-700',
  results: 'bg-yellow-100 text-yellow-700',
  important: 'bg-brand-red/10 text-brand-red',
}

export default function StudentDashboard() {
  const { user, profile } = useAuth()
  const [notices, setNotices] = useState<Notice[]>([])
  const [materials, setMaterials] = useState<StudyMaterial[]>([])
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [submissionMap, setSubmissionMap] = useState<Record<string, AssignmentSubmission>>({})
  const [counts, setCounts] = useState({
    notices: 0,
    materials: 0,
    pendingAssignments: 0,
    submittedAssignments: 0,
    teachers: 0,
    feedbacks: 0,
  })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    const fetchData = async () => {
      try {
        let matQuery = supabase
          .from('study_materials')
          .select('*, subject:subjects(name_bn, name_en)')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(5)

        let asgQuery = supabase
          .from('assignments')
          .select('*, subject:subjects(name_bn, name_en)')
          .eq('is_published', true)
          .order('created_at', { ascending: false })

        if (profile?.class_name) {
          matQuery = matQuery.or(`class_name.eq.${profile.class_name},class_name.is.null`)
          asgQuery = asgQuery.or(`class_name.eq.${profile.class_name},class_name.is.null`)
        }

        const [n, m, a, subs, teachersRes, fbRes] = await Promise.all([
          supabase
            .from('notices')
            .select('*')
            .eq('is_published', true)
            .order('is_pinned', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(5),
          matQuery,
          asgQuery,
          supabase.from('assignment_submissions').select('*').eq('student_id', user.id),
          supabase.from('teachers').select('id', { count: 'exact', head: true }).eq('is_active', true),
          supabase.from('student_feedback').select('id', { count: 'exact', head: true }).eq('student_id', user.id),
        ])

        const noticeList = (n.data as Notice[]) || []
        const matList = (m.data as StudyMaterial[]) || []
        const asgList = (a.data as Assignment[]) || []
        const subList = (subs.data as AssignmentSubmission[]) || []

        const map: Record<string, AssignmentSubmission> = {}
        subList.forEach((s) => {
          map[s.assignment_id] = s
        })

        const pendingCount = asgList.filter((item) => !map[item.id]).length

        setNotices(noticeList)
        setMaterials(matList)
        setAssignments(asgList)
        setSubmissionMap(map)
        setCounts({
          notices: noticeList.length,
          materials: matList.length,
          pendingAssignments: pendingCount,
          submittedAssignments: subList.length,
          teachers: teachersRes.count || 0,
          feedbacks: fbRes.count || 0,
        })
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [user, profile?.class_name])

  const greeting = () => {
    const h = new Date().getHours()
    if (h < 12) return 'শুভ সকাল'
    if (h < 17) return 'শুভ বিকেল'
    return 'শুভ সন্ধ্যা'
  }

  const isDeadlinePassed = (deadline: string | null) => {
    if (!deadline) return false
    return new Date(deadline) < new Date()
  }

  const pendingAssignments = assignments.filter((a) => !submissionMap[a.id])

  return (
    <StudentLayout title="ড্যাশবোর্ড" titleEn="Dashboard">
      {/* Welcome & Student Profile Snapshot */}
      <div className="bg-brand-dark text-white rounded-2xl p-6 mb-6 relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-10"
          style={{ backgroundImage: 'radial-gradient(circle at 80% 50%, #C83B22 0%, transparent 60%)' }}
        />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {profile?.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.full_name || 'Student'}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover border-2 border-white/20 flex-shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-brand-red flex items-center justify-center text-white font-bold text-2xl flex-shrink-0">
                {profile?.full_name?.charAt(0) || 'S'}
              </div>
            )}
            <div>
              <p className="bengali text-cream-300 text-sm mb-0.5">{greeting()},</p>
              <h2 className="bengali text-2xl font-bold">{profile?.full_name || 'Student'}</h2>
              <div className="flex flex-wrap gap-2 mt-2">
                {profile?.student_id && (
                  <span className="bg-white/10 text-xs px-3 py-1 rounded-full font-mono text-white">
                    {profile.student_id}
                  </span>
                )}
                {profile?.class_name && (
                  <span className="bg-white/10 text-xs px-3 py-1 rounded-full bengali">
                    শ্রেণী: {profile.class_name}
                  </span>
                )}
                {profile?.batch && (
                  <span className="bg-white/10 text-xs px-3 py-1 rounded-full bengali">
                    ব্যাচ: {profile.batch}
                  </span>
                )}
                <span
                  className={`text-xs px-3 py-1 rounded-full ${
                    profile?.account_status === 'active'
                      ? 'bg-green-500/20 text-green-300'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {profile?.account_status === 'active' ? '✓ Active' : '⏳ Pending Approval'}
                </span>
              </div>
            </div>
          </div>

          <Link
            to="/student/profile"
            className="inline-flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-sm font-medium transition-colors self-start sm:self-center bengali"
          >
            <User size={15} />
            প্রোফাইল দেখুন
          </Link>
        </div>
      </div>

      {/* Pending Approval Alert */}
      {profile?.account_status === 'pending' && (
        <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
          <AlertCircle size={20} className="text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-amber-800 bengali">অ্যাকাউন্ট অনুমোদন বাকি (Pending Approval)</p>
            <p className="text-amber-700 text-sm bengali mt-0.5">
              নিরাপত্তার জন্য স্টাডি ম্যাটেরিয়াল, নোটিশ ও অ্যাসাইনমেন্ট দেখতে আপনার অ্যাকাউন্ট অ্যাডমিন দ্বারা অনুমোদিত হতে হবে। অনুমোদনের জন্য যোগাযোগ করুন।
            </p>
            <a
              href="tel:01979615751"
              className="mt-2 inline-flex items-center gap-1 text-amber-800 font-semibold text-sm hover:underline"
            >
              📞 01979-615751
            </a>
          </div>
        </div>
      )}

      {/* Quick Navigation & Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
        {[
          { icon: Bell, label: 'নোটিশ', count: counts.notices, to: '/student/notices', color: 'text-blue-600 bg-blue-50' },
          { icon: BookOpen, label: 'ম্যাটেরিয়াল', count: counts.materials, to: '/student/materials', color: 'text-green-600 bg-green-50' },
          { icon: FileText, label: 'বাকি অ্যাসাইনমেন্ট', count: counts.pendingAssignments, to: '/student/assignments', color: 'text-brand-red bg-brand-red/10' },
          { icon: CheckCircle2, label: 'জমাকৃত কাজ', count: counts.submittedAssignments, to: '/student/assignments', color: 'text-emerald-600 bg-emerald-50' },
          { icon: Users, label: 'শিক্ষকমণ্ডলী', count: counts.teachers, to: '/student/teachers', color: 'text-indigo-600 bg-indigo-50' },
          { icon: MessageSquare, label: 'আমার ফিডব্যাক', count: counts.feedbacks, to: '/student/feedback', color: 'text-purple-600 bg-purple-50' },
        ].map((item) => (
          <Link
            key={item.label}
            to={item.to}
            className="card p-4 hover:shadow-md transition-all duration-200 hover:-translate-y-0.5"
          >
            <div className={`w-9 h-9 rounded-lg ${item.color} flex items-center justify-center mb-2.5`}>
              <item.icon size={18} />
            </div>
            <div className="text-xl font-bold text-brand-dark">{loading ? '—' : item.count}</div>
            <div className="bengali text-brand-dark/65 text-xs mt-0.5">{item.label}</div>
          </Link>
        ))}
      </div>

      {/* Main Content Grid */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Latest Notices */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="bengali font-bold text-brand-dark">সর্বশেষ নোটিশ</h3>
            <Link to="/student/notices" className="text-brand-red text-xs hover:underline bengali inline-flex items-center gap-1">
              সব দেখুন <ArrowRight size={12} />
            </Link>
          </div>
          {loading ? (
            <div className="text-center py-8 text-brand-dark/40 bengali text-sm">লোড হচ্ছে...</div>
          ) : notices.length === 0 ? (
            <div className="text-center py-8 text-brand-dark/40 bengali text-sm">কোনো নোটিশ নেই</div>
          ) : (
            <div className="space-y-3">
              {notices.map((notice) => (
                <Link
                  key={notice.id}
                  to="/student/notices"
                  className={`block p-3 rounded-xl border transition-colors ${
                    notice.is_pinned || notice.category === 'important'
                      ? 'border-brand-red/30 bg-red-50/40 hover:bg-red-50/70'
                      : 'border-cream-100 hover:bg-cream-50'
                  }`}
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    {notice.is_pinned && (
                      <span className="inline-flex items-center gap-1 text-xs text-brand-red font-semibold">
                        <Pin size={11} /> পিন
                      </span>
                    )}
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        noticeCategoryColors[notice.category] || 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {notice.category}
                    </span>
                    <span className="text-xs text-brand-dark/40 ml-auto">
                      {formatDistanceToNow(new Date(notice.created_at), { addSuffix: true })}
                    </span>
                  </div>
                  <p className="bengali font-semibold text-brand-dark text-sm mt-1.5">{notice.title}</p>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Recently Uploaded Materials */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="bengali font-bold text-brand-dark">সাম্প্রতিক স্টাডি ম্যাটেরিয়াল</h3>
            <Link to="/student/materials" className="text-brand-red text-xs hover:underline bengali inline-flex items-center gap-1">
              সব দেখুন <ArrowRight size={12} />
            </Link>
          </div>
          {loading ? (
            <div className="text-center py-8 text-brand-dark/40 bengali text-sm">লোড হচ্ছে...</div>
          ) : materials.length === 0 ? (
            <div className="text-center py-8 text-brand-dark/40 bengali text-sm">কোনো ম্যাটেরিয়াল নেই</div>
          ) : (
            <div className="space-y-3">
              {materials.map((m) => (
                <Link
                  key={m.id}
                  to="/student/materials"
                  className="flex items-center gap-3 p-3 rounded-xl border border-cream-100 hover:bg-cream-50 transition-colors"
                >
                  <div className="w-9 h-9 bg-brand-red/10 rounded-lg flex items-center justify-center flex-shrink-0">
                    <BookOpen size={16} className="text-brand-red" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="bengali font-semibold text-brand-dark text-sm truncate">{m.title}</p>
                    <p className="bengali text-xs text-brand-dark/50 truncate">
                      {m.subject?.name_bn || 'General'}
                      {m.chapter ? ` · ${m.chapter}` : ''}
                      {m.class_name ? ` · শ্রেণী ${m.class_name}` : ''}
                    </p>
                  </div>
                  <span className="text-xs text-brand-dark/40 flex-shrink-0">
                    {formatDistanceToNow(new Date(m.created_at), { addSuffix: true })}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Pending Assignments & Submission Status */}
        <div className="card lg:col-span-2">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <div>
              <h3 className="bengali font-bold text-brand-dark">অ্যাসাইনমেন্ট ও জমার অবস্থা</h3>
              <p className="bengali text-xs text-brand-dark/50">
                মোট {assignments.length}টি অ্যাসাইনমেন্ট · বাকি {pendingAssignments.length}টি
              </p>
            </div>
            <Link to="/student/assignments" className="text-brand-red text-xs hover:underline bengali inline-flex items-center gap-1">
              সব অ্যাসাইনমেন্ট দেখুন <ArrowRight size={12} />
            </Link>
          </div>

          {loading ? (
            <div className="text-center py-8 text-brand-dark/40 bengali text-sm">লোড হচ্ছে...</div>
          ) : assignments.length === 0 ? (
            <div className="text-center py-8 text-brand-dark/40 bengali text-sm">কোনো অ্যাসাইনমেন্ট নেই</div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {assignments.slice(0, 6).map((a) => {
                const sub = submissionMap[a.id]
                const passed = isDeadlinePassed(a.deadline)
                return (
                  <Link
                    key={a.id}
                    to="/student/assignments"
                    className="p-4 rounded-xl border border-cream-200 hover:border-brand-red/30 hover:shadow-sm transition-all block"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="bengali font-semibold text-brand-dark truncate">{a.title}</p>
                        <p className="bengali text-xs text-brand-dark/50 mt-0.5">
                          {a.subject?.name_bn || 'General'}
                          {a.class_name ? ` · শ্রেণী ${a.class_name}` : ''}
                        </p>
                      </div>
                      {sub ? (
                        <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-green-50 text-green-700 font-semibold flex-shrink-0 bengali">
                          <CheckCircle2 size={12} />
                          {sub.is_reviewed ? 'মূল্যায়িত' : sub.is_late ? 'দেরিতে জমা' : 'জমাকৃত'}
                        </span>
                      ) : passed ? (
                        <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-red-50 text-red-600 font-semibold flex-shrink-0 bengali">
                          <XCircle size={12} /> সময় শেষ
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-semibold flex-shrink-0 bengali">
                          <Clock size={12} /> জমা বাকি
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-2 text-xs text-brand-dark/50">
                      {a.deadline ? (
                        <span>ডেডলাইন: {new Date(a.deadline).toLocaleDateString('bn-BD')}</span>
                      ) : (
                        <span>কোনো ডেডলাইন নেই</span>
                      )}
                      {sub?.is_reviewed && sub.feedback_released !== false && sub.marks !== null && sub.marks !== undefined && (
                        <span className="font-semibold text-brand-red">
                          নম্বর: {sub.marks}/{sub.max_marks ?? a.max_marks ?? 100}
                        </span>
                      )}
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </StudentLayout>
  )
}
