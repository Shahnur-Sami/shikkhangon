import { useCallback, useEffect, useState } from 'react'
import { Activity, AlertTriangle, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import SuperAdminLayout from './SuperAdminLayout'
import { supabase } from '../../lib/supabase'
import type { AuditLog } from '../../types/database'

const PAGE_SIZE = 15

export default function SuperAdminAuditLogs() {
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [actionSearch, setActionSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const fetchLogs = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const from = (page - 1) * PAGE_SIZE
      const to = from + PAGE_SIZE - 1
      let query = supabase
        .from('audit_logs')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(from, to)

      if (actionSearch.trim()) {
        query = query.ilike('action', `%${actionSearch.trim()}%`)
      }

      const { data, count, error } = await query
      if (error) throw error
      setLogs((data as AuditLog[]) || [])
      setTotalCount(count || 0)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load audit logs')
    } finally {
      setLoading(false)
    }
  }, [page, actionSearch])

  useEffect(() => {
    fetchLogs()
  }, [fetchLogs])

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  return (
    <SuperAdminLayout title="Platform Audit Logs">
      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="relative max-w-md mb-5">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-dark/40" />
        <input
          type="text"
          value={actionSearch}
          onChange={(e) => {
            setActionSearch(e.target.value)
            setPage(1)
          }}
          placeholder="Search action (e.g. centre.registered)..."
          className="input-field pl-9"
        />
      </div>

      {loading ? (
        <div className="card text-center py-12 text-sm text-brand-dark/50 dark:text-zinc-400">
          Loading audit logs...
        </div>
      ) : logs.length === 0 ? (
        <div className="card text-center py-12">
          <Activity size={36} className="mx-auto text-brand-dark/25 dark:text-zinc-600 mb-3" />
          <p className="font-semibold">No audit logs found</p>
        </div>
      ) : (
        <div className="card p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-cream-200 dark:border-zinc-800">
                  <th className="table-header">Action</th>
                  <th className="table-header">Target</th>
                  <th className="table-header">Metadata</th>
                  <th className="table-header">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className="border-b border-cream-100 dark:border-zinc-800">
                    <td className="table-cell font-mono text-xs text-brand-red font-semibold">{log.action}</td>
                    <td className="table-cell text-xs">{log.target_table || '—'}</td>
                    <td className="table-cell font-mono text-[11px] max-w-xs truncate">
                      {JSON.stringify(log.metadata)}
                    </td>
                    <td className="table-cell text-xs">
                      {new Date(log.created_at).toLocaleString()}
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
