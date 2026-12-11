import { useEffect, useState } from 'react'
import { AlertTriangle, Info, Receipt } from 'lucide-react'
import SuperAdminLayout from './SuperAdminLayout'
import { supabase } from '../../lib/supabase'
import { formatBdt } from '../../config/plans'
import type { SubscriptionPayment } from '../../types/database'

interface PaymentRow extends SubscriptionPayment {
  centre?: { name: string; slug: string } | null
}

/**
 * Read-only subscription payments placeholder.
 * Payment processing & bKash/Nagad verification are deferred to a later phase.
 */
export default function SuperAdminPayments() {
  const [payments, setPayments] = useState<PaymentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    supabase
      .from('subscription_payments')
      .select('*, centre:coaching_centres(name, slug)')
      .order('created_at', { ascending: false })
      .limit(25)
      .then(({ data, error }) => {
        if (error) setErrorMsg(error.message)
        setPayments((data as PaymentRow[]) || [])
        setLoading(false)
      })
  }, [])

  return (
    <SuperAdminLayout title="Subscription Payments (Read-Only)">
      <div className="mb-5 p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 flex items-start gap-3 text-xs text-blue-800 dark:text-blue-300">
        <Info size={18} className="flex-shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">Read-Only Phase 2 Preview</p>
          <p className="mt-0.5">
            Online payment processing (bKash, Nagad, gateway webhooks) and manual verification actions will be enabled in Phase 6.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="card text-center py-12 text-sm text-brand-dark/50 dark:text-zinc-400">
          Loading payment records...
        </div>
      ) : payments.length === 0 ? (
        <div className="card text-center py-14">
          <Receipt size={36} className="mx-auto text-brand-dark/25 dark:text-zinc-600 mb-3" />
          <p className="font-semibold">No subscription payment records yet</p>
          <p className="text-xs text-brand-dark/60 dark:text-zinc-400 mt-1">
            Payment transactions submitted via bKash, Nagad, or bank transfer will appear here once enabled.
          </p>
        </div>
      ) : (
        <div className="card p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-cream-200 dark:border-zinc-800">
                  <th className="table-header">Centre</th>
                  <th className="table-header">Amount</th>
                  <th className="table-header">Method & Ref</th>
                  <th className="table-header">Status</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-b border-cream-100 dark:border-zinc-800">
                    <td className="table-cell font-semibold">{p.centre?.name || '—'}</td>
                    <td className="table-cell font-bold">{formatBdt(Number(p.amount_bdt))}</td>
                    <td className="table-cell text-xs">
                      <span className="uppercase">{p.payment_method}</span> · {p.transaction_id || '—'}
                    </td>
                    <td className="table-cell">
                      <span className="badge-cream text-xs">{p.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </SuperAdminLayout>
  )
}
