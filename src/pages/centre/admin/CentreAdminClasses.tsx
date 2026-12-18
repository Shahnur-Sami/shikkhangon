import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Layers, Plus, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import PortalShell from '../../../components/portal/PortalShell'
import ConfirmModal from '../../../components/ConfirmModal'
import { useAuth } from '../../../contexts/AuthContext'
import { supabase } from '../../../lib/supabase'
import { StaleRequestGuard } from '../../../lib/requestGuard'
import type { Batch, CentreClass } from '../../../types/database'

export default function CentreAdminClasses() {
  const { activeCentre } = useAuth()
  const [classes, setClasses] = useState<CentreClass[]>([])
  const [batches, setBatches] = useState<Batch[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'class' | 'batch'; id: string; name: string } | null>(null)
  const requestGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!requestGuardRef.current) requestGuardRef.current = new StaleRequestGuard()

  const [classForm, setClassForm] = useState({ name: '', name_bn: '', level: 'Academic' as CentreClass['level'] })
  const [batchForm, setBatchForm] = useState({ class_id: '', name: '', schedule_summary: '', room_or_link: '' })

  const fetchAll = useCallback(async () => {
    if (!activeCentre) return
    const req = requestGuardRef.current!.begin()
    setLoading(true)
    setErrorMsg(null)
    try {
      const [cRes, bRes] = await Promise.all([
        supabase.from('classes').select('*').eq('centre_id', activeCentre.id).order('display_order'),
        supabase.from('batches').select('*').eq('centre_id', activeCentre.id).order('created_at'),
      ])
      if (!req.isCurrent()) return
      if (cRes.error) throw cRes.error
      if (bRes.error) throw bRes.error
      const cls = (cRes.data as CentreClass[]) || []
      setClasses(cls)
      setBatches((bRes.data as Batch[]) || [])
      if (cls.length > 0 && !batchForm.class_id) {
        setBatchForm((f) => ({ ...f, class_id: cls[0].id }))
      }
    } catch (err) {
      if (!req.isCurrent()) return
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load classes & batches')
    } finally {
      if (req.isCurrent()) {
        setLoading(false)
      }
    }
  }, [activeCentre, batchForm.class_id])

  useEffect(() => {
    const guard = requestGuardRef.current!
    fetchAll()
    return () => {
      guard.invalidate()
    }
  }, [fetchAll])

  const addClass = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeCentre) return
    try {
      const { error } = await supabase.from('classes').insert([
        {
          centre_id: activeCentre.id,
          name: classForm.name.trim(),
          name_bn: classForm.name_bn.trim() || null,
          level: classForm.level,
          display_order: classes.length + 1,
        },
      ])
      if (error) throw error
      toast.success('Class created!')
      setClassForm({ name: '', name_bn: '', level: 'Academic' })
      await fetchAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create class')
    }
  }

  const addBatch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeCentre || !batchForm.class_id) return
    try {
      const { error } = await supabase.from('batches').insert([
        {
          centre_id: activeCentre.id,
          class_id: batchForm.class_id,
          name: batchForm.name.trim(),
          schedule_summary: batchForm.schedule_summary.trim() || null,
          room_or_link: batchForm.room_or_link.trim() || null,
        },
      ])
      if (error) throw error
      toast.success('Batch created!')
      setBatchForm((f) => ({ ...f, name: '', schedule_summary: '', room_or_link: '' }))
      await fetchAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create batch')
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget || !activeCentre) return
    try {
      const table = deleteTarget.type === 'class' ? 'classes' : 'batches'
      const { error } = await supabase
        .from(table)
        .delete()
        .eq('id', deleteTarget.id)
        .eq('centre_id', activeCentre.id)
      if (error) throw error
      toast.success('Deleted')
      await fetchAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setDeleteTarget(null)
    }
  }

  return (
    <PortalShell title="Classes & Batches" subtitle={activeCentre?.name}>
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Confirm Delete"
        description={`Delete ${deleteTarget?.type} "${deleteTarget?.name || ''}"?`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        <form onSubmit={addClass} className="card space-y-3">
          <h3 className="font-bold text-base flex items-center gap-2"><Plus size={16} /> Create Class</h3>
          <input
            type="text"
            value={classForm.name}
            onChange={(e) => setClassForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="Class Name (e.g. Class 9 Science) *"
            className="input-field"
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={classForm.name_bn}
              onChange={(e) => setClassForm((f) => ({ ...f, name_bn: e.target.value }))}
              placeholder="Bangla Name (Optional)"
              className="input-field bengali"
            />
            <select
              value={classForm.level}
              onChange={(e) => setClassForm((f) => ({ ...f, level: e.target.value as CentreClass['level'] }))}
              className="input-field"
            >
              <option value="Academic">Academic</option>
              <option value="SSC">SSC</option>
              <option value="HSC">HSC</option>
              <option value="Admission">Admission</option>
              <option value="Skill">Skill</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <button type="submit" className="btn-primary py-2 px-4 text-sm">Save Class</button>
        </form>

        <form onSubmit={addBatch} className="card space-y-3">
          <h3 className="font-bold text-base flex items-center gap-2"><Plus size={16} /> Create Batch</h3>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={batchForm.class_id}
              onChange={(e) => setBatchForm((f) => ({ ...f, class_id: e.target.value }))}
              className="input-field"
              required
            >
              <option value="">Select Class *</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input
              type="text"
              value={batchForm.name}
              onChange={(e) => setBatchForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Batch Name (e.g. Morning A) *"
              className="input-field"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={batchForm.schedule_summary}
              onChange={(e) => setBatchForm((f) => ({ ...f, schedule_summary: e.target.value }))}
              placeholder="Schedule (e.g. Sun-Tue 4 PM)"
              className="input-field"
            />
            <input
              type="text"
              value={batchForm.room_or_link}
              onChange={(e) => setBatchForm((f) => ({ ...f, room_or_link: e.target.value }))}
              placeholder="Room / Zoom Link"
              className="input-field"
            />
          </div>
          <button type="submit" className="btn-primary py-2 px-4 text-sm">Save Batch</button>
        </form>
      </div>

      {loading ? (
        <div className="card text-center py-10 text-sm text-brand-dark/50">Loading classes...</div>
      ) : classes.length === 0 ? (
        <div className="card text-center py-12">
          <Layers size={34} className="mx-auto text-brand-dark/25 mb-2" />
          <p className="font-semibold">No classes created yet</p>
        </div>
      ) : (
        <div className="space-y-4">
          {classes.map((c) => {
            const cBatches = batches.filter((b) => b.class_id === c.id)
            return (
              <div key={c.id} className="card space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-base">{c.name} {c.name_bn ? `(${c.name_bn})` : ''}</h4>
                    <span className="badge-cream text-xs">{c.level}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ type: 'class', id: c.id, name: c.name })}
                    className="text-red-600 p-1.5"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                {cBatches.length > 0 && (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 border-t border-cream-200 dark:border-zinc-800">
                    {cBatches.map((b) => (
                      <div key={b.id} className="p-3 rounded-xl bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-semibold">{b.name}</div>
                          {b.schedule_summary && <div className="text-brand-dark/55 dark:text-zinc-400">{b.schedule_summary}</div>}
                        </div>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ type: 'batch', id: b.id, name: b.name })}
                          className="text-red-600 p-1"
                        >
                          <Trash2 size={13} />
                        </button>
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
