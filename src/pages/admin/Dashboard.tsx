import { useEffect, useState } from 'react'
import {
  Users, BookOpen, Bell, FileText, MessageSquare, ClipboardList,
  CheckSquare, User, Star
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { logSupabaseError } from '../../lib/supabaseError'
import AdminLayout from './AdminLayout'
import { Link } from 'react-router-dom'
import { formatDistanceToNow } from 'date-fns'

export default function AdminDashboard() {
  const [stats, setStats] = useState({
    students: 0,
    activeStudents: 0,
    teachers: 0,
    materials: 0,
    notices: 0,
    assignments: 0,
    totalSubmissions: 0,
    pendingSubmissions: 0,
    inquiries: 0,
    feedbackPending: 0,
  })
  const [loading, setLoading] = useState(true)
  const [queryError, setQueryError] = useState<string | null>(null)
  const [recentStudents, setRecentStudents] = useState<any[]>([])
  const [recentSubmissions, setRecentSubmissions] = useState<any[]>([])
  const [recentFeedback, setRecentFeedback] = useState<any[]>([])
  const [recentInquiries, setRecentInquiries] = useState<any[]>([])

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const results = await Promise.all([
          supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student'),
          supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student').eq('account_status', 'active'),
          supabase.from('teachers').select('id', { count: 'exact', head: true }),
          supabase.from('study_materials').select('id', { count: 'exact', head: true }).eq('is_active', true),
          supabase.from('notices').select('id', { count: 'exact', head: true }).eq('is_published', true),
          supabase.from('assignments').select('id', { count: 'exact', head: true }),
          supabase.from('assignment_submissions').select('id', { count: 'exact', head: true }),
          supabase.from('assignment_submissions').select('id', { count: 'exact', head: true }).eq('is_reviewed', false),
          supabase.from('admission_inquiries').select('id', { count: 'exact', head: true }).eq('is_reviewed', false),
          supabase.from('student_feedback').select('id', { count: 'exact', head: true }).eq('is_reviewed', false),
          supabase.from('profiles').select('id, full_name, student_id, email, account_status, created_at').eq('role', 'student').order('created_at', { ascending: false }).limit(5),
          supabase.from('assignment_submissions').select('id, file_name, submitted_at, is_reviewed, student:profiles(full_name, student_id), assignment:assignments(title)').order('submitted_at', { ascending: false }).limit(5),
          supabase.from('student_feedback').select('id, rating, message, is_anonymous, is_reviewed, created_at, student:profiles(full_name, student_id)').order('created_at', { ascending: false }).limit(5),
          supabase.from('admission_inquiries').select('*').order('created_at', { ascending: false }).limit(5),
        ])

        const firstError = results.find((r) => r.error)?.error
        if (firstError) {
          const msg = logSupabaseError('AdminDashboard.fetchStats', firstError, 'ড্যাশবোর্ডের কিছু তথ্য লোড করতে সমস্যা হয়েছে')
          setQueryError(msg)
        }

        const [
          st, ast, tch, mat, not, asg, totSub, pendSub, inq, fb,
          recSt, recSub, recFb, recInq,
        ] = results

        setStats({
          students: st.count || 0,
          activeStudents: ast.count || 0,
          teachers: tch.count || 0,
          materials: mat.count || 0,
          notices: not.count || 0,
          assignments: asg.count || 0,
          totalSubmissions: totSub.count || 0,
          pendingSubmissions: pendSub.count || 0,
          inquiries: inq.count || 0,
          feedbackPending: fb.count || 0,
        })
        setRecentStudents(recSt.data || [])
        setRecentSubmissions(recSub.data || [])
        setRecentFeedback(recFb.data || [])
        setRecentInquiries(recInq.data || [])
      } catch (err) {
        const msg = logSupabaseError('AdminDashboard.fetchStats', err, 'ড্যাশবোর্ড লোড করতে সমস্যা হয়েছে')
        setQueryError(msg)
      } finally {
        setLoading(false)
      }
    }
    fetchStats()
  }, [])

  const statCards = [
    { icon: Users, label: 'মোট শিক্ষার্থী', value: stats.students, sub: `${stats.activeStudents} সক্রিয়`, to: '/admin/students', color: 'text-blue-600 bg-blue-50' },
    { icon: User, label: 'মোট শিক্ষক', value: stats.teachers, to: '/admin/teachers', color: 'text-indigo-600 bg-indigo-50' },
    { icon: Bell, label: 'প্রকাশিত নোটিশ', value: stats.notices, to: '/admin/notices', color: 'text-purple-600 bg-purple-50' },
    { icon: BookOpen, label: 'স্টাডি ম্যাটেরিয়াল', value: stats.materials, to: '/admin/materials', color: 'text-green-600 bg-green-50' },
    { icon: FileText, label: 'মোট অ্যাসাইনমেন্ট', value: stats.assignments, to: '/admin/assignments', color: 'text-orange-600 bg-orange-50' },
    { icon: CheckSquare, label: 'মোট সাবমিশন', value: stats.totalSubmissions, sub: `${stats.pendingSubmissions} পেন্ডিং`, to: '/admin/submissions', color: 'text-brand-red bg-brand-red/10' },
    { icon: MessageSquare, label: 'পেন্ডিং ফিডব্যাক', value: stats.feedbackPending, to: '/admin/feedback', color: 'text-pink-600 bg-pink-50' },
    { icon: ClipboardList, label: 'নতুন ভর্তি আবেদন', value: stats.inquiries, to: '/admin/inquiries', color: 'text-teal-600 bg-teal-50' },
  ]

  return (
    <AdminLayout title="অ্যাডমিন ড্যাশবোর্ড">
      {/* Welcome */}
      <div className="bg-brand-dark text-white rounded-2xl p-6 mb-6 relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-10"
          style={{ backgroundImage: 'radial-gradient(circle at 80% 50%, #C83B22 0%, transparent 60%)' }}
        />
        <div className="relative z-10">
          <h2 className="bengali text-2xl font-bold">Vector Academy Admin Panel</h2>
          <p className="text-cream-300 bengali mt-1">সমস্ত একাডেমিক ও প্রশাসনিক কার্যক্রম এক জায়গা থেকে পরিচালনা করুন</p>
        </div>
      </div>

      {/* Error Alert if any query failed */}
      {queryError && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 bengali">
          ⚠️ {queryError}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {statCards.map((card) => (
          <Link
            key={card.to + card.label}
            to={card.to}
            className="stat-card hover:shadow-md transition-all hover:-translate-y-0.5"
          >
            <div className={`w-12 h-12 rounded-xl ${card.color} flex items-center justify-center flex-shrink-0`}>
              <card.icon size={22} />
            </div>
            <div>
              <div className="text-2xl font-bold text-brand-dark">{loading ? '—' : card.value}</div>
              <div className="bengali text-brand-dark/65 text-sm">{card.label}</div>
              {card.sub && <div className="bengali text-brand-dark/45 text-xs mt-0.5">{card.sub}</div>}
            </div>
          </Link>
        ))}
      </div>

      {/* Activity Grids */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Recent Student Registrations */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="bengali font-bold text-brand-dark">সাম্প্রতিক নিবন্ধিত শিক্ষার্থী</h3>
            <Link to="/admin/students" className="text-brand-red text-xs hover:underline bengali">সব দেখুন →</Link>
          </div>
          {loading ? (
            <div className="text-center py-8 bengali text-brand-dark/40">লোড হচ্ছে...</div>
          ) : recentStudents.length === 0 ? (
            <div className="text-center py-8 bengali text-brand-dark/40">কোনো শিক্ষার্থী নেই</div>
          ) : (
            <div className="space-y-3">
              {recentStudents.map((s) => (
                <div key={s.id} className="flex items-center gap-3 p-3 rounded-lg hover:bg-cream-50 transition-colors">
                  <div className="w-9 h-9 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0">
                    {s.full_name?.charAt(0) || 'S'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="bengali font-semibold text-brand-dark text-sm truncate">{s.full_name || s.email}</p>
                    <p className="text-xs text-brand-dark/50 font-mono truncate">
                      {s.student_id || 'Pending ID'} · {formatDistanceToNow(new Date(s.created_at), { addSuffix: true })}
                    </p>
                  </div>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                      s.account_status === 'active'
                        ? 'bg-green-50 text-green-700'
                        : s.account_status === 'pending'
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {s.account_status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Assignment Submissions */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="bengali font-bold text-brand-dark">সাম্প্রতিক অ্যাসাইনমেন্ট সাবমিশন</h3>
            <Link to="/admin/submissions" className="text-brand-red text-xs hover:underline bengali">সব দেখুন →</Link>
          </div>
          {loading ? (
            <div className="text-center py-8 bengali text-brand-dark/40">লোড হচ্ছে...</div>
          ) : recentSubmissions.length === 0 ? (
            <div className="text-center py-8 bengali text-brand-dark/40">কোনো সাবমিশন নেই</div>
          ) : (
            <div className="space-y-3">
              {recentSubmissions.map((sub) => (
                <div key={sub.id} className="flex items-center gap-3 p-3 rounded-lg hover:bg-cream-50 transition-colors">
                  <div className="w-9 h-9 bg-brand-red/10 text-brand-red rounded-lg flex items-center justify-center flex-shrink-0">
                    <FileText size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="bengali font-semibold text-brand-dark text-sm truncate">
                      {sub.student?.full_name || 'Student'} · {sub.assignment?.title || 'Assignment'}
                    </p>
                    <p className="text-xs text-brand-dark/50 truncate">
                      {sub.student?.student_id || ''} · {formatDistanceToNow(new Date(sub.submitted_at), { addSuffix: true })}
                    </p>
                  </div>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full font-semibold bengali ${
                      sub.is_reviewed ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {sub.is_reviewed ? 'মূল্যায়িত' : 'পেন্ডিং'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Feedback */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="bengali font-bold text-brand-dark">সাম্প্রতিক ফিডব্যাক</h3>
            <Link to="/admin/feedback" className="text-brand-red text-xs hover:underline bengali">সব দেখুন →</Link>
          </div>
          {loading ? (
            <div className="text-center py-8 bengali text-brand-dark/40">লোড হচ্ছে...</div>
          ) : recentFeedback.length === 0 ? (
            <div className="text-center py-8 bengali text-brand-dark/40">কোনো ফিডব্যাক নেই</div>
          ) : (
            <div className="space-y-3">
              {recentFeedback.map((fb) => (
                <div key={fb.id} className="p-3 rounded-lg bg-cream-50">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          size={12}
                          className={s <= fb.rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'}
                        />
                      ))}
                    </div>
                    <span className="text-xs text-brand-dark/50 bengali">
                      {fb.is_anonymous ? 'বেনামি' : fb.student?.full_name || 'Student'}
                    </span>
                  </div>
                  <p className="bengali text-xs text-brand-dark/80 line-clamp-2">{fb.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Admission Inquiries */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="bengali font-bold text-brand-dark">সাম্প্রতিক ভর্তি আবেদন</h3>
            <Link to="/admin/inquiries" className="text-brand-red text-xs hover:underline bengali">সব দেখুন →</Link>
          </div>
          {loading ? (
            <div className="text-center py-8 bengali text-brand-dark/40">লোড হচ্ছে...</div>
          ) : recentInquiries.length === 0 ? (
            <div className="text-center py-8 bengali text-brand-dark/40">কোনো আবেদন নেই</div>
          ) : (
            <div className="space-y-3">
              {recentInquiries.map((inq) => (
                <div key={inq.id} className="flex items-center gap-3 p-3 rounded-lg hover:bg-cream-50 transition-colors">
                  <div className="w-9 h-9 bg-brand-red/10 rounded-full flex items-center justify-center text-brand-red font-bold text-sm flex-shrink-0">
                    {inq.student_name?.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="bengali font-semibold text-brand-dark text-sm">{inq.student_name}</p>
                    <p className="text-xs text-brand-dark/50">
                      {inq.phone} · {new Date(inq.created_at).toLocaleDateString('bn-BD')}
                    </p>
                  </div>
                  {!inq.is_reviewed && <span className="w-2 h-2 rounded-full bg-brand-red flex-shrink-0" />}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  )
}
