import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, ChevronLeft, ChevronRight, CreditCard, Search } from 'lucide-react'
import SuperAdminLayout from './SuperAdminLayout'
import { supabase } from '../../lib/supabase'
import type { CentreSubscription } from '../../types/database'

interface SubscriptionRow extends Omit<CentreSubscription, 'plan'> {
  centre?: { name: string; slug: string } | null
  plan?: { name_en: string; code: string; monthly_price_bdt: number } | null
}

const PAGE_SIZE = 10

export default function SuperAdminSubscriptions() {
  const [rows, setRows] = useState<SubscriptionRow[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const fetchSubscriptions = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const from = (page - 1) * PAGE_SIZE
      const to = from + PAGE_SIZE - 1
      let query = supabase
        .from('centre_subscriptions')
        .select(
          '*, centre:coaching_centres(name, slug), plan:subscription_plans(name_en, code, monthly_price_bdt)',
          { count: 'exact' }
        )
        .order('created_at', { ascending: false })
        .range(from, to)

      if (statusFilter) query = query.eq('status', statusFilter)

      const { data, count, error } = await query
      if (error) throw error
      const list = (data as SubscriptionRow[]) || []
      const q = search.trim().toLowerCase()
      const filtered = q
        ? list.filter(
            (r) =>
              r.centre?.name?.toLowerCase().includes(q) ||
              r.centre?.slug?.toLowerCase().includes(q)
          )
        : list
      setRows(filtered)
      setTotalCount(count || 0)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load subscriptions')
    } finally {
      setLoading(false)
    }
  }, [page, statusFilter, search])

  useEffect(() => {
    fetchSubscriptions()
  }, [fetchSubscriptions])

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  return (
    <SuperAdminLayout title="Subscriptions Overview">
      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-dark/40" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter loaded subscriptions by centre name or slug..."
            className="input-field pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            setPage(1)
          }}
          className="input-field sm:w-48"
        >
          <option value="">All Statuses</option>
          <option value="trial">Trial</option>
          <option value="active">Active</option>
          <option value="past_due">Past Due</option>
          <option value="grace_period">Grace Period</option>
          <option value="expired">Expired</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {loading ? (
        <div className="card text-center py-12 text-sm text-brand-dark/50 dark:text-zinc-400">
          Loading subscriptions...
        </div>
      ) : rows.length === 0 ? (
        <div className="card text-center py-12">
          <CreditCard size={36} className="mx-auto text-brand-dark/25 dark:text-zinc-600 mb-3" />
          <p className="font-semibold">No subscriptions found</p>
          <p className="text-xs text-brand-dark/60 dark:text-zinc-400 mt-1">
            Subscriptions are created automatically when coaching centres register.
          </p>
        </div>
      ) : (
        <div className="card p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-cream-200 dark:border-zinc-800">
                  <th className="table-header">Centre</th>
                  <th className="table-header">Plan & Cycle</th>
                  <th className="table-header">Status</th>
                  <th className="table-header">Period End</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-cream-100 dark:border-zinc-800">
                    <td className="table-cell">
                      <div className="font-semibold">{r.centre?.name || '—'}</div>
                      <div className="text-xs font-mono text-brand-red">/{r.centre?.slug || '—'}</div>
                    </td>
                    <td className="table-cell text-xs">
                      <div className="font-semibold">{r.plan?.name_en || '—'}</div>
                      <div className="capitalize text-brand-dark/60 dark:text-zinc-400">{r.billing_cycle}</div>
                    </td>
                    <td className="table-cell">
                      <span className="badge-cream text-xs capitalize">{r.status.replace('_', ' ')}</span>
                    </td>
                    <td className="table-cell text-xs">
                      {new Date(r.current_period_end).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-cream-200 dark:border-zinc-800 flex items-center justify-between text-xs">
            <span>Page {page} of {totalPages} ({totalCount} total)</span>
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
