import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Bell, BookOpen, CalendarCheck, FileText, Layers } from 'lucide-react'
import PortalShell from '../../../components/portal/PortalShell'
import { useAuth } from '../../../contexts/AuthContext'
import { useLanguage } from '../../../contexts/LanguageContext'
import { supabase } from '../../../lib/supabase'
import { StaleRequestGuard } from '../../../lib/requestGuard'
import type { StudentProfile } from '../../../types/database'

export default function StudentPortalDashboard() {
  const { user, profile, activeCentre, activeMembership } = useAuth()
  const { t } = useLanguage()
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const requestGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!requestGuardRef.current) requestGuardRef.current = new StaleRequestGuard()
  const [counts, setCounts] = useState({
    enrollments: 0,
    materials: 0,
    assignments: 0,
    notices: 0,
  })

  useEffect(() => {
    if (!user || !activeCentre || !activeMembership) return
    const guard = requestGuardRef.current!
    const load = async () => {
      const req = guard.begin()
      setLoading(true)
      setErrorMsg(null)
      try {
        const [spRes, enrRes, matRes, asgRes, notRes] = await Promise.all([
          supabase
            .from('student_profiles')
            .select('*')
            .eq('centre_id', activeCentre.id)
            .eq('user_id', user.id)
            .maybeSingle(),
          supabase
            .from('student_enrollments')
            .select('id', { count: 'exact', head: true })
            .eq('centre_id', activeCentre.id)
            .eq('student_membership_id', activeMembership.id)
            .eq('status', 'active'),
          supabase
            .from('study_materials')
            .select('id', { count: 'exact', head: true })
            .eq('centre_id', activeCentre.id)
            .eq('is_active', true),
          supabase
            .from('assignments')
            .select('id', { count: 'exact', head: true })
            .eq('centre_id', activeCentre.id)
            .eq('is_published', true),
          supabase
            .from('notices')
            .select('id', { count: 'exact', head: true })
            .eq('centre_id', activeCentre.id)
            .eq('is_published', true),
        ])
        if (!req.isCurrent()) return
        const err = [spRes, enrRes, matRes, asgRes, notRes].find((r) => r.error)?.error
        if (err) throw err
        setStudentProfile((spRes.data as StudentProfile | null) ?? null)
        setCounts({
          enrollments: enrRes.count || 0,
          materials: matRes.count || 0,
          assignments: asgRes.count || 0,
          notices: notRes.count || 0,
        })
      } catch (err) {
        if (!req.isCurrent()) return
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load student dashboard')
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
  }, [user, activeCentre, activeMembership])

  const slug = activeCentre?.slug || ''
  const cards = [
    { icon: Layers, label: t('Enrolled Classes', 'ভর্তিকৃত ক্লাস'), value: counts.enrollments, to: `/c/${slug}/student/classes` },
    { icon: BookOpen, label: t('Study Materials', 'স্টাডি ম্যাটেরিয়াল'), value: counts.materials, to: `/c/${slug}/student/materials` },
    { icon: FileText, label: t('Assignments', 'অ্যাসাইনমেন্ট'), value: counts.assignments, to: `/c/${slug}/student/assignments` },
    { icon: Bell, label: t('Notices', 'নোটিশ'), value: counts.notices, to: `/c/${slug}/student/notices` },
  ]

  return (
    <PortalShell title={t('Student Dashboard', 'শিক্ষার্থী ড্যাশবোর্ড')} subtitle={activeCentre?.name}>
      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="bg-brand-dark text-white rounded-2xl p-6 mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-cream-300">{activeCentre?.name}</p>
          <h2 className="text-2xl font-bold mt-0.5">{profile?.full_name || profile?.email}</h2>
          {studentProfile?.student_code && (
            <span className="inline-block mt-2 px-3 py-1 rounded-full bg-white/10 font-mono text-xs">
              ID: {studentProfile.student_code}
            </span>
          )}
        </div>
        <Link to={`/c/${slug}/student/attendance`} className="btn-primary py-2 px-4 text-sm">
          <CalendarCheck size={16} /> View Attendance
        </Link>
      </div>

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
