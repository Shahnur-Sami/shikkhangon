import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Ban, Building2, CheckCircle2, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import toast from 'react-hot-toast'
import SuperAdminLayout from './SuperAdminLayout'
import { supabase } from '../../lib/supabase'
import { formatCentreStatusLabel } from '../../lib/centreValidation'
import type { CentreStatus, CoachingCentre } from '../../types/database'

const PAGE_SIZE = 10

interface SuperAdminCentresProps {
  title: string
  fixedStatus?: CentreStatus
}

export default function SuperAdminCentres({ title, fixedStatus }: SuperAdminCentresProps) {
  const [centres, setCentres] = useState<CoachingCentre[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>(fixedStatus || '')
  const [typeFilter, setTypeFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [suspendTarget, setSuspendTarget] = useState<CoachingCentre | null>(null)
  const [suspendReason, setSuspendReason] = useState('')
  const [actingId, setActingId] = useState<string | null>(null)

  useEffect(() => {
    setStatusFilter(fixedStatus || '')
    setPage(1)
  }, [fixedStatus])

  const fetchCentres = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const from = (page - 1) * PAGE_SIZE
      const to = from + PAGE_SIZE - 1
      let query = supabase
        .from('coaching_centres')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(from, to)

      if (statusFilter) query = query.eq('status', statusFilter)
      if (typeFilter) query = query.eq('centre_type', typeFilter)
      if (search.trim()) {
        const q = search.trim()
        query = query.or(`name.ilike.%${q}%,slug.ilike.%${q}%,district.ilike.%${q}%,email.ilike.%${q}%`)
      }

      const { data, count, error } = await query
      if (error) throw error
      setCentres((data as CoachingCentre[]) || [])
      setTotalCount(count || 0)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load coaching centres')
      setCentres([])
    } finally {
      setLoading(false)
    }
  }, [page, search, statusFilter, typeFilter])

  useEffect(() => {
    fetchCentres()
  }, [fetchCentres])

  const changeStatus = async (centreId: string, nextStatus: CentreStatus, reason?: string) => {
    setActingId(centreId)
    try {
      const { error } = await supabase.rpc('set_coaching_centre_status', {
        p_centre_id: centreId,
        p_status: nextStatus,
        p_reason: reason?.trim() || null,
      })
      if (error) throw error
      toast.success(`Centre status updated to ${nextStatus}`)
      setSuspendTarget(null)
      setSuspendReason('')
      await fetchCentres()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Status update failed')
    } finally {
      setActingId(null)
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  return (
    <SuperAdminLayout title={title}>
      {/* Suspend Reason Modal */}
      {suspendTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="card max-w-md w-full space-y-4">
            <h3 className="text-lg font-bold">Suspend {suspendTarget.name}?</h3>
            <p className="text-xs text-brand-dark/70 dark:text-zinc-400">
              Suspended centres are immediately blocked from academic operations via PostgreSQL RLS.
            </p>
            <textarea
              rows={3}
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              className="input-field resize-none"
              placeholder="Reason for suspension (optional)"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setSuspendTarget(null)
                  setSuspendReason('')
                }}
                className="btn-outline py-2 px-4 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actingId === suspendTarget.id}
                onClick={() => changeStatus(suspendTarget.id, 'suspended', suspendReason)}
                className="btn-primary py-2 px-4 text-sm"
              >
                Confirm Suspend
              </button>
            </div>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-dark/40" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="Search by centre name, slug, district, or email..."
            className="input-field pl-9"
          />
        </div>

        {!fixedStatus && (
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(1)
            }}
            className="input-field sm:w-44"
          >
            <option value="">All Statuses</option>
            <option value="pending_approval">Pending Approval</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="deactivated">Deactivated</option>
          </select>
        )}

        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value)
            setPage(1)
          }}
          className="input-field sm:w-44"
        >
          <option value="">All Types</option>
          <option value="academic">Academic</option>
          <option value="admission">Admission</option>
          <option value="online">Online</option>
          <option value="general">General</option>
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <div className="card text-center py-14 text-sm text-brand-dark/50 dark:text-zinc-400">
          Loading coaching centres...
        </div>
      ) : centres.length === 0 ? (
        <div className="card text-center py-14">
          <Building2 size={36} className="mx-auto text-brand-dark/25 dark:text-zinc-600 mb-3" />
          <p className="font-semibold">No coaching centres found</p>
          <p className="text-xs text-brand-dark/60 dark:text-zinc-400 mt-1">
            Adjust your filters or wait for new centre registrations.
          </p>
        </div>
      ) : (
        <div className="card p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-cream-200 dark:border-zinc-800">
                  <th className="table-header">Centre</th>
                  <th className="table-header">Owner & Contact</th>
                  <th className="table-header">Type & Location</th>
                  <th className="table-header">Status</th>
                  <th className="table-header">Actions</th>
                </tr>
              </thead>
              <tbody>
                {centres.map((c) => {
                  const meta = formatCentreStatusLabel(c.status)
                  const badgeTone =
                    meta.tone === 'green'
                      ? 'bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-300'
                      : meta.tone === 'amber'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                      : meta.tone === 'red'
                      ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                      : 'bg-gray-100 text-gray-700 dark:bg-zinc-800 dark:text-zinc-300'
                  return (
                    <tr key={c.id} className="border-b border-cream-100 dark:border-zinc-800">
                      <td className="table-cell">
                        <div className="font-semibold">{c.name}</div>
                        <div className="text-xs font-mono text-brand-red">/{c.slug}</div>
                      </td>
                      <td className="table-cell text-xs">
                        <div className="font-medium">{c.owner_name || '—'}</div>
                        <div className="text-brand-dark/60 dark:text-zinc-400">
                          {c.email || '—'} · {c.phone_1 || '—'}
                        </div>
                      </td>
                      <td className="table-cell text-xs">
                        <div className="capitalize font-medium">{c.centre_type}</div>
                        <div className="text-brand-dark/60 dark:text-zinc-400">{c.district || '—'}</div>
                      </td>
                      <td className="table-cell">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${badgeTone}`}>
                          {meta.en}
                        </span>
                      </td>
                      <td className="table-cell">
                        <div className="flex items-center gap-2">
                          {c.status !== 'active' && (
                            <button
                              type="button"
                              disabled={actingId === c.id}
                              onClick={() => changeStatus(c.id, 'active')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-green-50 dark:bg-green-950/50 text-green-700 dark:text-green-300 text-xs font-semibold hover:bg-green-100"
                            >
                              <CheckCircle2 size={13} /> {c.status === 'pending_approval' ? 'Approve' : 'Activate'}
                            </button>
                          )}
                          {c.status === 'active' && (
                            <button
                              type="button"
                              disabled={actingId === c.id}
                              onClick={() => setSuspendTarget(c)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 text-xs font-semibold hover:bg-red-100"
                            >
                              <Ban size={13} /> Suspend
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-cream-200 dark:border-zinc-800 flex items-center justify-between text-xs">
            <span>
              Page {page} of {totalPages} ({totalCount} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="p-1.5 rounded border border-cream-300 dark:border-zinc-700 disabled:opacity-40"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="p-1.5 rounded border border-cream-300 dark:border-zinc-700 disabled:opacity-40"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </SuperAdminLayout>
  )
}
