import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Mail,
  RefreshCw,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import toast from 'react-hot-toast'
import ConfirmModal from '../../../components/ConfirmModal'
import PortalShell from '../../../components/portal/PortalShell'
import { useAuth } from '../../../contexts/AuthContext'
import { useLanguage } from '../../../contexts/LanguageContext'
import {
  MAX_JOIN_TEXT_LENGTH,
  mapCentreJoiningError,
  normalizeJoinTextInput,
} from '../../../lib/centreJoining'
import { StaleRequestGuard } from '../../../lib/requestGuard'
import { supabase } from '../../../lib/supabase'
import type {
  CentreJoinRequest,
  JoinRequestStatus,
  ReviewJoinRequestResult,
} from '../../../types/database'

type FilterStatus = JoinRequestStatus | 'all'

const STATUS_BADGE_CLASSES: Record<JoinRequestStatus, string> = {
  pending: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
  approved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
  rejected: 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300',
  cancelled: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
}

export default function CentreAdminJoinRequests() {
  const { activeCentre } = useAuth()
  const { lang, t } = useLanguage()

  const [filterStatus, setFilterStatus] = useState<FilterStatus>('pending')
  const [requests, setRequests] = useState<CentreJoinRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [approveTarget, setApproveTarget] = useState<CentreJoinRequest | null>(null)
  const [rejectTarget, setRejectTarget] = useState<CentreJoinRequest | null>(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [reviewing, setReviewing] = useState(false)

  const requestGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!requestGuardRef.current) requestGuardRef.current = new StaleRequestGuard()

  const isCentreActive = activeCentre?.status === 'active'

  const fetchRequests = useCallback(async () => {
    if (!activeCentre || !isCentreActive) {
      setRequests([])
      setLoading(false)
      setErrorMsg(null)
      return
    }

    const req = requestGuardRef.current!.begin()
    setLoading(true)
    setErrorMsg(null)
    try {
      const { data, error } = await supabase.rpc('get_centre_join_requests', {
        p_centre_id: activeCentre.id,
        p_status: filterStatus === 'all' ? null : filterStatus,
      })
      if (!req.isCurrent()) return
      if (error) throw error
      setRequests((data as CentreJoinRequest[] | null) ?? [])
    } catch (err) {
      if (!req.isCurrent()) return
      setErrorMsg(mapCentreJoiningError(err, lang))
    } finally {
      if (req.isCurrent()) {
        setLoading(false)
      }
    }
  }, [activeCentre, filterStatus, isCentreActive, lang])

  useEffect(() => {
    const guard = requestGuardRef.current!
    fetchRequests()
    return () => {
      guard.invalidate()
    }
  }, [fetchRequests])

  const handleConfirmApprove = async () => {
    if (!approveTarget || reviewing || !isCentreActive) return
    setReviewing(true)
    try {
      const { data, error } = await supabase.rpc('review_centre_join_request', {
        p_request_id: approveTarget.id,
        p_decision: 'approved',
        p_rejection_reason: null,
      })
      if (error) throw error
      const res = data as ReviewJoinRequestResult | null
      if (res?.student_code) {
        toast.success(
          t(
            `Student approved! Assigned ID: ${res.student_code}`,
            `শিক্ষার্থী অনুমোদিত! প্রদত্ত আইডি: ${res.student_code}`
          )
        )
      } else {
        toast.success(t('Join request approved!', 'জয়েন আবেদন অনুমোদিত হয়েছে!'))
      }
      setApproveTarget(null)
      await fetchRequests()
    } catch (err) {
      toast.error(mapCentreJoiningError(err, lang))
    } finally {
      setReviewing(false)
    }
  }

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rejectTarget || reviewing || !isCentreActive) return

    const reasonMeta = normalizeJoinTextInput(rejectionReason)
    if (reasonMeta.tooLong) {
      toast.error(
        t(
          `Rejection reason cannot exceed ${MAX_JOIN_TEXT_LENGTH} characters.`,
          `প্রত্যাখ্যানের কারণ ${MAX_JOIN_TEXT_LENGTH} অক্ষরের বেশি হতে পারবে না।`
        )
      )
      return
    }

    setReviewing(true)
    try {
      const { error } = await supabase.rpc('review_centre_join_request', {
        p_request_id: rejectTarget.id,
        p_decision: 'rejected',
        p_rejection_reason: reasonMeta.value,
      })
      if (error) throw error
      toast.success(t('Join request rejected.', 'জয়েন আবেদন প্রত্যাখ্যান করা হয়েছে।'))
      setRejectTarget(null)
      setRejectionReason('')
      await fetchRequests()
    } catch (err) {
      toast.error(mapCentreJoiningError(err, lang))
    } finally {
      setReviewing(false)
    }
  }

  const filterTabs: { key: FilterStatus; labelEn: string; labelBn: string }[] = [
    { key: 'pending', labelEn: 'Pending', labelBn: 'অপেক্ষমাণ' },
    { key: 'approved', labelEn: 'Approved', labelBn: 'অনুমোদিত' },
    { key: 'rejected', labelEn: 'Rejected', labelBn: 'প্রত্যাখ্যাত' },
    { key: 'cancelled', labelEn: 'Cancelled', labelBn: 'বাতিল' },
    { key: 'all', labelEn: 'All', labelBn: 'সকল' },
  ]

  const formatStatusLabel = (status: JoinRequestStatus) => {
    switch (status) {
      case 'pending':
        return t('Pending', 'অপেক্ষমাণ')
      case 'approved':
        return t('Approved', 'অনুমোদিত')
      case 'rejected':
        return t('Rejected', 'প্রত্যাখ্যাত')
      case 'cancelled':
        return t('Cancelled', 'বাতিল')
    }
  }

  const reasonMeta = normalizeJoinTextInput(rejectionReason)

  return (
    <PortalShell
      title={t('Self-Service Join Requests', 'স্ব-সেবা জয়েন আবেদন')}
      subtitle={activeCentre?.name}
    >
      <div className="space-y-5">
        {/* Top Action & Settings Link */}
        <div className="card flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-red/10 text-brand-red flex items-center justify-center flex-shrink-0">
              <UserPlus size={20} />
            </div>
            <div>
              <h2 className={`font-bold text-base ${lang === 'bn' ? 'bengali' : ''}`}>
                {t('Review Student & Teacher Join Requests', 'শিক্ষার্থী ও শিক্ষকদের জয়েন আবেদন পর্যালোচনা')}
              </h2>
              <p className={`text-xs text-brand-dark/65 dark:text-zinc-400 mt-0.5 ${lang === 'bn' ? 'bengali' : ''}`}>
                {t(
                  'Verify each applicant email and requested role carefully before granting portal access.',
                  'অ্যাক্সেস দেওয়ার আগে আবেদনকারীর ইমেইল ও কাঙ্ক্ষিত পদ সতর্কতার সাথে যাচাই করুন।'
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeCentre?.slug && (
              <Link
                to={`/c/${activeCentre.slug}/admin/settings`}
                className="btn-outline py-2 px-3 text-xs"
              >
                <KeyRound size={14} /> {t('Manage Joining Code', 'জয়েনিং কোড পরিচালনা')}
              </Link>
            )}
            <button
              type="button"
              onClick={fetchRequests}
              disabled={loading || !isCentreActive}
              className="btn-outline py-2 px-3 text-xs"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              {t('Refresh', 'রিফ্রেশ')}
            </button>
          </div>
        </div>

        {/* Inactive Centre Guard */}
        {!isCentreActive ? (
          <div className="card border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-3 text-sm text-amber-900 dark:text-amber-200">
            <AlertTriangle size={20} className="flex-shrink-0 mt-0.5" />
            <div>
              <p className={`font-bold ${lang === 'bn' ? 'bengali' : ''}`}>
                {t('Centre Activation Required', 'সেন্টার সক্রিয় থাকা প্রয়োজন')}
              </p>
              <p className={`text-xs mt-1 ${lang === 'bn' ? 'bengali' : ''}`}>
                {t(
                  'Self-service joining codes and join request approvals become available once your coaching centre status is active.',
                  'আপনার কোচিং সেন্টার অনুমোদিত ও সক্রিয় হওয়ার পর স্ব-সেবা জয়েনিং কোড এবং আবেদন অনুমোদন চালু হবে।'
                )}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Status Filters */}
            <div className="flex flex-wrap gap-2">
              {filterTabs.map((tab) => {
                const active = filterStatus === tab.key
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFilterStatus(tab.key)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-brand-red text-white border-brand-red'
                        : 'bg-white dark:bg-zinc-900 text-brand-dark dark:text-zinc-300 border-cream-300 dark:border-zinc-700 hover:bg-cream-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {lang === 'bn' ? tab.labelBn : tab.labelEn}
                  </button>
                )
              })}
            </div>

            {errorMsg && (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
                <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {loading ? (
              <div className="card text-center py-12 text-sm text-brand-dark/55 dark:text-zinc-400">
                {t('Loading join requests...', 'জয়েন আবেদনসমূহ লোড হচ্ছে...')}
              </div>
            ) : requests.length === 0 ? (
              <div className="card text-center py-14">
                <Users size={36} className="mx-auto text-brand-dark/25 dark:text-zinc-600 mb-3" />
                <p className={`font-semibold ${lang === 'bn' ? 'bengali' : ''}`}>
                  {t('No join requests in this category', 'এই তালিকায় কোনো জয়েন আবেদন নেই')}
                </p>
                <p className={`text-xs text-brand-dark/60 dark:text-zinc-400 mt-1 ${lang === 'bn' ? 'bengali' : ''}`}>
                  {t(
                    'Share your centre joining code from Branding & Settings so students and teachers can apply.',
                    'শিক্ষার্থী ও শিক্ষকদের আবেদন পাওয়ার জন্য ব্র্যান্ডিং ও সেটিংস থেকে আপনার জয়েনিং কোড শেয়ার করুন।'
                  )}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {requests.map((req) => {
                  const isTeacherReq = req.requested_role === 'teacher'
                  return (
                    <div
                      key={req.id}
                      className="card flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-base">
                            {req.requester_name?.trim() || req.requester_email}
                          </span>

                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              isTeacherReq
                                ? 'bg-violet-100 text-violet-800 dark:bg-violet-950/50 dark:text-violet-300'
                                : 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300'
                            }`}
                          >
                            {isTeacherReq ? <GraduationCap size={12} /> : <Users size={12} />}
                            {isTeacherReq ? t('Teacher', 'শিক্ষক') : t('Student', 'শিক্ষার্থী')}
                          </span>

                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${STATUS_BADGE_CLASSES[req.status]}`}
                          >
                            {formatStatusLabel(req.status)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-brand-dark/65 dark:text-zinc-400">
                          <span className="inline-flex items-center gap-1 break-all">
                            <Mail size={12} /> {req.requester_email}
                          </span>
                          <span>
                            · {t('Submitted:', 'আবেদন:')} {new Date(req.created_at).toLocaleString()}
                          </span>
                        </div>

                        {req.request_note && (
                          <p className="text-xs sm:text-sm text-brand-dark/80 dark:text-zinc-300 bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800 rounded-lg px-3 py-2">
                            {req.request_note}
                          </p>
                        )}

                        {req.status === 'rejected' && req.rejection_reason && (
                          <p className="text-xs text-red-700 dark:text-red-300">
                            <span className="font-semibold">{t('Rejection Reason:', 'প্রত্যাখ্যানের কারণ:')}</span>{' '}
                            {req.rejection_reason}
                          </p>
                        )}
                      </div>

                      {req.status === 'pending' && (
                        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => setApproveTarget(req)}
                            className="btn-primary py-2 px-3.5 text-xs"
                          >
                            <CheckCircle2 size={15} /> {t('Approve', 'অনুমোদন করুন')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectTarget(req)
                              setRejectionReason('')
                            }}
                            className="btn-outline py-2 px-3.5 text-xs text-red-600 border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/30"
                          >
                            <XCircle size={15} /> {t('Reject', 'প্রত্যাখ্যান')}
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Approve Confirmation Modal */}
      <ConfirmModal
        open={Boolean(approveTarget)}
        title={t('Approve Join Request?', 'জয়েন আবেদন অনুমোদন করবেন?')}
        description={
          approveTarget?.requested_role === 'teacher'
            ? t(
                `Approve "${approveTarget?.requester_name || approveTarget?.requester_email}" as a TEACHER? They will gain active Teacher membership in this centre.`,
                `"${approveTarget?.requester_name || approveTarget?.requester_email}"-কে শিক্ষক হিসেবে অনুমোদন করবেন? এর ফলে তিনি এই সেন্টারে সক্রিয় শিক্ষক সদস্যপদ পাবেন।`
              )
            : t(
                `Approve "${approveTarget?.requester_name || approveTarget?.requester_email}" as a STUDENT? This will activate their membership and generate a Student ID.`,
                `"${approveTarget?.requester_name || approveTarget?.requester_email}"-কে শিক্ষার্থী হিসেবে অনুমোদন করবেন? এতে তাদের সদস্যপদ ও শিক্ষার্থী আইডি তৈরি হবে।`
              )
        }
        confirmLabel={t('Confirm Approval', 'অনুমোদন নিশ্চিত করুন')}
        cancelLabel={t('Cancel', 'বাতিল')}
        loading={reviewing}
        onConfirm={handleConfirmApprove}
        onCancel={() => !reviewing && setApproveTarget(null)}
      />

      {/* Reject Confirmation + Optional Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-dark/60 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmReject}
            className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl max-w-md w-full border border-cream-200 dark:border-zinc-800 overflow-hidden"
          >
            <div className="p-5 flex items-start justify-between gap-3 border-b border-cream-100 dark:border-zinc-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-center justify-center flex-shrink-0">
                  <XCircle size={20} className="text-brand-red" />
                </div>
                <h3 className={`font-bold text-lg ${lang === 'bn' ? 'bengali' : ''}`}>
                  {t('Reject Join Request?', 'জয়েন আবেদন প্রত্যাখ্যান করবেন?')}
                </h3>
              </div>
              <button
                type="button"
                disabled={reviewing}
                onClick={() => setRejectTarget(null)}
                className="p-1.5 rounded-lg hover:bg-cream-100 dark:hover:bg-zinc-800"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <p className={`text-sm text-brand-dark/75 dark:text-zinc-300 ${lang === 'bn' ? 'bengali' : ''}`}>
                {t(
                  `Reject request from "${rejectTarget.requester_name || rejectTarget.requester_email}". They must wait 24 hours before reapplying.`,
                  `"${rejectTarget.requester_name || rejectTarget.requester_email}"-এর আবেদন প্রত্যাখ্যান করুন। পুনরায় আবেদন করতে তাকে ২৪ ঘণ্টা অপেক্ষা করতে হবে।`
                )}
              </p>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="rejection-reason" className={`label ${lang === 'bn' ? 'bengali' : ''}`}>
                    {t('Optional Rejection Reason', 'প্রত্যাখ্যানের কারণ (ঐচ্ছিক)')}
                  </label>
                  <span
                    className={`text-[11px] ${
                      reasonMeta.tooLong ? 'text-red-600 font-semibold' : 'text-brand-dark/50 dark:text-zinc-400'
                    }`}
                  >
                    {reasonMeta.length}/{MAX_JOIN_TEXT_LENGTH}
                  </span>
                </div>
                <textarea
                  id="rejection-reason"
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  maxLength={MAX_JOIN_TEXT_LENGTH + 50}
                  placeholder={t(
                    'e.g. Please contact office with admission receipt',
                    'যেমন: ভর্তি রসিদসহ অফিসে যোগাযোগ করুন'
                  )}
                  className="input-field resize-none text-sm"
                />
              </div>
            </div>

            <div className="px-5 py-4 bg-cream-50 dark:bg-zinc-950 border-t border-cream-100 dark:border-zinc-800 flex justify-end gap-3">
              <button
                type="button"
                disabled={reviewing}
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-lg border border-cream-300 dark:border-zinc-700 text-sm font-semibold"
              >
                {t('Cancel', 'বাতিল')}
              </button>
              <button
                type="submit"
                disabled={reviewing || reasonMeta.tooLong}
                className="px-4 py-2 rounded-lg bg-brand-red text-white text-sm font-semibold disabled:opacity-60"
              >
                {reviewing
                  ? t('Processing...', 'প্রক্রিয়া চলছে...')
                  : t('Confirm Rejection', 'প্রত্যাখ্যান নিশ্চিত করুন')}
              </button>
            </div>
          </form>
        </div>
      )}
    </PortalShell>
  )
}
