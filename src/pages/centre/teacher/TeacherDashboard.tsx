import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Bell, BookOpen, CalendarCheck, FileText, Layers } from 'lucide-react'
import PortalShell from '../../../components/portal/PortalShell'
import { useAuth } from '../../../contexts/AuthContext'
import { useLanguage } from '../../../contexts/LanguageContext'
import { supabase } from '../../../lib/supabase'
import { StaleRequestGuard } from '../../../lib/requestGuard'

export default function TeacherDashboard() {
  const { activeCentre, activeMembership } = useAuth()
  const { t } = useLanguage()
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const requestGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!requestGuardRef.current) requestGuardRef.current = new StaleRequestGuard()
  const [stats, setStats] = useState({
    assignedClasses: 0,
    materials: 0,
    assignments: 0,
    notices: 0,
  })

  useEffect(() => {
    if (!activeCentre || !activeMembership) return
    const guard = requestGuardRef.current!
    const load = async () => {
      const req = guard.begin()
      setLoading(true)
      setErrorMsg(null)
      try {
        const res = await Promise.all([
          supabase
            .from('teacher_assignments')
            .select('id', { count: 'exact', head: true })
            .eq('centre_id', activeCentre.id)
            .eq('teacher_membership_id', activeMembership.id)
            .eq('is_active', true),
          supabase
            .from('study_materials')
            .select('id', { count: 'exact', head: true })
            .eq('centre_id', activeCentre.id)
            .eq('is_active', true),
          supabase
            .from('assignments')
            .select('id', { count: 'exact', head: true })
            .eq('centre_id', activeCentre.id),
          supabase
            .from('notices')
            .select('id', { count: 'exact', head: true })
            .eq('centre_id', activeCentre.id)
            .eq('is_published', true),
        ])
        if (!req.isCurrent()) return
        const err = res.find((r) => r.error)?.error
        if (err) throw err
        setStats({
          assignedClasses: res[0].count || 0,
          materials: res[1].count || 0,
          assignments: res[2].count || 0,
          notices: res[3].count || 0,
        })
      } catch (err) {
        if (!req.isCurrent()) return
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load teacher dashboard')
      } finally {
        if (req.isCurrent()) {
          setLoading(false)
        }
      }
    }
    load()
    return () => {
      guard.invalidate()
    }
  }, [activeCentre, activeMembership])

  const slug = activeCentre?.slug || ''
  const cards = [
    { icon: Layers, label: t('Assigned Classes', 'নির্ধারিত ক্লাস'), value: stats.assignedClasses, to: `/c/${slug}/teacher/classes` },
    { icon: BookOpen, label: t('Centre Materials', 'স্টাডি ম্যাটেরিয়াল'), value: stats.materials, to: `/c/${slug}/teacher/materials` },
    { icon: FileText, label: t('Assignments', 'অ্যাসাইনমেন্ট'), value: stats.assignments, to: `/c/${slug}/teacher/assignments` },
    { icon: Bell, label: t('Notices', 'নোটিশ'), value: stats.notices, to: `/c/${slug}/teacher/notices` },
  ]

  return (
    <PortalShell title={t('Teacher Dashboard', 'শিক্ষক ড্যাশবোর্ড')} subtitle={activeCentre?.name}>
      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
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

      <div className="card flex items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-base">Quick Attendance</h2>
          <p className="text-xs text-brand-dark/60 dark:text-zinc-400">
            Mark attendance for your assigned classes and batches.
          </p>
        </div>
        <Link to={`/c/${slug}/teacher/attendance`} className="btn-primary py-2 px-4 text-sm">
          <CalendarCheck size={16} /> Record Attendance
        </Link>
      </div>
    </PortalShell>
  )
}
