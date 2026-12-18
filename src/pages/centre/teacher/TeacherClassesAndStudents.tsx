import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Layers, Users } from 'lucide-react'
import PortalShell from '../../../components/portal/PortalShell'
import { useAuth } from '../../../contexts/AuthContext'
import { supabase } from '../../../lib/supabase'
import { StaleRequestGuard } from '../../../lib/requestGuard'
import type { Batch, CentreClass, Subject, TeacherAssignment } from '../../../types/database'

interface RosterItem {
  id: string
  class_id: string
  batch_id: string | null
  membership?: {
    user?: { full_name: string | null; email: string } | null
  } | null
}

export default function TeacherClassesAndStudents() {
  const { activeCentre, activeMembership } = useAuth()
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([])
  const [classes, setClasses] = useState<CentreClass[]>([])
  const [batches, setBatches] = useState<Batch[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [students, setStudents] = useState<RosterItem[]>([])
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
        const [taRes, cRes, bRes, sRes, stRes] = await Promise.all([
          supabase
            .from('teacher_assignments')
            .select('*')
            .eq('centre_id', activeCentre.id)
            .eq('teacher_membership_id', activeMembership.id)
            .eq('is_active', true),
          supabase.from('classes').select('*').eq('centre_id', activeCentre.id),
          supabase.from('batches').select('*').eq('centre_id', activeCentre.id),
          supabase.from('subjects').select('*').eq('centre_id', activeCentre.id),
          supabase
            .from('student_enrollments')
            .select('id, class_id, batch_id, membership:centre_memberships(user:profiles!centre_memberships_user_id_fkey(full_name, email))')
            .eq('centre_id', activeCentre.id)
            .eq('status', 'active'),
        ])
        if (!req.isCurrent()) return
        const err = [taRes, cRes, bRes, sRes, stRes].find((r) => r.error)?.error
        if (err) throw err
        setAssignments((taRes.data as TeacherAssignment[]) || [])
        setClasses((cRes.data as CentreClass[]) || [])
        setBatches((bRes.data as Batch[]) || [])
        setSubjects((sRes.data as Subject[]) || [])
        setStudents((stRes.data as unknown as RosterItem[]) || [])
      } catch (err) {
        if (!req.isCurrent()) return
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load assigned classes')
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
    <PortalShell title="Assigned Classes & Enrolled Students" subtitle={activeCentre?.name}>
      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="card text-center py-12 text-sm text-brand-dark/50">Loading...</div>
      ) : assignments.length === 0 ? (
        <div className="card text-center py-14">
          <Layers size={36} className="mx-auto text-brand-dark/25 mb-3" />
          <p className="font-semibold">No classes assigned yet</p>
          <p className="text-xs text-brand-dark/60 dark:text-zinc-400 mt-1">
            Ask your Centre Admin to assign you to classes, batches, and subjects.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {assignments.map((a) => {
            const cls = classes.find((c) => c.id === a.class_id)
            const bat = batches.find((b) => b.id === a.batch_id)
            const sub = subjects.find((s) => s.id === a.subject_id)
            const enrolled = students.filter(
              (st) => st.class_id === a.class_id && (!a.batch_id || st.batch_id === a.batch_id)
            )
            return (
              <div key={a.id} className="card space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-lg">{cls?.name || 'Class'}</h3>
                    <p className="text-xs text-brand-dark/60 dark:text-zinc-400">
                      {bat ? `Batch: ${bat.name}` : 'All Batches'}
                      {sub ? ` · Subject: ${sub.name_en}` : ''}
                    </p>
                  </div>
                  <span className="badge-cream text-xs inline-flex items-center gap-1">
                    <Users size={12} /> {enrolled.length} Students
                  </span>
                </div>
                {enrolled.length > 0 && (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2 border-t border-cream-200 dark:border-zinc-800">
                    {enrolled.map((st) => (
                      <div key={st.id} className="p-2.5 rounded-lg bg-cream-50 dark:bg-zinc-950 text-xs">
                        <div className="font-semibold">{st.membership?.user?.full_name || 'Student'}</div>
                        <div className="text-brand-dark/55 dark:text-zinc-400 truncate">
                          {st.membership?.user?.email}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </PortalShell>
  )
}
