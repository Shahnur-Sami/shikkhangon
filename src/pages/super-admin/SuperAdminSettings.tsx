import { useEffect, useState } from 'react'
import { AlertTriangle, Save, Settings } from 'lucide-react'
import toast from 'react-hot-toast'
import SuperAdminLayout from './SuperAdminLayout'
import { supabase } from '../../lib/supabase'
import type { PlatformSetting } from '../../types/database'

export default function SuperAdminSettings() {
  const [settings, setSettings] = useState<PlatformSetting[]>([])
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const loadSettings = async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const { data, error } = await supabase
        .from('platform_settings')
        .select('*')
        .order('key', { ascending: true })
      if (error) throw error
      const rows = (data as PlatformSetting[]) || []
      setSettings(rows)
      const nextDrafts: Record<string, string> = {}
      rows.forEach((r) => {
        nextDrafts[r.key] = JSON.stringify(r.value_json)
      })
      setDrafts(nextDrafts)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load platform settings')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadSettings()
  }, [])

  const saveSetting = async (key: string) => {
    setSavingKey(key)
    try {
      const parsed = JSON.parse(drafts[key] || 'null')
      const { error } = await supabase
        .from('platform_settings')
        .update({ value_json: parsed, updated_at: new Date().toISOString() })
        .eq('key', key)
      if (error) throw error
      toast.success(`Saved setting: ${key}`)
      await loadSettings()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid JSON or permission denied')
    } finally {
      setSavingKey(null)
    }
  }

  return (
    <SuperAdminLayout title="Platform Settings">
      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="card text-center py-12 text-sm text-brand-dark/50 dark:text-zinc-400">
          Loading platform settings...
        </div>
      ) : settings.length === 0 ? (
        <div className="card text-center py-12">
          <Settings size={36} className="mx-auto text-brand-dark/25 dark:text-zinc-600 mb-3" />
          <p className="font-semibold">No platform settings found</p>
        </div>
      ) : (
        <div className="space-y-4 max-w-3xl">
          {settings.map((s) => (
            <div key={s.key} className="card space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-mono text-sm font-bold">{s.key}</div>
                  {s.description && (
                    <div className="text-xs text-brand-dark/60 dark:text-zinc-400">{s.description}</div>
                  )}
                </div>
                <span className="badge-cream text-xs">{s.is_public ? 'Public' : 'Private'}</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={drafts[s.key] ?? ''}
                  onChange={(e) => setDrafts((d) => ({ ...d, [s.key]: e.target.value }))}
                  className="input-field font-mono text-xs flex-1"
                />
                <button
                  type="button"
                  disabled={savingKey === s.key}
                  onClick={() => saveSetting(s.key)}
                  className="btn-primary py-2 px-4 text-xs"
                >
                  <Save size={14} /> {savingKey === s.key ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </SuperAdminLayout>
  )
}
