import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Bell, Check, Pin, Plus, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../../contexts/AuthContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { supabase } from '../../lib/supabase'
import ConfirmModal from '../ConfirmModal'
import { StaleRequestGuard } from '../../lib/requestGuard'
import type { Notice } from '../../types/database'

interface NoticesWorkspaceProps {
  mode: 'admin' | 'teacher' | 'student'
}

export default function NoticesWorkspace({ mode }: NoticesWorkspaceProps) {
  const { user, activeCentre } = useAuth()
  const { t } = useLanguage()

  const [notices, setNotices] = useState<Notice[]>([])
  const [readIds, setReadIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Notice | null>(null)
  const requestGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!requestGuardRef.current) requestGuardRef.current = new StaleRequestGuard()

  const [form, setForm] = useState({
    title: '',
    content: '',
    category: 'general' as Notice['category'],
    target_role: 'all' as 'all' | 'student' | 'teacher',
    is_pinned: false,
    is_published: true,
  })

  const fetchNotices = useCallback(async () => {
    if (!activeCentre || !user) return
    const req = requestGuardRef.current!.begin()
    setLoading(true)
    setErrorMsg(null)
    try {
      const [nRes, rRes] = await Promise.all([
        supabase
          .from('notices')
          .select('*')
          .eq('centre_id', activeCentre.id)
          .order('is_pinned', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase
          .from('notice_reads')
          .select('notice_id')
          .eq('centre_id', activeCentre.id)
          .eq('user_id', user.id),
      ])
      if (!req.isCurrent()) return
      if (nRes.error) throw nRes.error
      setNotices((nRes.data as Notice[]) || [])
      setReadIds(new Set(((rRes.data as Array<{ notice_id: string }>) || []).map((r) => r.notice_id)))
    } catch (err) {
      if (!req.isCurrent()) return
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load notices')
    } finally {
      if (req.isCurrent()) {
        setLoading(false)
      }
    }
  }, [activeCentre, user])

  useEffect(() => {
    const guard = requestGuardRef.current!
    fetchNotices()
    return () => {
      guard.invalidate()
    }
  }, [fetchNotices])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeCentre || !user) return
    setSaving(true)
    try {
      const { error } = await supabase.from('notices').insert([
        {
          centre_id: activeCentre.id,
          title: form.title.trim(),
          content: form.content.trim(),
          category: form.category,
          target_role: form.target_role,
          is_pinned: form.is_pinned,
          is_published: form.is_published,
          published_by: user.id,
        },
      ])
      if (error) throw error
      toast.success('Notice published!')
      setShowForm(false)
      setForm({
        title: '',
        content: '',
        category: 'general',
        target_role: 'all',
        is_pinned: false,
        is_published: true,
      })
      await fetchNotices()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save notice')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget || !activeCentre) return
    try {
      const { error } = await supabase
        .from('notices')
        .delete()
        .eq('id', deleteTarget.id)
        .eq('centre_id', activeCentre.id)
      if (error) throw error
      toast.success('Notice deleted')
      await fetchNotices()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setDeleteTarget(null)
    }
  }

  const markRead = async (noticeId: string) => {
    if (!activeCentre || !user || readIds.has(noticeId)) return
    setReadIds((prev) => new Set(prev).add(noticeId))
    await supabase
      .from('notice_reads')
      .upsert(
        { centre_id: activeCentre.id, notice_id: noticeId, user_id: user.id },
        { onConflict: 'notice_id,user_id' }
      )
  }

  return (
    <div className="space-y-5">
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={t('Delete Notice', 'নোটিশ মুছুন')}
        description={`Delete notice "${deleteTarget?.title || ''}"?`}
        confirmLabel={t('Delete', 'মুছুন')}
        cancelLabel={t('Cancel', 'বাতিল')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />

      {errorMsg && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {mode === 'admin' && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-brand-dark/70 dark:text-zinc-400">
            {notices.length} notice(s)
          </p>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="btn-primary py-2 px-4 text-sm"
          >
            <Plus size={16} /> {showForm ? 'Close' : 'New Notice'}
          </button>
        </div>
      )}

      {showForm && mode === 'admin' && (
        <form onSubmit={handleSave} className="card space-y-4 border-brand-red/30">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="label">Title *</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label">Target Audience</label>
              <select
                value={form.target_role}
                onChange={(e) =>
                  setForm((f) => ({ ...f, target_role: e.target.value as 'all' | 'student' | 'teacher' }))
                }
                className="input-field"
              >
                <option value="all">All Centre Members</option>
                <option value="student">Students Only</option>
                <option value="teacher">Teachers Only</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label">Content *</label>
            <textarea
              rows={4}
              value={form.content}
              onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
              className="input-field resize-none"
              required
            />
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_pinned}
                onChange={(e) => setForm((f) => ({ ...f, is_pinned: e.target.checked }))}
              />
              <span>Pin to top</span>
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_published}
                onChange={(e) => setForm((f) => ({ ...f, is_published: e.target.checked }))}
              />
              <span>Publish now</span>
            </label>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="btn-primary py-2 px-5 text-sm">
              {saving ? 'Publishing...' : 'Publish Notice'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="card text-center py-12 text-sm text-brand-dark/50">Loading notices...</div>
      ) : notices.length === 0 ? (
        <div className="card text-center py-14">
          <Bell size={36} className="mx-auto text-brand-dark/25 dark:text-zinc-600 mb-3" />
          <p className="font-semibold">No notices published</p>
        </div>
      ) : (
        <div className="space-y-3">
          {notices.map((n) => {
            const isRead = readIds.has(n.id)
            return (
              <div
                key={n.id}
                onClick={() => markRead(n.id)}
                className={`card cursor-pointer space-y-2 ${
                  n.is_pinned ? 'border-l-4 border-l-brand-red' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="badge-cream text-xs capitalize">{n.category}</span>
                      {n.is_pinned && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-red">
                          <Pin size={12} /> Pinned
                        </span>
                      )}
                      {isRead && mode !== 'admin' && (
                        <span className="inline-flex items-center gap-1 text-xs text-green-600">
                          <Check size={12} /> Read
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-base">{n.title}</h3>
                  </div>

                  {mode === 'admin' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setDeleteTarget(n)
                      }}
                      className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
                <p className="text-sm text-brand-dark/75 dark:text-zinc-300 whitespace-pre-wrap">
                  {n.content}
                </p>
                <div className="text-xs text-brand-dark/45 dark:text-zinc-500">
                  {new Date(n.notice_date || n.created_at).toLocaleDateString()}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
