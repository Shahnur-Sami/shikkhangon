import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Lock, Save } from 'lucide-react'
import toast from 'react-hot-toast'
import PortalShell from '../../../components/portal/PortalShell'
import { useAuth } from '../../../contexts/AuthContext'
import { supabase } from '../../../lib/supabase'
import { StaleRequestGuard } from '../../../lib/requestGuard'
import type { StudentProfile } from '../../../types/database'

export default function StudentPortalProfile() {
  const { user, profile, activeCentre, refreshProfile } = useAuth()
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const requestGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!requestGuardRef.current) requestGuardRef.current = new StaleRequestGuard()
  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    guardian_name: '',
    guardian_phone: '',
    school_or_college: '',
  })

  useEffect(() => {
    if (!user || !activeCentre) return
    const guard = requestGuardRef.current!
    const load = async () => {
      const req = guard.begin()
      setLoading(true)
      setErrorMsg(null)
      try {
        const { data, error } = await supabase
          .from('student_profiles')
          .select('*')
          .eq('centre_id', activeCentre.id)
          .eq('user_id', user.id)
          .maybeSingle()
        if (!req.isCurrent()) return
        if (error) throw error
        const sp = (data as StudentProfile | null) ?? null
        setStudentProfile(sp)
        setForm({
          full_name: profile?.full_name || '',
          phone: profile?.phone || '',
          guardian_name: sp?.guardian_name || '',
          guardian_phone: sp?.guardian_phone || '',
          school_or_college: sp?.school_or_college || '',
        })
      } catch (err) {
        if (!req.isCurrent()) return
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load student profile')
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
  }, [user, activeCentre, profile?.full_name, profile?.phone])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || !activeCentre) return
    setSaving(true)
    try {
      const { error: pErr } = await supabase
        .from('profiles')
        .update({
          full_name: form.full_name.trim() || null,
          phone: form.phone.trim() || null,
        })
        .eq('id', user.id)
      if (pErr) throw pErr

      if (studentProfile) {
        const { error: spErr } = await supabase
          .from('student_profiles')
          .update({
            guardian_name: form.guardian_name.trim() || null,
            guardian_phone: form.guardian_phone.trim() || null,
            school_or_college: form.school_or_college.trim() || null,
          })
          .eq('id', studentProfile.id)
          .eq('user_id', user.id)
        if (spErr) throw spErr
      }

      await refreshProfile()
      toast.success('Profile updated!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <PortalShell title="My Student Profile" subtitle={activeCentre?.name}>
      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
          <AlertTriangle size={16} /> <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="card text-center py-12 text-sm text-brand-dark/50">Loading profile...</div>
      ) : (
        <form onSubmit={handleSave} className="card max-w-2xl space-y-5">
          <div className="p-4 rounded-xl bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800 flex items-center justify-between text-xs">
            <div>
              <div className="text-brand-dark/55 dark:text-zinc-400">Student Code</div>
              <div className="font-mono font-bold text-base text-brand-red">
                {studentProfile?.student_code || 'Pending Assignment'}
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-brand-dark/55 dark:text-zinc-400">
              <Lock size={12} /> Role & ID Locked
            </span>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Full Name *</label>
              <input type="text" value={form.full_name} onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))} className="input-field" required />
            </div>
            <div>
              <label className="label">Personal Phone</label>
              <input type="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className="input-field" />
            </div>
            <div>
              <label className="label">Guardian Name</label>
              <input type="text" value={form.guardian_name} onChange={(e) => setForm((f) => ({ ...f, guardian_name: e.target.value }))} className="input-field" />
            </div>
            <div>
              <label className="label">Guardian Phone</label>
              <input type="tel" value={form.guardian_phone} onChange={(e) => setForm((f) => ({ ...f, guardian_phone: e.target.value }))} className="input-field" />
            </div>
          </div>

          <div>
            <label className="label">School / College</label>
            <input type="text" value={form.school_or_college} onChange={(e) => setForm((f) => ({ ...f, school_or_college: e.target.value }))} className="input-field" />
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="btn-primary">
              <Save size={16} /> {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      )}
    </PortalShell>
  )
}
