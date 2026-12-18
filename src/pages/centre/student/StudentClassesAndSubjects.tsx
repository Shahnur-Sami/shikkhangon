import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, BookOpen, Layers } from 'lucide-react'
import PortalShell from '../../../components/portal/PortalShell'
import { useAuth } from '../../../contexts/AuthContext'
import { useLanguage } from '../../../contexts/LanguageContext'
import { supabase } from '../../../lib/supabase'
import { StaleRequestGuard } from '../../../lib/requestGuard'
import type { Batch, CentreClass, StudentEnrollment, Subject } from '../../../types/database'

export default function StudentClassesAndSubjects() {
  const { activeCentre, activeMembership } = useAuth()
  const { lang } = useLanguage()
  const [enrollments, setEnrollments] = useState<StudentEnrollment[]>([])
  const [classes, setClasses] = useState<CentreClass[]>([])
  const [batches, setBatches] = useState<Batch[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const requestGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!requestGuardRef.current) requestGuardRef.current = new StaleRequestGuard()

  useEffect(() => {
    if (!activeCentre || !activeMembership) return
    const guard = requestGuardRef.current!
    const load = async () => {
      const req = guard.begin()
      setLoading(true)
      setErrorMsg(null)
      try {
        const [eRes, cRes, bRes, sRes] = await Promise.all([
          supabase
            .from('student_enrollments')
            .select('*')
            .eq('centre_id', activeCentre.id)
            .eq('student_membership_id', activeMembership.id)
            .eq('status', 'active'),
          supabase.from('classes').select('*').eq('centre_id', activeCentre.id),
          supabase.from('batches').select('*').eq('centre_id', activeCentre.id),
          supabase.from('subjects').select('*').eq('centre_id', activeCentre.id).eq('is_active', true).order('display_order'),
        ])
        if (!req.isCurrent()) return
        const err = [eRes, cRes, bRes, sRes].find((r) => r.error)?.error
        if (err) throw err
        setEnrollments((eRes.data as StudentEnrollment[]) || [])
        setClasses((cRes.data as CentreClass[]) || [])
        setBatches((bRes.data as Batch[]) || [])
        setSubjects((sRes.data as Subject[]) || [])
      } catch (err) {
        if (!req.isCurrent()) return
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load classes & subjects')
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

  return (
    <PortalShell title="My Classes, Batches & Subjects" subtitle={activeCentre?.name}>
      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
          <AlertTriangle size={16} /> <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="card text-center py-12 text-sm text-brand-dark/50">Loading...</div>
      ) : (
        <div className="space-y-6">
          <div className="card space-y-3">
            <h3 className="font-bold text-base flex items-center gap-2">
              <Layers size={17} className="text-brand-red" /> Enrolled Classes & Batches
            </h3>
            {enrollments.length === 0 ? (
              <p className="text-sm text-brand-dark/60 dark:text-zinc-400">
                You are not enrolled in a specific batch yet. Ask your Centre Admin to enroll you.
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {enrollments.map((enr) => {
                  const cls = classes.find((c) => c.id === enr.class_id)
                  const bat = batches.find((b) => b.id === enr.batch_id)
                  return (
                    <div key={enr.id} className="p-4 rounded-xl bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800">
                      <div className="font-bold">{cls?.name || 'Class'}</div>
                      <div className="text-xs text-brand-dark/60 dark:text-zinc-400 mt-1">
                        {bat ? `Batch: ${bat.name}${bat.schedule_summary ? ` (${bat.schedule_summary})` : ''}` : 'General Class Enrollment'}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="card space-y-3">
            <h3 className="font-bold text-base flex items-center gap-2">
              <BookOpen size={17} className="text-brand-red" /> Subjects ({subjects.length})
            </h3>
            {subjects.length === 0 ? (
              <p className="text-sm text-brand-dark/60 dark:text-zinc-400">No subjects published yet.</p>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {subjects.map((s) => (
                  <div key={s.id} className="p-3 rounded-xl bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800">
                    <div className="font-bold text-sm">{lang === 'bn' ? s.name_bn : s.name_en}</div>
                    <div className="text-xs text-brand-dark/55 dark:text-zinc-400">{lang === 'bn' ? s.name_en : s.name_bn}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </PortalShell>
  )
}
