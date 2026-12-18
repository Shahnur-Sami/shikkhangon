import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, BookOpen, Plus, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import PortalShell from '../../../components/portal/PortalShell'
import { useAuth } from '../../../contexts/AuthContext'
import { supabase } from '../../../lib/supabase'
import { StaleRequestGuard } from '../../../lib/requestGuard'
import type { CentreClass, Subject } from '../../../types/database'

export default function CentreAdminSubjects() {
  const { activeCentre } = useAuth()
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [classes, setClasses] = useState<CentreClass[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [form, setForm] = useState({ name_en: '', name_bn: '', class_id: '', description: '' })
  const requestGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!requestGuardRef.current) requestGuardRef.current = new StaleRequestGuard()

  const fetchAll = useCallback(async () => {
    if (!activeCentre) return
    const req = requestGuardRef.current!.begin()
    setLoading(true)
    setErrorMsg(null)
    try {
      const [sRes, cRes] = await Promise.all([
        supabase.from('subjects').select('*').eq('centre_id', activeCentre.id).order('display_order'),
        supabase.from('classes').select('*').eq('centre_id', activeCentre.id).order('display_order'),
      ])
      if (!req.isCurrent()) return
      if (sRes.error) throw sRes.error
      if (cRes.error) throw cRes.error
      setSubjects((sRes.data as Subject[]) || [])
      setClasses((cRes.data as CentreClass[]) || [])
    } catch (err) {
      if (!req.isCurrent()) return
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load subjects')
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

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeCentre) return
    try {
      const { error } = await supabase.from('subjects').insert([
        {
          centre_id: activeCentre.id,
          name_en: form.name_en.trim(),
          name_bn: form.name_bn.trim() || form.name_en.trim(),
          class_id: form.class_id || null,
          description: form.description.trim() || null,
          display_order: subjects.length + 1,
        },
      ])
      if (error) throw error
      toast.success('Subject added!')
      setForm({ name_en: '', name_bn: '', class_id: '', description: '' })
      await fetchAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to add subject')
    }
  }

  const handleDelete = async (id: string) => {
    if (!activeCentre) return
    const { error } = await supabase
      .from('subjects')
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
    <PortalShell title="Subject Management" subtitle={activeCentre?.name}>
      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleAdd} className="card mb-6 space-y-3">
        <h3 className="font-bold text-base flex items-center gap-2"><Plus size={16} /> Add Subject</h3>
        <div className="grid sm:grid-cols-3 gap-3">
          <input
            type="text"
            placeholder="Subject Name (EN) *"
            value={form.name_en}
            onChange={(e) => setForm((f) => ({ ...f, name_en: e.target.value }))}
            className="input-field"
            required
          />
          <input
            type="text"
            placeholder="Subject Name (BN)"
            value={form.name_bn}
            onChange={(e) => setForm((f) => ({ ...f, name_bn: e.target.value }))}
            className="input-field bengali"
          />
          <select
            value={form.class_id}
            onChange={(e) => setForm((f) => ({ ...f, class_id: e.target.value }))}
            className="input-field"
          >
            <option value="">All Classes</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <input
          type="text"
          placeholder="Short Description (Optional)"
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          className="input-field"
        />
        <button type="submit" className="btn-primary py-2 px-4 text-sm">Save Subject</button>
      </form>

      {loading ? (
        <div className="card text-center py-10 text-sm text-brand-dark/50">Loading subjects...</div>
      ) : subjects.length === 0 ? (
        <div className="card text-center py-12">
          <BookOpen size={34} className="mx-auto text-brand-dark/25 mb-2" />
          <p className="font-semibold">No subjects created yet</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {subjects.map((s) => {
            const cls = classes.find((c) => c.id === s.class_id)
            return (
              <div key={s.id} className="card flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-bold">{s.name_en}</h4>
                  <p className="bengali text-sm text-brand-red">{s.name_bn}</p>
                  {cls && <span className="badge-cream text-xs mt-2">{cls.name}</span>}
                </div>
                <button type="button" onClick={() => handleDelete(s.id)} className="text-red-600 p-1">
                  <Trash2 size={14} />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </PortalShell>
  )
}
