import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Bell,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  FileText,
  GraduationCap,
  Layers,
  Users,
} from 'lucide-react'
import PortalShell from '../../../components/portal/PortalShell'
import { useAuth } from '../../../contexts/AuthContext'
import { useLanguage } from '../../../contexts/LanguageContext'
import { supabase } from '../../../lib/supabase'
import { StaleRequestGuard } from '../../../lib/requestGuard'
import CentreOnboardingView from '../CentreOnboardingView'

export default function CentreAdminDashboard() {
  const { activeCentre } = useAuth()
  const { t } = useLanguage()
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const requestGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!requestGuardRef.current) requestGuardRef.current = new StaleRequestGuard()
  const [stats, setStats] = useState({
    students: 0,
    teachers: 0,
    classes: 0,
    materials: 0,
    assignments: 0,
    notices: 0,
    attendanceSessions: 0,
    inquiries: 0,
  })

  useEffect(() => {
    if (!activeCentre || activeCentre.status !== 'active') return
    const guard = requestGuardRef.current!
    const loadStats = async () => {
      const req = guard.begin()
      setLoading(true)
      setErrorMsg(null)
      try {
        const res = await Promise.all([
          supabase.from('student_profiles').select('id', { count: 'exact', head: true }).eq('centre_id', activeCentre.id),
          supabase.from('teacher_profiles').select('id', { count: 'exact', head: true }).eq('centre_id', activeCentre.id),
          supabase.from('classes').select('id', { count: 'exact', head: true }).eq('centre_id', activeCentre.id),
          supabase.from('study_materials').select('id', { count: 'exact', head: true }).eq('centre_id', activeCentre.id).eq('is_active', true),
          supabase.from('assignments').select('id', { count: 'exact', head: true }).eq('centre_id', activeCentre.id),
          supabase.from('notices').select('id', { count: 'exact', head: true }).eq('centre_id', activeCentre.id),
          supabase.from('attendance_sessions').select('id', { count: 'exact', head: true }).eq('centre_id', activeCentre.id),
          supabase.from('admission_inquiries').select('id', { count: 'exact', head: true }).eq('centre_id', activeCentre.id).eq('status', 'new'),
        ])
        if (!req.isCurrent()) return
        const err = res.find((r) => r.error)?.error
        if (err) throw err
        setStats({
          students: res[0].count || 0,
          teachers: res[1].count || 0,
          classes: res[2].count || 0,
          materials: res[3].count || 0,
          assignments: res[4].count || 0,
          notices: res[5].count || 0,
          attendanceSessions: res[6].count || 0,
          inquiries: res[7].count || 0,
        })
      } catch (err) {
        if (!req.isCurrent()) return
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load centre dashboard')
      } finally {
        if (req.isCurrent()) {
          setLoading(false)
        }
      }
    }
    loadStats()
    return () => {
      guard.invalidate()
    }
  }, [activeCentre])

  if (activeCentre && activeCentre.status === 'pending_approval') {
    return <CentreOnboardingView />
  }

  const slug = activeCentre?.slug || ''
  const cards = [
    { icon: Users, label: t('Students', 'শিক্ষার্থী'), value: stats.students, to: `/c/${slug}/admin/students` },
    { icon: GraduationCap, label: t('Teachers', 'শিক্ষক'), value: stats.teachers, to: `/c/${slug}/admin/teachers` },
    { icon: Layers, label: t('Classes', 'শ্রেণী'), value: stats.classes, to: `/c/${slug}/admin/classes` },
    { icon: BookOpen, label: t('Materials', 'ম্যাটেরিয়াল'), value: stats.materials, to: `/c/${slug}/admin/materials` },
    { icon: FileText, label: t('Assignments', 'অ্যাসাইনমেন্ট'), value: stats.assignments, to: `/c/${slug}/admin/assignments` },
    { icon: Bell, label: t('Notices', 'নোটিশ'), value: stats.notices, to: `/c/${slug}/admin/notices` },
    { icon: CalendarCheck, label: t('Attendance Sessions', 'উপস্থিতি'), value: stats.attendanceSessions, to: `/c/${slug}/admin/attendance` },
    { icon: ClipboardList, label: t('New Inquiries', 'নতুন আবেদন'), value: stats.inquiries, to: `/c/${slug}/admin/inquiries` },
  ]

  return (
    <PortalShell title={t('Centre Admin Dashboard', 'সেন্টার অ্যাডমিন ড্যাশবোর্ড')} subtitle={activeCentre?.name}>
      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <Link key={c.to} to={c.to} className="stat-card hover:shadow-md transition-all">
            <div className="w-11 h-11 rounded-xl bg-brand-red/10 text-brand-red flex items-center justify-center flex-shrink-0">
              <c.icon size={20} />
            </div>
            <div>
              <div className="text-2xl font-bold">{loading ? '—' : c.value}</div>
              <div className="text-xs text-brand-dark/65 dark:text-zinc-400">{c.label}</div>
            </div>
          </Link>
        ))}
      </div>
    </PortalShell>
  )
}
