import { useEffect, useState } from 'react'
import { AlertTriangle, Layers, Save } from 'lucide-react'
import toast from 'react-hot-toast'
import SuperAdminLayout from './SuperAdminLayout'
import { supabase } from '../../lib/supabase'
import { formatBdt } from '../../config/plans'
import type { SubscriptionPlan } from '../../types/database'

export default function SuperAdminPlans() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [editing, setEditing] = useState<SubscriptionPlan | null>(null)
  const [saving, setSaving] = useState(false)

  const loadPlans = async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const { data, error } = await supabase
        .from('subscription_plans')
        .select('*')
        .order('display_order', { ascending: true })
      if (error) throw error
      setPlans((data as SubscriptionPlan[]) || [])
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load subscription plans')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPlans()
  }, [])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editing) return
    setSaving(true)
    try {
      const { error } = await supabase
        .from('subscription_plans')
        .update({
          monthly_price_bdt: Number(editing.monthly_price_bdt),
          yearly_price_bdt: Number(editing.yearly_price_bdt),
          trial_days: Number(editing.trial_days),
          max_students: Number(editing.max_students),
          max_teachers: Number(editing.max_teachers),
          max_storage_mb: Number(editing.max_storage_mb),
          is_active: editing.is_active,
          updated_at: new Date().toISOString(),
        })
        .eq('id', editing.id)

      if (error) throw error
      toast.success('Plan updated!')
      setEditing(null)
      await loadPlans()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update plan')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SuperAdminLayout title="Subscription Plans">
      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {editing && (
        <form onSubmit={handleSave} className="card mb-6 space-y-4 border-brand-red/30">
          <h2 className="font-bold text-base">Edit Plan: {editing.name_en}</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="label">Monthly Price (BDT)</label>
              <input
                type="number"
                value={editing.monthly_price_bdt}
                onChange={(e) => setEditing({ ...editing, monthly_price_bdt: Number(e.target.value) })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label">Yearly Price (BDT)</label>
              <input
                type="number"
                value={editing.yearly_price_bdt}
                onChange={(e) => setEditing({ ...editing, yearly_price_bdt: Number(e.target.value) })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label">Trial Days</label>
              <input
                type="number"
                value={editing.trial_days}
                onChange={(e) => setEditing({ ...editing, trial_days: Number(e.target.value) })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label">Max Students</label>
              <input
                type="number"
                value={editing.max_students}
                onChange={(e) => setEditing({ ...editing, max_students: Number(e.target.value) })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label">Max Teachers</label>
              <input
                type="number"
                value={editing.max_teachers}
                onChange={(e) => setEditing({ ...editing, max_teachers: Number(e.target.value) })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label">Max Storage (MB)</label>
              <input
                type="number"
                value={editing.max_storage_mb}
                onChange={(e) => setEditing({ ...editing, max_storage_mb: Number(e.target.value) })}
                className="input-field"
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={editing.is_active}
              onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
            />
            <span>Plan active for new registrations</span>
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="btn-outline py-2 px-4 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary py-2 px-4 text-sm">
              <Save size={15} /> {saving ? 'Saving...' : 'Save Plan'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="card text-center py-12 text-sm text-brand-dark/50 dark:text-zinc-400">
          Loading plans...
        </div>
      ) : plans.length === 0 ? (
        <div className="card text-center py-12">
          <Layers size={36} className="mx-auto text-brand-dark/25 mb-3" />
          <p className="font-semibold">No plans loaded from database</p>
          <p className="text-xs text-brand-dark/60 dark:text-zinc-400 mt-1">
            Apply migration 0001 on your Shikkhangon Supabase project to seed Starter, Professional, and Business plans.
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-3 gap-5">
          {plans.map((p) => (
            <div key={p.id} className="card flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-lg font-bold">{p.name_en} ({p.name_bn})</h3>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${p.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                    {p.is_active ? 'Active' : 'Disabled'}
                  </span>
                </div>
                <div className="text-2xl font-extrabold text-brand-red mb-3">
                  {formatBdt(Number(p.monthly_price_bdt))}/mo
                </div>
                <div className="text-xs text-brand-dark/70 dark:text-zinc-400 space-y-1 mb-5">
                  <div>Yearly: {formatBdt(Number(p.yearly_price_bdt))}</div>
                  <div>Students Limit: {p.max_students}</div>
                  <div>Teachers Limit: {p.max_teachers}</div>
                  <div>Storage Limit: {p.max_storage_mb} MB</div>
                  <div>Trial: {p.trial_days} days</div>
                </div>
              </div>
              <button type="button" onClick={() => setEditing(p)} className="btn-outline py-2 text-sm w-full justify-center">
                Edit Plan
              </button>
            </div>
          ))}
        </div>
      )}
    </SuperAdminLayout>
  )
}
