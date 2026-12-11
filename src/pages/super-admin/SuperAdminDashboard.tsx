import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Layers,
} from 'lucide-react'
import toast from 'react-hot-toast'
import SuperAdminLayout from './SuperAdminLayout'
import { supabase } from '../../lib/supabase'
import { useLanguage } from '../../contexts/LanguageContext'
import type { AuditLog, CoachingCentre } from '../../types/database'

export default function SuperAdminDashboard() {
  const { t } = useLanguage()
  const [loading, setLoading] = useState(true)
  const [backendError, setBackendError] = useState<string | null>(null)
  const [stats, setStats] = useState({
    totalCentres: 0,
    pendingCentres: 0,
    activeCentres: 0,
    suspendedCentres: 0,
    activeSubscriptions: 0,
    plansCount: 0,
  })
  const [pendingList, setPendingList] = useState<CoachingCentre[]>([])
  const [recentLogs, setRecentLogs] = useState<AuditLog[]>([])

  const loadOverview = async () => {
    setLoading(true)
    setBackendError(null)
    try {
      const results = await Promise.all([
        supabase.from('coaching_centres').select('id', { count: 'exact', head: true }),
        supabase
          .from('coaching_centres')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'pending_approval'),
        supabase
          .from('coaching_centres')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'active'),
        supabase
          .from('coaching_centres')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'suspended'),
        supabase
          .from('centre_subscriptions')
          .select('id', { count: 'exact', head: true })
          .in('status', ['trial', 'active']),
        supabase.from('subscription_plans').select('id', { count: 'exact', head: true }),
        supabase
          .from('coaching_centres')
          .select('*')
          .eq('status', 'pending_approval')
          .order('created_at', { ascending: false })
          .limit(5),
        supabase
          .from('audit_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(6),
      ])

      const firstError = results.find((r) => r.error)?.error
      if (firstError) {
        setBackendError(firstError.message)
      }

      const [tot, pend, act, susp, subs, plans, pendRows, logsRows] = results
      setStats({
        totalCentres: tot.count || 0,
        pendingCentres: pend.count || 0,
        activeCentres: act.count || 0,
        suspendedCentres: susp.count || 0,
        activeSubscriptions: subs.count || 0,
        plansCount: plans.count || 0,
      })
      setPendingList((pendRows.data as CoachingCentre[]) || [])
      setRecentLogs((logsRows.data as AuditLog[]) || [])
    } catch (err) {
      setBackendError(err instanceof Error ? err.message : 'Unable to reach Supabase backend')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadOverview()
  }, [])

  const handleQuickApprove = async (centreId: string) => {
    try {
      const { error } = await supabase.rpc('set_coaching_centre_status', {
        p_centre_id: centreId,
        p_status: 'active',
        p_reason: null,
      })
      if (error) throw error
      toast.success('Coaching centre approved!')
      await loadOverview()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Approval failed')
    }
  }

  const cards = [
    { icon: Building2, label: t('Total Centres', 'মোট সেন্টার'), value: stats.totalCentres, to: '/super-admin/centres', color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/40' },
    { icon: Clock, label: t('Pending Approvals', 'অনুমোদন বাকি'), value: stats.pendingCentres, to: '/super-admin/approvals', color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/40' },
    { icon: CheckCircle2, label: t('Active Centres', 'সক্রিয় সেন্টার'), value: stats.activeCentres, to: '/super-admin/active-centres', color: 'text-green-600 bg-green-50 dark:bg-green-950/40' },
    { icon: Ban, label: t('Suspended Centres', 'স্থগিত সেন্টার'), value: stats.suspendedCentres, to: '/super-admin/suspended-centres', color: 'text-red-600 bg-red-50 dark:bg-red-950/40' },
    { icon: CreditCard, label: t('Active Subscriptions', 'সক্রিয় সাবস্ক্রিপশন'), value: stats.activeSubscriptions, to: '/super-admin/subscriptions', color: 'text-purple-600 bg-purple-50 dark:bg-purple-950/40' },
    { icon: Layers, label: t('Subscription Plans', 'প্ল্যান সংখ্যা'), value: stats.plansCount, to: '/super-admin/plans', color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40' },
  ]

  return (
    <SuperAdminLayout title={t('Platform Overview', 'প্ল্যাটফর্ম ওভারভিউ')}>
      {backendError && (
        <div className="mb-6 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={18} className="flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Live backend not connected yet</p>
            <p className="mt-0.5">{backendError}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        {cards.map((c) => (
          <Link key={c.to} to={c.to} className="stat-card hover:shadow-md transition-all">
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${c.color}`}>
              <c.icon size={22} />
            </div>
            <div>
              <div className="text-2xl font-bold">{loading ? '—' : c.value}</div>
              <div className="text-sm text-brand-dark/65 dark:text-zinc-400">{c.label}</div>
            </div>
          </Link>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Pending Centre Approvals */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-base">{t('Pending Centre Approvals', 'অনুমোদনের অপেক্ষায় থাকা সেন্টার')}</h2>
            <Link to="/super-admin/approvals" className="text-xs font-semibold text-brand-red hover:underline">
              View all →
            </Link>
          </div>
          {loading ? (
            <p className="text-sm text-brand-dark/50 dark:text-zinc-400 py-8 text-center">Loading...</p>
          ) : pendingList.length === 0 ? (
            <p className="text-sm text-brand-dark/50 dark:text-zinc-400 py-8 text-center">
              No coaching centres pending approval.
            </p>
          ) : (
            <div className="space-y-3">
              {pendingList.map((centre) => (
                <div
                  key={centre.id}
                  className="p-3 rounded-xl bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-sm truncate">{centre.name}</p>
                    <p className="text-xs text-brand-dark/55 dark:text-zinc-400 font-mono truncate">
                      /{centre.slug} · {centre.district || 'BD'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleQuickApprove(centre.id)}
                    className="btn-primary py-1.5 px-3 text-xs flex-shrink-0"
                  >
                    Approve
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Audit Logs */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-base flex items-center gap-2">
              <Activity size={17} className="text-brand-red" />
              {t('Recent Audit Logs', 'সাম্প্রতিক অডিট লগ')}
            </h2>
            <Link to="/super-admin/audit-logs" className="text-xs font-semibold text-brand-red hover:underline">
              View all →
            </Link>
          </div>
          {loading ? (
            <p className="text-sm text-brand-dark/50 dark:text-zinc-400 py-8 text-center">Loading...</p>
          ) : recentLogs.length === 0 ? (
            <p className="text-sm text-brand-dark/50 dark:text-zinc-400 py-8 text-center">
              No audit log events recorded yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {recentLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800 text-xs flex items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-mono font-semibold text-brand-red">{log.action}</span>
                    <div className="text-brand-dark/55 dark:text-zinc-400 mt-0.5">
                      {log.target_table || 'system'}
                    </div>
                  </div>
                  <span className="text-brand-dark/45 dark:text-zinc-500 flex-shrink-0">
                    {new Date(log.created_at).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </SuperAdminLayout>
  )
}
