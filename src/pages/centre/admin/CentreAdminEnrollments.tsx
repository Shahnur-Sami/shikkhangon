import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Trash2, UserCheck } from 'lucide-react'
import toast from 'react-hot-toast'
import PortalShell from '../../../components/portal/PortalShell'
import { useAuth } from '../../../contexts/AuthContext'
import { supabase } from '../../../lib/supabase'
import { StaleRequestGuard } from '../../../lib/requestGuard'
import type { Batch, CentreClass, CentreMembership, Profile, StudentEnrollment, StudentProfile } from '../../../types/database'

interface StudentOption extends Omit<StudentProfile, 'profile'> {
  profile?: Profile | null
  membership?: CentreMembership | null
}

export default function CentreAdminEnrollments() {
  const { activeCentre } = useAuth()
  const [enrollments, setEnrollments] = useState<StudentEnrollment[]>([])
  const [students, setStudents] = useState<StudentOption[]>([])
  const [classes, setClasses] = useState<CentreClass[]>([])
  const [batches, setBatches] = useState<Batch[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [form, setForm] = useState({ student_membership_id: '', class_id: '', batch_id: '' })
  const requestGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!requestGuardRef.current) requestGuardRef.current = new StaleRequestGuard()

  const fetchAll = useCallback(async () => {
    if (!activeCentre) return
    const req = requestGuardRef.current!.begin()
    setLoading(true)
    setErrorMsg(null)
    try {
      const [eRes, sRes, cRes, bRes] = await Promise.all([
        supabase.from('student_enrollments').select('*').eq('centre_id', activeCentre.id).order('created_at', { ascending: false }),
        supabase.from('student_profiles').select('*, profile:profiles(*), membership:centre_memberships(*)').eq('centre_id', activeCentre.id),
        supabase.from('classes').select('*').eq('centre_id', activeCentre.id).order('display_order'),
        supabase.from('batches').select('*').eq('centre_id', activeCentre.id),
      ])
      if (!req.isCurrent()) return
      const err = [eRes, sRes, cRes, bRes].find((r) => r.error)?.error
      if (err) throw err
      setEnrollments((eRes.data as StudentEnrollment[]) || [])
      setStudents((sRes.data as unknown as StudentOption[]) || [])
      setClasses((cRes.data as CentreClass[]) || [])
      setBatches((bRes.data as Batch[]) || [])
    } catch (err) {
      if (!req.isCurrent()) return
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load enrollments')
    } finally {
      if (req.isCurrent()) {
        setLoading(false)
      }
    }
  }, [activeCentre])

  useEffect(() => {
    const guard = requestGuardRef.current!
    fetchAll()
    return () => {
      guard.invalidate()
    }
  }, [fetchAll])

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeCentre || !form.student_membership_id || !form.class_id) return
    try {
      const { error } = await supabase.from('student_enrollments').insert([
        {
          centre_id: activeCentre.id,
          student_membership_id: form.student_membership_id,
          class_id: form.class_id,
          batch_id: form.batch_id || null,
          status: 'active',
        },
      ])
      if (error) throw error
      toast.success('Student enrolled!')
      setForm({ student_membership_id: '', class_id: '', batch_id: '' })
      await fetchAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Enrollment failed')
    }
  }

  const removeEnrollment = async (id: string) => {
    if (!activeCentre) return
    const { error } = await supabase
      .from('student_enrollments')
      .delete()
      .eq('id', id)
      .eq('centre_id', activeCentre.id)
    if (error) {
      toast.error(error.message)
      return
    }
    await fetchAll()
  }

  return (
    <PortalShell title="Student Enrollments" subtitle={activeCentre?.name}>
      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleEnroll} className="card mb-6 space-y-3">
        <h3 className="font-bold text-base flex items-center gap-2"><UserCheck size={16} className="text-brand-red" /> Enroll Student in Class & Batch</h3>
        <div className="grid sm:grid-cols-3 gap-3">
          <select
            value={form.student_membership_id}
            onChange={(e) => setForm((f) => ({ ...f, student_membership_id: e.target.value }))}
            className="input-field"
            required
          >
            <option value="">Select Student *</option>
            {students.map((s) => (
              <option key={s.membership_id} value={s.membership_id}>
                {s.profile?.full_name || s.profile?.email || s.student_code} ({s.student_code})
              </option>
            ))}
          </select>
          <select
            value={form.class_id}
            onChange={(e) => setForm((f) => ({ ...f, class_id: e.target.value, batch_id: '' }))}
            className="input-field"
            required
          >
            <option value="">Select Class *</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select
            value={form.batch_id}
            onChange={(e) => setForm((f) => ({ ...f, batch_id: e.target.value }))}
            className="input-field"
          >
            <option value="">No Specific Batch</option>
            {batches.filter((b) => b.class_id === form.class_id).map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn-primary py-2 px-4 text-sm">Enroll Student</button>
      </form>

      {loading ? (
        <div className="card text-center py-10 text-sm text-brand-dark/50">Loading enrollments...</div>
      ) : enrollments.length === 0 ? (
        <div className="card text-center py-12 text-sm text-brand-dark/60 dark:text-zinc-400">
          No active enrollments yet.
        </div>
      ) : (
        <div className="card p-0 overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-cream-200 dark:border-zinc-800">
                <th className="table-header">Student</th>
                <th className="table-header">Class / Batch</th>
                <th className="table-header">Status</th>
                <th className="table-header">Action</th>
              </tr>
            </thead>
            <tbody>
              {enrollments.map((enr) => {
                const st = students.find((s) => s.membership_id === enr.student_membership_id)
                const cls = classes.find((c) => c.id === enr.class_id)
                const bat = batches.find((b) => b.id === enr.batch_id)
                return (
                  <tr key={enr.id} className="border-b border-cream-100 dark:border-zinc-800">
                    <td className="table-cell">
                      <div className="font-semibold text-sm">{st?.profile?.full_name || st?.student_code || 'Student'}</div>
                      <div className="text-xs font-mono text-brand-red">{st?.student_code}</div>
                    </td>
                    <td className="table-cell text-xs">
                      {cls?.name || 'Class'} {bat ? `· ${bat.name}` : ''}
                    </td>
                    <td className="table-cell"><span className="badge-cream text-xs capitalize">{enr.status}</span></td>
                    <td className="table-cell">
                      <button type="button" onClick={() => removeEnrollment(enr.id)} className="text-red-600 p-1">
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </PortalShell>
  )
}
