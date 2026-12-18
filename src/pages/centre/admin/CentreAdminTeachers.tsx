import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Copy, Eye, EyeOff, GraduationCap, Link2, Plus, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import PortalShell from '../../../components/portal/PortalShell'
import { useAuth } from '../../../contexts/AuthContext'
import { supabase } from '../../../lib/supabase'
import { StaleRequestGuard } from '../../../lib/requestGuard'
import type { Batch, CentreClass, CentreMembership, Profile, Subject, TeacherAssignment, TeacherProfile } from '../../../types/database'

interface TeacherMemberRow extends CentreMembership {
  user?: Profile | null
}

export default function CentreAdminTeachers() {
  const { activeCentre } = useAuth()
  const [teachers, setTeachers] = useState<TeacherProfile[]>([])
  const [teacherMembers, setTeacherMembers] = useState<TeacherMemberRow[]>([])
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([])
  const [classes, setClasses] = useState<CentreClass[]>([])
  const [batches, setBatches] = useState<Batch[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const requestGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!requestGuardRef.current) requestGuardRef.current = new StaleRequestGuard()

  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteToken, setInviteToken] = useState<string | null>(null)
  const [creatingInvite, setCreatingInvite] = useState(false)

  const [showProfileForm, setShowProfileForm] = useState(false)
  const [profileForm, setProfileForm] = useState({
    display_name: '',
    display_name_bn: '',
    university: '',
    department: '',
    designation: '',
    is_public: true,
    membership_id: '',
  })

  const [assignForm, setAssignForm] = useState({
    teacher_membership_id: '',
    class_id: '',
    batch_id: '',
    subject_id: '',
  })

  const fetchAll = useCallback(async () => {
    if (!activeCentre) return
    const req = requestGuardRef.current!.begin()
    setLoading(true)
    setErrorMsg(null)
    try {
      const [tpRes, memRes, taRes, clsRes, batRes, subRes] = await Promise.all([
        supabase.from('teacher_profiles').select('*').eq('centre_id', activeCentre.id).order('display_order'),
        supabase
          .from('centre_memberships')
          .select('*, user:profiles!centre_memberships_user_id_fkey(*)')
          .eq('centre_id', activeCentre.id)
          .eq('role', 'teacher'),
        supabase.from('teacher_assignments').select('*').eq('centre_id', activeCentre.id),
        supabase.from('classes').select('*').eq('centre_id', activeCentre.id).order('display_order'),
        supabase.from('batches').select('*').eq('centre_id', activeCentre.id),
        supabase.from('subjects').select('*').eq('centre_id', activeCentre.id).order('display_order'),
      ])
      if (!req.isCurrent()) return
      const err = [tpRes, memRes, taRes, clsRes, batRes, subRes].find((r) => r.error)?.error
      if (err) throw err

      setTeachers((tpRes.data as TeacherProfile[]) || [])
      setTeacherMembers((memRes.data as unknown as TeacherMemberRow[]) || [])
      setAssignments((taRes.data as TeacherAssignment[]) || [])
      setClasses((clsRes.data as CentreClass[]) || [])
      setBatches((batRes.data as Batch[]) || [])
      setSubjects((subRes.data as Subject[]) || [])
    } catch (err) {
      if (!req.isCurrent()) return
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load teachers')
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

  const handleInviteTeacher = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeCentre) return
    setCreatingInvite(true)
    try {
      const { data, error } = await supabase.rpc('create_centre_invitation', {
        p_centre_id: activeCentre.id,
        p_email: inviteEmail.trim(),
        p_role: 'teacher',
        p_phone: null,
      })
      if (error) throw error
      const res = data as { token: string }
      setInviteToken(res.token)
      setInviteEmail('')
      toast.success('Teacher invitation created!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invite creation failed')
    } finally {
      setCreatingInvite(false)
    }
  }

  const handleSaveTeacherProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeCentre) return
    try {
      const linkedMem = teacherMembers.find((m) => m.id === profileForm.membership_id)
      const { error } = await supabase.from('teacher_profiles').insert([
        {
          centre_id: activeCentre.id,
          membership_id: profileForm.membership_id || null,
          user_id: linkedMem?.user_id || null,
          display_name: profileForm.display_name.trim(),
          display_name_bn: profileForm.display_name_bn.trim() || null,
          university: profileForm.university.trim() || null,
          department: profileForm.department.trim() || null,
          designation: profileForm.designation.trim() || null,
          is_public: profileForm.is_public,
        },
      ])
      if (error) throw error
      toast.success('Teacher profile created!')
      setShowProfileForm(false)
      setProfileForm({
        display_name: '',
        display_name_bn: '',
        university: '',
        department: '',
        designation: '',
        is_public: true,
        membership_id: '',
      })
      await fetchAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create teacher profile')
    }
  }

  const handleAssignClass = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeCentre || !assignForm.teacher_membership_id || !assignForm.class_id) return
    try {
      const { error } = await supabase.from('teacher_assignments').insert([
        {
          centre_id: activeCentre.id,
          teacher_membership_id: assignForm.teacher_membership_id,
          class_id: assignForm.class_id,
          batch_id: assignForm.batch_id || null,
          subject_id: assignForm.subject_id || null,
        },
      ])
      if (error) throw error
      toast.success('Teacher assigned to class!')
      setAssignForm({ teacher_membership_id: '', class_id: '', batch_id: '', subject_id: '' })
      await fetchAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Assignment failed')
    }
  }

  const toggleTeacherActive = async (tp: TeacherProfile) => {
    if (!activeCentre) return
    const { error } = await supabase
      .from('teacher_profiles')
      .update({ is_active: !tp.is_active })
      .eq('id', tp.id)
      .eq('centre_id', activeCentre.id)
    if (error) {
      toast.error(error.message)
      return
    }
    await fetchAll()
  }

  const removeAssignment = async (id: string) => {
    if (!activeCentre) return
    const { error } = await supabase
      .from('teacher_assignments')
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
    <PortalShell title="Teachers & Class Assignments" subtitle={activeCentre?.name}>
      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        {/* Invite Teacher */}
        <form onSubmit={handleInviteTeacher} className="card space-y-3">
          <h3 className="font-bold text-base">Invite Teacher via Email</h3>
          <p className="text-xs text-brand-dark/60 dark:text-zinc-400">
            Creates an encrypted invitation token that grants Teacher access when accepted.
          </p>
          <div className="flex gap-2">
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="teacher@example.com"
              className="input-field flex-1"
              required
            />
            <button type="submit" disabled={creatingInvite} className="btn-primary py-2 px-4 text-sm">
              {creatingInvite ? 'Creating...' : 'Invite'}
            </button>
          </div>
          {inviteToken && (
            <div className="p-3 rounded-xl bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800 text-xs flex items-center justify-between gap-2">
              <code className="font-mono truncate">{inviteToken}</code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(inviteToken)
                  toast.success('Copied')
                }}
                className="btn-outline py-1 px-2 text-xs flex-shrink-0"
              >
                <Copy size={12} /> Copy
              </button>
            </div>
          )}
        </form>

        {/* Assign Teacher to Class/Batch/Subject */}
        <form onSubmit={handleAssignClass} className="card space-y-3">
          <h3 className="font-bold text-base flex items-center gap-2">
            <Link2 size={16} className="text-brand-red" /> Assign Teacher to Class / Batch
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={assignForm.teacher_membership_id}
              onChange={(e) => setAssignForm((f) => ({ ...f, teacher_membership_id: e.target.value }))}
              className="input-field text-sm"
              required
            >
              <option value="">Select Teacher *</option>
              {teacherMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.user?.full_name || m.user?.email || m.id}
                </option>
              ))}
            </select>
            <select
              value={assignForm.class_id}
              onChange={(e) => setAssignForm((f) => ({ ...f, class_id: e.target.value, batch_id: '' }))}
              className="input-field text-sm"
              required
            >
              <option value="">Select Class *</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select
              value={assignForm.batch_id}
              onChange={(e) => setAssignForm((f) => ({ ...f, batch_id: e.target.value }))}
              className="input-field text-sm"
            >
              <option value="">All Batches</option>
              {batches.filter((b) => b.class_id === assignForm.class_id).map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <select
              value={assignForm.subject_id}
              onChange={(e) => setAssignForm((f) => ({ ...f, subject_id: e.target.value }))}
              className="input-field text-sm"
            >
              <option value="">All Subjects</option>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name_en}</option>)}
            </select>
          </div>
          <div className="flex justify-end">
            <button type="submit" className="btn-primary py-2 px-4 text-sm">Assign</button>
          </div>
        </form>
      </div>

      {/* Teacher Profiles */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-bold text-base">Teacher Profiles ({teachers.length})</h3>
        <button type="button" onClick={() => setShowProfileForm((v) => !v)} className="btn-outline py-1.5 px-3 text-xs">
          <Plus size={14} /> Add Teacher Card
        </button>
      </div>

      {showProfileForm && (
        <form onSubmit={handleSaveTeacherProfile} className="card mb-5 space-y-3 border-brand-red/30">
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Display Name (EN) *"
              value={profileForm.display_name}
              onChange={(e) => setProfileForm((f) => ({ ...f, display_name: e.target.value }))}
              className="input-field"
              required
            />
            <input
              type="text"
              placeholder="Display Name (BN)"
              value={profileForm.display_name_bn}
              onChange={(e) => setProfileForm((f) => ({ ...f, display_name_bn: e.target.value }))}
              className="input-field bengali"
            />
            <select
              value={profileForm.membership_id}
              onChange={(e) => setProfileForm((f) => ({ ...f, membership_id: e.target.value }))}
              className="input-field"
            >
              <option value="">Link to Teacher Account (Optional)</option>
              {teacherMembers.map((m) => (
                <option key={m.id} value={m.id}>{m.user?.email || m.id}</option>
              ))}
            </select>
            <input
              type="text"
              placeholder="University"
              value={profileForm.university}
              onChange={(e) => setProfileForm((f) => ({ ...f, university: e.target.value }))}
              className="input-field"
            />
            <input
              type="text"
              placeholder="Department"
              value={profileForm.department}
              onChange={(e) => setProfileForm((f) => ({ ...f, department: e.target.value }))}
              className="input-field"
            />
            <input
              type="text"
              placeholder="Designation"
              value={profileForm.designation}
              onChange={(e) => setProfileForm((f) => ({ ...f, designation: e.target.value }))}
              className="input-field"
            />
          </div>
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={profileForm.is_public}
                onChange={(e) => setProfileForm((f) => ({ ...f, is_public: e.target.checked }))}
              />
              <span>Show on Public Centre Microsite (/c/{activeCentre?.slug})</span>
            </label>
            <button type="submit" className="btn-primary py-2 px-4 text-sm">Save Teacher</button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="card text-center py-10 text-sm text-brand-dark/50">Loading teachers...</div>
      ) : teachers.length === 0 ? (
        <div className="card text-center py-12 mb-6">
          <GraduationCap size={34} className="mx-auto text-brand-dark/25 mb-2" />
          <p className="font-semibold">No teacher profiles yet</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4 mb-6">
          {teachers.map((tp) => (
            <div key={tp.id} className="card flex items-center justify-between gap-3">
              <div>
                <div className="font-bold">{tp.display_name}</div>
                <div className="text-xs text-brand-dark/60 dark:text-zinc-400">
                  {[tp.designation, tp.university, tp.department].filter(Boolean).join(' · ') || 'Instructor'}
                </div>
                <div className="text-[11px] mt-1">
                  {tp.is_public ? 'Public Microsite: Visible' : 'Public Microsite: Hidden'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleTeacherActive(tp)}
                className="btn-outline py-1.5 px-3 text-xs"
              >
                {tp.is_active ? <Eye size={13} /> : <EyeOff size={13} />}
                <span>{tp.is_active ? 'Active' : 'Inactive'}</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Active Assignments List */}
      <div className="card">
        <h3 className="font-bold text-base mb-3">Active Teacher Class Assignments ({assignments.length})</h3>
        {assignments.length === 0 ? (
          <p className="text-xs text-brand-dark/55 dark:text-zinc-400">No class assignments created yet.</p>
        ) : (
          <div className="space-y-2">
            {assignments.map((a) => {
              const tm = teacherMembers.find((m) => m.id === a.teacher_membership_id)
              const cls = classes.find((c) => c.id === a.class_id)
              const bat = batches.find((b) => b.id === a.batch_id)
              const sub = subjects.find((s) => s.id === a.subject_id)
              return (
                <div key={a.id} className="p-3 rounded-xl bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold">{tm?.user?.full_name || tm?.user?.email || 'Teacher'}</span>
                    {' → '}
                    <span>{cls?.name || 'Class'}</span>
                    {bat && ` / ${bat.name}`}
                    {sub && ` (${sub.name_en})`}
                  </div>
                  <button type="button" onClick={() => removeAssignment(a.id)} className="text-red-600 p-1">
                    <Trash2 size={14} />
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </PortalShell>
  )
}
