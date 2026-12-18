import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CalendarCheck, CheckCircle2, Save } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../../contexts/AuthContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { supabase } from '../../lib/supabase'
import { StaleRequestGuard } from '../../lib/requestGuard'
import type {
  AttendanceRecord,
  AttendanceSession,
  AttendanceStatus,
  Batch,
  CentreClass,
  TeacherAssignment,
} from '../../types/database'

interface EnrolledStudentRow {
  student_membership_id: string
  class_id: string
  batch_id: string | null
  membership?: {
    id: string
    user?: { full_name: string | null; email: string } | null
  } | null
}

interface AttendanceWorkspaceProps {
  mode: 'admin' | 'teacher' | 'student'
}

export default function AttendanceWorkspace({ mode }: AttendanceWorkspaceProps) {
  const { user, activeCentre, activeMembership } = useAuth()
  const { t } = useLanguage()

  const [classes, setClasses] = useState<CentreClass[]>([])
  const [batches, setBatches] = useState<Batch[]>([])
  const [teacherAssignments, setTeacherAssignments] = useState<TeacherAssignment[]>([])
  const [enrollments, setEnrollments] = useState<EnrolledStudentRow[]>([])
  const [sessions, setSessions] = useState<AttendanceSession[]>([])
  const [studentRecords, setStudentRecords] = useState<AttendanceRecord[]>([])

  const [selectedClassId, setSelectedClassId] = useState('')
  const [selectedBatchId, setSelectedBatchId] = useState('')
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().split('T')[0])
  const [topic, setTopic] = useState('')
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({})
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const requestGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!requestGuardRef.current) requestGuardRef.current = new StaleRequestGuard()

  const fetchData = useCallback(async () => {
    if (!activeCentre || !user) return
    const req = requestGuardRef.current!.begin()
    setLoading(true)
    setErrorMsg(null)
    try {
      const [clsRes, batRes, taRes, sessRes] = await Promise.all([
        supabase
          .from('classes')
          .select('*')
          .eq('centre_id', activeCentre.id)
          .eq('is_active', true)
          .order('display_order'),
        supabase
          .from('batches')
          .select('*')
          .eq('centre_id', activeCentre.id)
          .eq('is_active', true),
        mode === 'teacher' && activeMembership
          ? supabase
              .from('teacher_assignments')
              .select('*')
              .eq('centre_id', activeCentre.id)
              .eq('teacher_membership_id', activeMembership.id)
              .eq('is_active', true)
          : Promise.resolve({ data: [], error: null }),
        supabase
          .from('attendance_sessions')
          .select('*')
          .eq('centre_id', activeCentre.id)
          .order('session_date', { ascending: false })
          .limit(20),
      ])

      if (!req.isCurrent()) return
      const firstErr = [clsRes, batRes, taRes, sessRes].find((r) => r.error)?.error
      if (firstErr) throw firstErr

      const clsList = (clsRes.data as CentreClass[]) || []
      setClasses(clsList)
      setBatches((batRes.data as Batch[]) || [])
      setTeacherAssignments((taRes.data as TeacherAssignment[]) || [])
      setSessions((sessRes.data as AttendanceSession[]) || [])

      if (mode === 'student' && activeMembership) {
        const { data: recData, error: recErr } = await supabase
          .from('attendance_records')
          .select('*')
          .eq('centre_id', activeCentre.id)
          .eq('student_membership_id', activeMembership.id)
          .order('created_at', { ascending: false })
        if (!req.isCurrent()) return
        if (recErr) throw recErr
        setStudentRecords((recData as AttendanceRecord[]) || [])
      } else {
        const { data: enrData, error: enrErr } = await supabase
          .from('student_enrollments')
          .select('student_membership_id, class_id, batch_id, membership:centre_memberships(id, user:profiles!centre_memberships_user_id_fkey(full_name, email))')
          .eq('centre_id', activeCentre.id)
          .eq('status', 'active')
        if (!req.isCurrent()) return
        if (enrErr) throw enrErr
        setEnrollments((enrData as unknown as EnrolledStudentRow[]) || [])
      }
    } catch (err) {
      if (!req.isCurrent()) return
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load attendance data')
    } finally {
      if (req.isCurrent()) {
        setLoading(false)
      }
    }
  }, [activeCentre, activeMembership, mode, user])

  useEffect(() => {
    const guard = requestGuardRef.current!
    fetchData()
    return () => {
      guard.invalidate()
    }
  }, [fetchData])

  const allowedClasses = useMemo(() => {
    if (mode !== 'teacher') return classes
    const ids = new Set(teacherAssignments.map((a) => a.class_id))
    return classes.filter((c) => ids.has(c.id))
  }, [classes, mode, teacherAssignments])

  useEffect(() => {
    if (!selectedClassId && allowedClasses.length > 0) {
      setSelectedClassId(allowedClasses[0].id)
    }
  }, [allowedClasses, selectedClassId])

  const filteredBatches = useMemo(
    () => batches.filter((b) => b.class_id === selectedClassId),
    [batches, selectedClassId]
  )

  const roster = useMemo(() => {
    const list = enrollments.filter(
      (e) =>
        e.class_id === selectedClassId &&
        (!selectedBatchId || e.batch_id === selectedBatchId)
    )
    const seen = new Set<string>()
    return list.filter((item) => {
      if (seen.has(item.student_membership_id)) return false
      seen.add(item.student_membership_id)
      return true
    })
  }, [enrollments, selectedClassId, selectedBatchId])

  useEffect(() => {
    const initial: Record<string, AttendanceStatus> = {}
    roster.forEach((r) => {
      initial[r.student_membership_id] = marks[r.student_membership_id] || 'present'
    })
    setMarks(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roster.length, selectedClassId, selectedBatchId])

  const handleSaveAttendance = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeCentre || !user || !selectedClassId) return
    if (roster.length === 0) {
      toast.error('No enrolled students in selected class/batch')
      return
    }

    setSaving(true)
    try {
      const { data: sessionData, error: sessErr } = await supabase
        .from('attendance_sessions')
        .insert([
          {
            centre_id: activeCentre.id,
            class_id: selectedClassId,
            batch_id: selectedBatchId || null,
            session_date: sessionDate,
            topic: topic.trim() || null,
            taken_by: user.id,
          },
        ])
        .select('*')
        .single()

      if (sessErr) throw sessErr

      const rows = roster.map((r) => ({
        centre_id: activeCentre.id,
        session_id: (sessionData as AttendanceSession).id,
        student_membership_id: r.student_membership_id,
        status: marks[r.student_membership_id] || 'present',
        recorded_by: user.id,
      }))

      const { error: recErr } = await supabase.from('attendance_records').insert(rows)
      if (recErr) throw recErr

      toast.success(t('Attendance saved!', 'উপস্থিতি সংরক্ষিত হয়েছে!'))
      setTopic('')
      await fetchData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save attendance')
    } finally {
      setSaving(false)
    }
  }

  if (mode === 'student') {
    const total = studentRecords.length
    const present = studentRecords.filter((r) => r.status === 'present').length
    const late = studentRecords.filter((r) => r.status === 'late').length
    const absent = studentRecords.filter((r) => r.status === 'absent').length
    const pct = total > 0 ? Math.round(((present + late) / total) * 100) : 0

    return (
      <div className="space-y-5">
        {errorMsg && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="stat-card"><div><div className="text-2xl font-bold">{pct}%</div><div className="text-xs text-brand-dark/60 dark:text-zinc-400">Attendance Rate</div></div></div>
          <div className="stat-card"><div><div className="text-2xl font-bold text-green-600">{present}</div><div className="text-xs text-brand-dark/60 dark:text-zinc-400">Present</div></div></div>
          <div className="stat-card"><div><div className="text-2xl font-bold text-amber-600">{late}</div><div className="text-xs text-brand-dark/60 dark:text-zinc-400">Late</div></div></div>
          <div className="stat-card"><div><div className="text-2xl font-bold text-red-600">{absent}</div><div className="text-xs text-brand-dark/60 dark:text-zinc-400">Absent</div></div></div>
        </div>

        <div className="card">
          <h3 className="font-bold text-base mb-4">Your Attendance History</h3>
          {loading ? (
            <p className="text-sm text-brand-dark/50 py-8 text-center">Loading...</p>
          ) : studentRecords.length === 0 ? (
            <div className="text-center py-10">
              <CalendarCheck size={34} className="mx-auto text-brand-dark/25 mb-2" />
              <p className="text-sm text-brand-dark/60 dark:text-zinc-400">No attendance records yet.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {studentRecords.map((r) => {
                const sess = sessions.find((s) => s.id === r.session_id)
                return (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800 flex items-center justify-between text-sm"
                  >
                    <div>
                      <div className="font-semibold">
                        {sess?.session_date || new Date(r.created_at).toLocaleDateString()}
                      </div>
                      {sess?.topic && (
                        <div className="text-xs text-brand-dark/60 dark:text-zinc-400">{sess.topic}</div>
                      )}
                    </div>
                    <span className="badge-cream text-xs capitalize">{r.status}</span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSaveAttendance} className="card space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-cream-200 dark:border-zinc-800">
          <CalendarCheck size={18} className="text-brand-red" />
          <h3 className="font-bold text-base">{t('Record Attendance', 'উপস্থিতি গ্রহণ করুন')}</h3>
        </div>

        <div className="grid sm:grid-cols-4 gap-3">
          <div>
            <label className="label">Class *</label>
            <select
              value={selectedClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value)
                setSelectedBatchId('')
              }}
              className="input-field"
              required
            >
              {allowedClasses.length === 0 && <option value="">No assigned classes</option>}
              {allowedClasses.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Batch</label>
            <select
              value={selectedBatchId}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              className="input-field"
            >
              <option value="">All Batches</option>
              {filteredBatches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Date *</label>
            <input
              type="date"
              value={sessionDate}
              onChange={(e) => setSessionDate(e.target.value)}
              className="input-field"
              required
            />
          </div>
          <div>
            <label className="label">Topic (Optional)</label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="input-field"
              placeholder="Lecture topic"
            />
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-brand-dark/50 py-6 text-center">Loading roster...</p>
        ) : roster.length === 0 ? (
          <div className="p-6 rounded-xl bg-cream-50 dark:bg-zinc-950 text-center text-sm text-brand-dark/60 dark:text-zinc-400">
            No active enrolled students found for the selected class/batch.
          </div>
        ) : (
          <div className="space-y-2">
            {roster.map((r) => {
              const current = marks[r.student_membership_id] || 'present'
              return (
                <div
                  key={r.student_membership_id}
                  className="p-3 rounded-xl bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold text-sm">
                      {r.membership?.user?.full_name || r.membership?.user?.email || 'Student'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(['present', 'absent', 'late', 'excused'] as AttendanceStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          setMarks((prev) => ({ ...prev, [r.student_membership_id]: st }))
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize transition-colors ${
                          current === st
                            ? 'bg-brand-dark text-white dark:bg-brand-red'
                            : 'bg-white dark:bg-zinc-900 border border-cream-300 dark:border-zinc-700'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        <div className="flex justify-end">
          <button type="submit" disabled={saving || roster.length === 0} className="btn-primary py-2 px-5 text-sm">
            <Save size={15} /> {saving ? 'Saving...' : 'Save Attendance Session'}
          </button>
        </div>
      </form>

      {/* Recent Sessions */}
      <div className="card">
        <h3 className="font-bold text-base mb-4">Recent Attendance Sessions</h3>
        {sessions.length === 0 ? (
          <p className="text-sm text-brand-dark/50 dark:text-zinc-400">No attendance sessions recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {sessions.map((s) => {
              const cls = classes.find((c) => c.id === s.class_id)
              return (
                <div
                  key={s.id}
                  className="p-3 rounded-xl bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={15} className="text-green-600" />
                    <span className="font-semibold">{cls?.name || 'Class'}</span>
                    {s.topic && <span className="text-brand-dark/60 dark:text-zinc-400">· {s.topic}</span>}
                  </div>
                  <span className="font-mono">{s.session_date}</span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
