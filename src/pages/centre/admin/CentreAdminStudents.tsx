import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Copy, Edit3, Plus, Search, UserX, Users, X } from 'lucide-react'
import toast from 'react-hot-toast'
import PortalShell from '../../../components/portal/PortalShell'
import ConfirmModal from '../../../components/ConfirmModal'
import { useAuth } from '../../../contexts/AuthContext'
import { useLanguage } from '../../../contexts/LanguageContext'
import { supabase } from '../../../lib/supabase'
import { StaleRequestGuard } from '../../../lib/requestGuard'
import type { CentreClass, CentreMembership, MembershipStatus, Profile, StudentProfile } from '../../../types/database'

interface StudentRow extends Omit<StudentProfile, 'profile'> {
  membership?: CentreMembership | null
  profile?: Profile | null
}

export default function CentreAdminStudents() {
  const { activeCentre } = useAuth()
  const { t } = useLanguage()

  const [students, setStudents] = useState<StudentRow[]>([])
  const [classes, setClasses] = useState<CentreClass[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const [showAdd, setShowAdd] = useState(false)
  const [inviteResult, setInviteResult] = useState<{ email: string; token: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [addForm, setAddForm] = useState({
    email: '',
    guardian_name: '',
    guardian_phone: '',
    school_or_college: '',
    class_id: '',
  })

  const [editTarget, setEditTarget] = useState<StudentRow | null>(null)
  const [editForm, setEditForm] = useState({
    guardian_name: '',
    guardian_phone: '',
    school_or_college: '',
    notes: '',
  })

  const [statusTarget, setStatusTarget] = useState<{ row: StudentRow; next: MembershipStatus } | null>(null)
  const requestGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!requestGuardRef.current) requestGuardRef.current = new StaleRequestGuard()

  const fetchStudents = useCallback(async () => {
    if (!activeCentre) return
    const req = requestGuardRef.current!.begin()
    setLoading(true)
    setErrorMsg(null)
    try {
      const [stRes, clsRes] = await Promise.all([
        supabase
          .from('student_profiles')
          .select('*, membership:centre_memberships(*), profile:profiles(*)')
          .eq('centre_id', activeCentre.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('classes')
          .select('*')
          .eq('centre_id', activeCentre.id)
          .eq('is_active', true)
          .order('display_order'),
      ])
      if (!req.isCurrent()) return
      if (stRes.error) throw stRes.error
      if (clsRes.error) throw clsRes.error
      setStudents((stRes.data as unknown as StudentRow[]) || [])
      setClasses((clsRes.data as CentreClass[]) || [])
    } catch (err) {
      if (!req.isCurrent()) return
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load students')
    } finally {
      if (req.isCurrent()) {
        setLoading(false)
      }
    }
  }, [activeCentre])

  useEffect(() => {
    const guard = requestGuardRef.current!
    fetchStudents()
    return () => {
      guard.invalidate()
    }
  }, [fetchStudents])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return students.filter((s) => {
      const matchSearch =
        !q ||
        s.student_code.toLowerCase().includes(q) ||
        s.profile?.full_name?.toLowerCase().includes(q) ||
        s.profile?.email?.toLowerCase().includes(q) ||
        s.guardian_phone?.toLowerCase().includes(q)
      const matchStatus = !statusFilter || s.membership?.status === statusFilter
      return matchSearch && matchStatus
    })
  }, [students, search, statusFilter])

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeCentre) return
    setSaving(true)
    setInviteResult(null)
    try {
      const { data, error } = await supabase.rpc('admin_add_centre_student', {
        p_centre_id: activeCentre.id,
        p_email: addForm.email.trim(),
        p_guardian_name: addForm.guardian_name.trim() || null,
        p_guardian_phone: addForm.guardian_phone.trim() || null,
        p_school: addForm.school_or_college.trim() || null,
        p_class_id: addForm.class_id || null,
        p_batch_id: null,
      })
      if (error) throw error
      const res = data as { mode: 'enrolled' | 'invited'; invitation?: { token: string } }
      if (res.mode === 'invited' && res.invitation?.token) {
        setInviteResult({ email: addForm.email.trim(), token: res.invitation.token })
        toast.success('Student invitation created!')
      } else {
        toast.success('Student enrolled into centre!')
      }
      setAddForm({ email: '', guardian_name: '', guardian_phone: '', school_or_college: '', class_id: '' })
      await fetchStudents()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add student')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editTarget || !activeCentre) return
    setSaving(true)
    try {
      const { error } = await supabase
        .from('student_profiles')
        .update({
          guardian_name: editForm.guardian_name.trim() || null,
          guardian_phone: editForm.guardian_phone.trim() || null,
          school_or_college: editForm.school_or_college.trim() || null,
          notes: editForm.notes.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', editTarget.id)
        .eq('centre_id', activeCentre.id)
      if (error) throw error
      toast.success('Student profile updated!')
      setEditTarget(null)
      await fetchStudents()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed')
    } finally {
      setSaving(false)
    }
  }

  const handleStatusChange = async () => {
    if (!statusTarget || !activeCentre || !statusTarget.row.membership) return
    try {
      const { error } = await supabase
        .from('centre_memberships')
        .update({ status: statusTarget.next })
        .eq('id', statusTarget.row.membership.id)
        .eq('centre_id', activeCentre.id)
      if (error) throw error
      toast.success(`Student status updated to ${statusTarget.next}`)
      await fetchStudents()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Status update failed')
    } finally {
      setStatusTarget(null)
    }
  }

  return (
    <PortalShell title={t('Student Management', 'শিক্ষার্থী ব্যবস্থাপনা')} subtitle={activeCentre?.name}>
      <ConfirmModal
        open={Boolean(statusTarget)}
        title="Update Student Status"
        description={`Change status of ${statusTarget?.row.profile?.full_name || statusTarget?.row.student_code} to "${statusTarget?.next}"?`}
        confirmLabel="Confirm"
        cancelLabel="Cancel"
        onCancel={() => setStatusTarget(null)}
        onConfirm={handleStatusChange}
      />

      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <form onSubmit={handleSaveEdit} className="card max-w-md w-full space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg">Edit Student ({editTarget.student_code})</h3>
              <button type="button" onClick={() => setEditTarget(null)}><X size={18} /></button>
            </div>
            <div>
              <label className="label">Guardian Name</label>
              <input
                type="text"
                value={editForm.guardian_name}
                onChange={(e) => setEditForm((f) => ({ ...f, guardian_name: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label">Guardian Phone</label>
              <input
                type="tel"
                value={editForm.guardian_phone}
                onChange={(e) => setEditForm((f) => ({ ...f, guardian_phone: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label">School / College</label>
              <input
                type="text"
                value={editForm.school_or_college}
                onChange={(e) => setEditForm((f) => ({ ...f, school_or_college: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label">Internal Notes</label>
              <textarea
                rows={2}
                value={editForm.notes}
                onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
                className="input-field resize-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditTarget(null)} className="btn-outline py-2 px-4 text-sm">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary py-2 px-4 text-sm">Save</button>
            </div>
          </form>
        </div>
      )}

      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <p className="text-sm text-brand-dark/70 dark:text-zinc-400">
          {filtered.length} student(s)
        </p>
        <button type="button" onClick={() => setShowAdd((v) => !v)} className="btn-primary py-2 px-4 text-sm">
          <Plus size={16} /> {showAdd ? 'Close' : 'Add / Invite Student'}
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleAddStudent} className="card mb-6 space-y-4 border-brand-red/30">
          <h3 className="font-bold text-base">Add or Invite Student by Email</h3>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Student Email *</label>
              <input
                type="email"
                value={addForm.email}
                onChange={(e) => setAddForm((f) => ({ ...f, email: e.target.value }))}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label">Initial Class (Optional)</label>
              <select
                value={addForm.class_id}
                onChange={(e) => setAddForm((f) => ({ ...f, class_id: e.target.value }))}
                className="input-field"
              >
                <option value="">Assign later</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Guardian Name</label>
              <input
                type="text"
                value={addForm.guardian_name}
                onChange={(e) => setAddForm((f) => ({ ...f, guardian_name: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label">Guardian Phone</label>
              <input
                type="tel"
                value={addForm.guardian_phone}
                onChange={(e) => setAddForm((f) => ({ ...f, guardian_phone: e.target.value }))}
                className="input-field"
              />
            </div>
          </div>

          {inviteResult && (
            <div className="p-3 rounded-xl bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800 text-xs flex items-center justify-between gap-2">
              <div>
                <strong>Invite token for {inviteResult.email}:</strong>{' '}
                <code className="font-mono">{inviteResult.token}</code>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(inviteResult.token)
                  toast.success('Token copied')
                }}
                className="btn-outline py-1 px-2.5 text-xs"
              >
                <Copy size={12} /> Copy
              </button>
            </div>
          )}

          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="btn-primary py-2 px-5 text-sm">
              {saving ? 'Adding...' : 'Add / Invite Student'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-dark/40" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, student code, email, or guardian phone..."
            className="input-field pl-9"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field sm:w-44">
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="pending">Pending</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {loading ? (
        <div className="card text-center py-12 text-sm text-brand-dark/50">Loading students...</div>
      ) : filtered.length === 0 ? (
        <div className="card text-center py-14">
          <Users size={36} className="mx-auto text-brand-dark/25 dark:text-zinc-600 mb-3" />
          <p className="font-semibold">No students found</p>
        </div>
      ) : (
        <div className="card p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-cream-200 dark:border-zinc-800">
                  <th className="table-header">Student</th>
                  <th className="table-header">Code</th>
                  <th className="table-header">Guardian / School</th>
                  <th className="table-header">Status</th>
                  <th className="table-header">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id} className="border-b border-cream-100 dark:border-zinc-800">
                    <td className="table-cell">
                      <div className="font-semibold">{s.profile?.full_name || 'Student'}</div>
                      <div className="text-xs text-brand-dark/55 dark:text-zinc-400">{s.profile?.email}</div>
                    </td>
                    <td className="table-cell font-mono text-xs text-brand-red font-semibold">
                      {s.student_code}
                    </td>
                    <td className="table-cell text-xs">
                      <div>{s.guardian_name || '—'} {s.guardian_phone ? `(${s.guardian_phone})` : ''}</div>
                      <div className="text-brand-dark/55 dark:text-zinc-400">{s.school_or_college || '—'}</div>
                    </td>
                    <td className="table-cell">
                      <span className="badge-cream text-xs capitalize">{s.membership?.status || 'active'}</span>
                    </td>
                    <td className="table-cell">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditTarget(s)
                            setEditForm({
                              guardian_name: s.guardian_name || '',
                              guardian_phone: s.guardian_phone || '',
                              school_or_college: s.school_or_college || '',
                              notes: s.notes || '',
                            })
                          }}
                          className="p-1.5 rounded-lg hover:bg-cream-100 dark:hover:bg-zinc-800 text-blue-600"
                          title="Edit"
                        >
                          <Edit3 size={14} />
                        </button>
                        {s.membership?.status !== 'active' ? (
                          <button
                            type="button"
                            onClick={() => setStatusTarget({ row: s, next: 'active' })}
                            className="p-1.5 rounded-lg hover:bg-green-50 text-green-600"
                            title="Activate"
                          >
                            <CheckCircle2 size={14} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setStatusTarget({ row: s, next: 'suspended' })}
                            className="p-1.5 rounded-lg hover:bg-red-50 text-red-600"
                            title="Suspend"
                          >
                            <UserX size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </PortalShell>
  )
}
