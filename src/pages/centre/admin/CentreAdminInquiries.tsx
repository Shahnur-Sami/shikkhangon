import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, ClipboardList, Phone } from 'lucide-react'
import toast from 'react-hot-toast'
import PortalShell from '../../../components/portal/PortalShell'
import { useAuth } from '../../../contexts/AuthContext'
import { supabase } from '../../../lib/supabase'
import { StaleRequestGuard } from '../../../lib/requestGuard'
import type { TenantAdmissionInquiry } from '../../../types/database'

export default function CentreAdminInquiries() {
  const { activeCentre } = useAuth()
  const [inquiries, setInquiries] = useState<TenantAdmissionInquiry[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const requestGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!requestGuardRef.current) requestGuardRef.current = new StaleRequestGuard()

  const fetchInquiries = useCallback(async () => {
    if (!activeCentre) return
    const req = requestGuardRef.current!.begin()
    setLoading(true)
    setErrorMsg(null)
    try {
      const { data, error } = await supabase
        .from('admission_inquiries')
        .select('*')
        .eq('centre_id', activeCentre.id)
        .order('created_at', { ascending: false })
      if (!req.isCurrent()) return
      if (error) throw error
      setInquiries((data as TenantAdmissionInquiry[]) || [])
    } catch (err) {
      if (!req.isCurrent()) return
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load admission inquiries')
    } finally {
      if (req.isCurrent()) {
        setLoading(false)
      }
    }
  }, [activeCentre])

  useEffect(() => {
    const guard = requestGuardRef.current!
    fetchInquiries()
    return () => {
      guard.invalidate()
    }
  }, [fetchInquiries])

  const updateStatus = async (id: string, status: TenantAdmissionInquiry['status']) => {
    if (!activeCentre) return
    const { error } = await supabase
      .from('admission_inquiries')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('centre_id', activeCentre.id)
    if (error) {
      toast.error(error.message)
      return
    }
    toast.success('Inquiry updated')
    await fetchInquiries()
  }

  return (
    <PortalShell title="Admission Inquiries" subtitle={activeCentre?.name}>
      {errorMsg && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="card text-center py-12 text-sm text-brand-dark/50">Loading inquiries...</div>
      ) : inquiries.length === 0 ? (
        <div className="card text-center py-14">
          <ClipboardList size={36} className="mx-auto text-brand-dark/25 dark:text-zinc-600 mb-3" />
          <p className="font-semibold">No admission inquiries yet</p>
          <p className="text-xs text-brand-dark/60 dark:text-zinc-400 mt-1">
            Inquiries submitted from `/c/{activeCentre?.slug}` will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {inquiries.map((inq) => (
            <div key={inq.id} className="card flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="font-bold">{inq.student_name}</div>
                <div className="text-xs text-brand-dark/60 dark:text-zinc-400 flex items-center gap-2 mt-0.5">
                  <span className="inline-flex items-center gap-1"><Phone size={12} /> {inq.phone}</span>
                  {inq.class_interest && <span>· {inq.class_interest}</span>}
                  {inq.school_or_college && <span>· {inq.school_or_college}</span>}
                </div>
                {inq.message && <p className="text-xs text-brand-dark/75 dark:text-zinc-300 mt-1">{inq.message}</p>}
              </div>
              <select
                value={inq.status}
                onChange={(e) => updateStatus(inq.id, e.target.value as TenantAdmissionInquiry['status'])}
                className="input-field w-36 py-1.5 text-xs"
              >
                <option value="new">New</option>
                <option value="contacted">Contacted</option>
                <option value="enrolled">Enrolled</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          ))}
        </div>
      )}
    </PortalShell>
  )
}
