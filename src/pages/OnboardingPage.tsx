import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Globe,
  KeyRound,
  LogOut,
  MailCheck,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import toast from 'react-hot-toast'
import ConfirmModal from '../components/ConfirmModal'
import { BRAND } from '../config/brand'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { getCentrePortalPath, ROUTES } from '../lib/authRouting'
import {
  isAllowedJoinRole,
  isValidJoiningCodeFormat,
  MAX_JOIN_TEXT_LENGTH,
  mapCentreJoiningError,
  normalizeJoiningCode,
  normalizeJoinTextInput,
} from '../lib/centreJoining'
import { StaleRequestGuard } from '../lib/requestGuard'
import { supabase } from '../lib/supabase'
import type {
  CentreLookupPreview,
  JoinRequestRole,
  JoinRequestStatus,
  MyJoinRequest,
} from '../types/database'

const STATUS_BADGE_CLASSES: Record<JoinRequestStatus, string> = {
  pending: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
  approved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
  rejected: 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300',
  cancelled: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
}

export default function OnboardingPage() {
  const {
    user,
    profile,
    memberships,
    isEmailVerified,
    isSuperAdmin,
    refreshProfile,
    resendVerificationEmail,
    setActiveCentre,
    signOut,
  } = useAuth()
  const { lang, toggleLang, t } = useLanguage()
  const navigate = useNavigate()

  // Joining-code discovery & submission state
  const [codeInput, setCodeInput] = useState('')
  const [searchingCode, setSearchingCode] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [matchedCentre, setMatchedCentre] = useState<CentreLookupPreview | null>(null)
  const [lookupAttempted, setLookupAttempted] = useState(false)
  const [requestedRole, setRequestedRole] = useState<JoinRequestRole>('student')
  const [requestNote, setRequestNote] = useState('')
  const [submittingRequest, setSubmittingRequest] = useState(false)

  // My join requests state
  const [myRequests, setMyRequests] = useState<MyJoinRequest[]>([])
  const [loadingRequests, setLoadingRequests] = useState(true)
  const [requestsError, setRequestsError] = useState<string | null>(null)
  const [cancelTarget, setCancelTarget] = useState<MyJoinRequest | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [openingId, setOpeningId] = useState<string | null>(null)

  // Invitation token state (existing workflow preserved)
  const [inviteToken, setInviteToken] = useState('')
  const [submittingInvite, setSubmittingInvite] = useState(false)
  const [resendingEmail, setResendingEmail] = useState(false)

  const requestsGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!requestsGuardRef.current) requestsGuardRef.current = new StaleRequestGuard()
  const lookupGuardRef = useRef<StaleRequestGuard | null>(null)
  if (!lookupGuardRef.current) lookupGuardRef.current = new StaleRequestGuard()

  const loadMyRequests = useCallback(async () => {
    if (!user || isSuperAdmin) {
      setLoadingRequests(false)
      return
    }
    const req = requestsGuardRef.current!.begin()
    setLoadingRequests(true)
    setRequestsError(null)
    try {
      const { data, error } = await supabase.rpc('get_my_join_requests')
      if (!req.isCurrent()) return
      if (error) throw error
      setMyRequests((data as MyJoinRequest[] | null) ?? [])
    } catch (err) {
      if (!req.isCurrent()) return
      setRequestsError(mapCentreJoiningError(err, lang))
    } finally {
      if (req.isCurrent()) {
        setLoadingRequests(false)
      }
    }
  }, [user, isSuperAdmin, lang])

  useEffect(() => {
    const reqGuard = requestsGuardRef.current!
    const lookupGuard = lookupGuardRef.current!
    loadMyRequests()
    return () => {
      reqGuard.invalidate()
      lookupGuard.invalidate()
    }
  }, [loadMyRequests])

  const handleLookupCentre = async (e: React.FormEvent) => {
    e.preventDefault()
    if (searchingCode) return
    const normalized = normalizeJoiningCode(codeInput)
    setCodeInput(normalized)
    setLookupError(null)
    setMatchedCentre(null)

    if (!isValidJoiningCodeFormat(normalized)) {
      setLookupAttempted(false)
      setLookupError(
        t(
          'Enter a valid 8-character joining code (letters A–Z excluding O/I and digits 2–9).',
          'সঠিক ৮ অক্ষরের জয়েনিং কোড লিখুন (O, I, 0, 1 ছাড়া A–Z এবং 2–9)।'
        )
      )
      return
    }

    const req = lookupGuardRef.current!.begin()
    setSearchingCode(true)
    setLookupAttempted(true)
    try {
      const { data, error } = await supabase.rpc('lookup_centre_by_joining_code', {
        p_code: normalized,
      })
      if (!req.isCurrent()) return
      if (error) throw error
      const rows = (data as CentreLookupPreview[] | null) ?? []
      if (rows.length === 0) {
        setMatchedCentre(null)
        setLookupError(
          t(
            'No active coaching centre accepts requests with this code.',
            'এই কোডের জন্য কোনো সক্রিয় কোচিং সেন্টার পাওয়া যায়নি বা জয়েনিং বন্ধ রয়েছে।'
          )
        )
      } else {
        setMatchedCentre(rows[0])
      }
    } catch (err) {
      if (!req.isCurrent()) return
      setMatchedCentre(null)
      setLookupError(mapCentreJoiningError(err, lang))
    } finally {
      if (req.isCurrent()) {
        setSearchingCode(false)
      }
    }
  }

  const handleSubmitJoinRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submittingRequest || !matchedCentre) return

    if (!isEmailVerified) {
      toast.error(
        t(
          'Please verify your email address before submitting a join request.',
          'আবেদন পাঠাতে আগে আপনার ইমেইল যাচাই করুন।'
        )
      )
      return
    }

    if (!isAllowedJoinRole(requestedRole)) {
      toast.error(t('Only Student or Teacher role can be requested.', 'শুধুমাত্র শিক্ষার্থী বা শিক্ষক পদ নির্বাচন করা যাবে।'))
      return
    }

    const noteCheck = normalizeJoinTextInput(requestNote)
    if (noteCheck.tooLong) {
      toast.error(
        t(
          `Request note cannot exceed ${MAX_JOIN_TEXT_LENGTH} characters.`,
          `অনুরোধ নোট ${MAX_JOIN_TEXT_LENGTH} অক্ষরের বেশি হতে পারবে না।`
        )
      )
      return
    }

    const normalizedCode = normalizeJoiningCode(codeInput)
    if (!isValidJoiningCodeFormat(normalizedCode)) {
      toast.error(t('Please look up a valid joining code first.', 'প্রথমে একটি সঠিক জয়েনিং কোড যাচাই করুন।'))
      return
    }

    setSubmittingRequest(true)
    try {
      const { error } = await supabase.rpc('submit_centre_join_request', {
        p_joining_code: normalizedCode,
        p_requested_role: requestedRole,
        p_request_note: noteCheck.value,
      })
      if (error) throw error
      toast.success(
        t(
          'Join request submitted! Wait for the Centre Admin to review it.',
          'জয়েন আবেদন পাঠানো হয়েছে! সেন্টার অ্যাডমিনের অনুমোদনের জন্য অপেক্ষা করুন।'
        )
      )
      setCodeInput('')
      setRequestNote('')
      setMatchedCentre(null)
      setLookupAttempted(false)
      setLookupError(null)
      await loadMyRequests()
    } catch (err) {
      toast.error(mapCentreJoiningError(err, lang))
    } finally {
      setSubmittingRequest(false)
    }
  }

  const handleConfirmCancelRequest = async () => {
    if (!cancelTarget || cancelling) return
    setCancelling(true)
    try {
      const { error } = await supabase.rpc('cancel_centre_join_request', {
        p_request_id: cancelTarget.id,
      })
      if (error) throw error
      toast.success(t('Join request cancelled.', 'জয়েন আবেদন বাতিল করা হয়েছে।'))
      setCancelTarget(null)
      await loadMyRequests()
    } catch (err) {
      toast.error(mapCentreJoiningError(err, lang))
    } finally {
      setCancelling(false)
    }
  }

  const handleOpenApprovedWorkspace = async (req: MyJoinRequest) => {
    if (openingId) return
    setOpeningId(req.id)
    try {
      await refreshProfile()
      setActiveCentre(req.centre_id)
      navigate(getCentrePortalPath(req.centre_slug, req.requested_role))
    } catch {
      toast.error(
        t('Unable to open workspace. Please reload and try again.', 'ওয়ার্কস্পেস খুলতে সমস্যা হয়েছে।')
      )
    } finally {
      setOpeningId(null)
    }
  }

  const handleResendVerification = async () => {
    if (!user?.email || resendingEmail) return
    setResendingEmail(true)
    try {
      await resendVerificationEmail(user.email)
      toast.success(
        t('Verification email sent. Check your inbox.', 'ভেরিফিকেশন ইমেইল পাঠানো হয়েছে। ইনবক্স দেখুন।')
      )
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t('Could not resend verification email.', 'ভেরিফিকেশন ইমেইল পাঠানো যায়নি।')
      )
    } finally {
      setResendingEmail(false)
    }
  }

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inviteToken.trim() || submittingInvite) return
    setSubmittingInvite(true)
    try {
      const { error } = await supabase.rpc('accept_centre_invitation', {
        p_token: inviteToken.trim(),
      })
      if (error) throw error
      await refreshProfile()
      toast.success(t('Invitation accepted!', 'আমন্ত্রণ গ্রহণ করা হয়েছে!'))
      navigate('/auth/callback', { replace: true })
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t('Invalid or expired invitation token', 'অবৈধ বা মেয়াদোত্তীর্ণ আমন্ত্রণ টোকেন')
      )
    } finally {
      setSubmittingInvite(false)
    }
  }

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

  const formatRoleLabel = (role: JoinRequestRole) =>
    role === 'teacher' ? t('Teacher', 'শিক্ষক') : t('Student', 'শিক্ষার্থী')

  const noteMeta = normalizeJoinTextInput(requestNote)

  return (
    <div className="min-h-screen bg-cream-100 dark:bg-zinc-950 text-brand-dark dark:text-zinc-100 py-8 sm:py-12 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">
              {BRAND.nameEn} (<span className="bengali text-brand-red">{BRAND.nameBn}</span>) ·{' '}
              <span className={lang === 'bn' ? 'bengali' : ''}>{t('Onboarding', 'অনবোর্ডিং')}</span>
            </h1>
            <p className="text-sm text-brand-dark/60 dark:text-zinc-400 mt-0.5">
              {t('Signed in as', 'সাইন ইন করা অ্যাকাউন্ট')}: <span className="font-medium">{profile?.email || user?.email}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {memberships.length > 0 && !isSuperAdmin && (
              <Link to={ROUTES.selectCentre} className="btn-outline py-2 px-3 text-xs sm:text-sm">
                <Building2 size={15} /> {t('My Centres', 'আমার সেন্টারসমূহ')}
              </Link>
            )}
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-cream-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs sm:text-sm font-semibold"
              aria-label="Toggle language"
            >
              <Globe size={14} /> {lang === 'en' ? 'বাংলা' : 'English'}
            </button>
            <button type="button" onClick={() => signOut()} className="btn-outline py-2 px-3 text-xs sm:text-sm">
              <LogOut size={15} /> {t('Sign Out', 'সাইন আউট')}
            </button>
          </div>
        </div>

        {/* Super Admin Notice */}
        {isSuperAdmin ? (
          <div className="card border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldCheck size={22} className="text-brand-red flex-shrink-0 mt-0.5" />
              <div>
                <h2 className={`font-bold text-lg ${lang === 'bn' ? 'bengali' : ''}`}>
                  {t('Platform Super Admin Account', 'প্ল্যাটফর্ম সুপার অ্যাডমিন অ্যাকাউন্ট')}
                </h2>
                <p className={`text-sm text-brand-dark/75 dark:text-zinc-300 mt-1 ${lang === 'bn' ? 'bengali' : ''}`}>
                  {t(
                    'Platform Super Admins cannot hold or request memberships in individual coaching centres.',
                    'প্ল্যাটফর্ম সুপার অ্যাডমিন কোনো ব্যক্তিগত কোচিং সেন্টারে যোগ দিতে বা আবেদন করতে পারবেন না।'
                  )}
                </p>
              </div>
            </div>
            <div>
              <Link to={ROUTES.superAdminDashboard} className="btn-primary inline-flex">
                {t('Go to Super Admin Dashboard', 'সুপার অ্যাডমিন ড্যাশবোর্ডে যান')} <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Unverified Email Warning */}
            {!isEmailVerified && (
              <div className="card border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <MailCheck size={20} className="text-amber-700 dark:text-amber-300 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className={`font-bold text-sm text-amber-900 dark:text-amber-200 ${lang === 'bn' ? 'bengali' : ''}`}>
                      {t('Email Verification Required to Join a Centre', 'কোচিং সেন্টারে যোগ দিতে ইমেইল যাচাই প্রয়োজন')}
                    </p>
                    <p className={`text-xs text-amber-800 dark:text-amber-300/90 mt-0.5 ${lang === 'bn' ? 'bengali' : ''}`}>
                      {t(
                        'Verify your email inbox before submitting a join request. You can still look up a centre code now.',
                        'জয়েন আবেদন পাঠাতে আপনার ইমেইল ভেরিফাই করুন। আপনি এখন কোচিং সেন্টারের কোড খুঁজে দেখতে পারেন।'
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={resendingEmail}
                  className="btn-outline py-2 px-3 text-xs border-amber-400 text-amber-900 dark:text-amber-200"
                >
                  <RefreshCw size={14} className={resendingEmail ? 'animate-spin' : ''} />
                  {resendingEmail
                    ? t('Sending...', 'পাঠানো হচ্ছে...')
                    : t('Resend Verification Email', 'ভেরিফিকেশন ইমেইল আবার পাঠান')}
                </button>
              </div>
            )}

            {/* Self-Service Join by Joining Code */}
            <div className="card space-y-5">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-brand-red/10 text-brand-red flex items-center justify-center flex-shrink-0">
                  <Search size={22} />
                </div>
                <div>
                  <h2 className={`text-xl font-bold ${lang === 'bn' ? 'bengali' : ''}`}>
                    {t('Join a Coaching Centre with Joining Code', 'জয়েনিং কোড দিয়ে কোচিং সেন্টারে যোগ দিন')}
                  </h2>
                  <p className={`text-sm text-brand-dark/70 dark:text-zinc-400 mt-0.5 ${lang === 'bn' ? 'bengali' : ''}`}>
                    {t(
                      'Ask your coaching centre for their 8-character joining code, verify the centre, and send a Student or Teacher request.',
                      'আপনার কোচিং সেন্টার থেকে ৮ অক্ষরের জয়েনিং কোড সংগ্রহ করুন, সেন্টার যাচাই করে শিক্ষার্থী বা শিক্ষক হিসেবে আবেদন করুন।'
                    )}
                  </p>
                </div>
              </div>

              <form onSubmit={handleLookupCentre} className="flex flex-col sm:flex-row gap-3">
                <div className="flex-1">
                  <label htmlFor="joining-code-input" className="sr-only">
                    {t('8-character Joining Code', '৮ অক্ষরের জয়েনিং কোড')}
                  </label>
                  <input
                    id="joining-code-input"
                    type="text"
                    value={codeInput}
                    onChange={(e) => {
                      setCodeInput(e.target.value.toUpperCase())
                      setLookupError(null)
                      if (matchedCentre) setMatchedCentre(null)
                    }}
                    placeholder={t('e.g. SHK7M9P2', 'যেমন: SHK7M9P2')}
                    maxLength={14}
                    className="input-field font-mono tracking-widest uppercase text-base"
                    autoComplete="off"
                  />
                  <p className={`text-[11px] text-brand-dark/55 dark:text-zinc-400 mt-1 ${lang === 'bn' ? 'bengali' : ''}`}>
                    {t(
                      '8 uppercase letters/numbers (excludes O, I, 0, 1).',
                      '৮টি বড় হাতের অক্ষর/সংখ্যা (O, I, 0, 1 ব্যবহৃত হয় না)।'
                    )}
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={searchingCode}
                  className="btn-primary sm:self-start justify-center min-w-[140px]"
                >
                  <Search size={16} />
                  {searchingCode
                    ? t('Searching...', 'খোঁজা হচ্ছে...')
                    : t('Find Centre', 'সেন্টার খুঁজুন')}
                </button>
              </form>

              {lookupError && (
                <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs sm:text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5">
                  <AlertCircle size={17} className="flex-shrink-0 mt-0.5" />
                  <span className={lang === 'bn' ? 'bengali' : ''}>{lookupError}</span>
                </div>
              )}

              {lookupAttempted && matchedCentre && (
                <form
                  onSubmit={handleSubmitJoinRequest}
                  className="p-4 sm:p-5 rounded-2xl bg-cream-50 dark:bg-zinc-950 border border-cream-300 dark:border-zinc-800 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-cream-200 dark:border-zinc-800">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-11 h-11 rounded-xl text-white font-bold flex items-center justify-center flex-shrink-0"
                        style={{ backgroundColor: matchedCentre.brand_color || '#C83B22' }}
                      >
                        {matchedCentre.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-base truncate">{matchedCentre.name}</div>
                        {matchedCentre.name_bn && (
                          <div className="bengali text-xs text-brand-dark/70 dark:text-zinc-400 truncate">
                            {matchedCentre.name_bn}
                          </div>
                        )}
                        <div className="text-xs text-brand-dark/55 dark:text-zinc-400 mt-0.5">
                          {[matchedCentre.district, matchedCentre.centre_type].filter(Boolean).join(' · ')}
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                      <CheckCircle2 size={13} /> {t('Centre Found', 'সেন্টার পাওয়া গেছে')}
                    </span>
                  </div>

                  {/* Role Choice (strictly Student or Teacher) */}
                  <div className="space-y-2">
                    <label className={`label ${lang === 'bn' ? 'bengali' : ''}`}>
                      {t('I want to join as *', 'আমি যেভাবে যোগ দিতে চাই *')}
                    </label>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <label
                        className={`cursor-pointer p-3.5 rounded-xl border transition-all flex items-start gap-3 ${
                          requestedRole === 'student'
                            ? 'border-brand-red bg-brand-red/5 dark:bg-brand-red/10'
                            : 'border-cream-300 dark:border-zinc-700 bg-white dark:bg-zinc-900'
                        }`}
                      >
                        <input
                          type="radio"
                          name="requestedRole"
                          value="student"
                          checked={requestedRole === 'student'}
                          onChange={() => setRequestedRole('student')}
                          className="mt-1"
                        />
                        <div>
                          <div className={`font-bold text-sm ${lang === 'bn' ? 'bengali' : ''}`}>
                            {t('Student', 'শিক্ষার্থী')}
                          </div>
                          <div className={`text-xs text-brand-dark/65 dark:text-zinc-400 mt-0.5 ${lang === 'bn' ? 'bengali' : ''}`}>
                            {t(
                              'Access enrolled classes, materials, assignments, and attendance after approval.',
                              'অনুমোদনের পর ক্লাস, স্টাডি ম্যাটেরিয়াল, অ্যাসাইনমেন্ট ও উপস্থিতি দেখুন।'
                            )}
                          </div>
                        </div>
                      </label>

                      <label
                        className={`cursor-pointer p-3.5 rounded-xl border transition-all flex items-start gap-3 ${
                          requestedRole === 'teacher'
                            ? 'border-brand-red bg-brand-red/5 dark:bg-brand-red/10'
                            : 'border-cream-300 dark:border-zinc-700 bg-white dark:bg-zinc-900'
                        }`}
                      >
                        <input
                          type="radio"
                          name="requestedRole"
                          value="teacher"
                          checked={requestedRole === 'teacher'}
                          onChange={() => setRequestedRole('teacher')}
                          className="mt-1"
                        />
                        <div>
                          <div className={`font-bold text-sm ${lang === 'bn' ? 'bengali' : ''}`}>
                            {t('Teacher', 'শিক্ষক')}
                          </div>
                          <div className={`text-xs text-brand-dark/65 dark:text-zinc-400 mt-0.5 ${lang === 'bn' ? 'bengali' : ''}`}>
                            {t(
                              'Requires explicit Centre Admin approval before teacher workspace access.',
                              'শিক্ষক ওয়ার্কস্পেস ব্যবহারের আগে সেন্টার অ্যাডমিনের অনুমোদন প্রয়োজন।'
                            )}
                          </div>
                        </div>
                      </label>
                    </div>
                  </div>

                  {/* Optional Note */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="join-request-note" className={`label ${lang === 'bn' ? 'bengali' : ''}`}>
                        {t('Optional Note for Centre Admin', 'সেন্টার অ্যাডমিনের জন্য নোট (ঐচ্ছিক)')}
                      </label>
                      <span
                        className={`text-[11px] ${
                          noteMeta.tooLong ? 'text-red-600 font-semibold' : 'text-brand-dark/50 dark:text-zinc-400'
                        }`}
                      >
                        {noteMeta.length}/{MAX_JOIN_TEXT_LENGTH}
                      </span>
                    </div>
                    <textarea
                      id="join-request-note"
                      rows={2}
                      value={requestNote}
                      onChange={(e) => setRequestNote(e.target.value)}
                      maxLength={MAX_JOIN_TEXT_LENGTH + 50}
                      placeholder={t(
                        'e.g. HSC Science Batch 2026 / Physics Instructor',
                        'যেমন: এইচএসসি বিজ্ঞান ব্যাচ ২০২৬ / পদার্থবিজ্ঞান শিক্ষক'
                      )}
                      className="input-field resize-none text-sm"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className={`text-xs text-brand-dark/60 dark:text-zinc-400 ${lang === 'bn' ? 'bengali' : ''}`}>
                      {t(
                        'Submitting a request grants no portal access until approved by the Centre Admin.',
                        'আবেদন পাঠানোর পর সেন্টার অ্যাডমিন অনুমোদন না করা পর্যন্ত কোনো অ্যাক্সেস চালু হবে না।'
                      )}
                    </p>
                    <button
                      type="submit"
                      disabled={submittingRequest || !isEmailVerified || noteMeta.tooLong}
                      className="btn-primary justify-center"
                    >
                      <Send size={15} />
                      {submittingRequest
                        ? t('Submitting...', 'পাঠানো হচ্ছে...')
                        : t('Submit Join Request', 'জয়েন আবেদন পাঠান')}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* My Join Requests List */}
            <div className="card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className={`text-lg font-bold ${lang === 'bn' ? 'bengali' : ''}`}>
                    {t('My Join Requests', 'আমার জয়েন আবেদনসমূহ')}
                  </h2>
                  <p className={`text-xs text-brand-dark/60 dark:text-zinc-400 ${lang === 'bn' ? 'bengali' : ''}`}>
                    {t(
                      'Track pending, approved, rejected, or cancelled requests (up to 5 active pending requests).',
                      'আপনার অপেক্ষমাণ, অনুমোদিত, প্রত্যাখ্যাত বা বাতিল আবেদনগুলো দেখুন (সর্বোচ্চ ৫টি অপেক্ষমাণ)।'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadMyRequests}
                  disabled={loadingRequests}
                  className="btn-outline py-1.5 px-3 text-xs"
                >
                  <RefreshCw size={13} className={loadingRequests ? 'animate-spin' : ''} />
                  {t('Refresh', 'রিফ্রেশ')}
                </button>
              </div>

              {requestsError && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <AlertCircle size={15} />
                  <span>{requestsError}</span>
                </div>
              )}

              {loadingRequests ? (
                <div className="py-8 text-center text-sm text-brand-dark/55 dark:text-zinc-400">
                  {t('Loading your join requests...', 'আপনার আবেদনসমূহ লোড হচ্ছে...')}
                </div>
              ) : myRequests.length === 0 ? (
                <div className="py-8 text-center border border-dashed border-cream-300 dark:border-zinc-800 rounded-xl">
                  <Clock size={28} className="mx-auto text-brand-dark/25 dark:text-zinc-600 mb-2" />
                  <p className={`text-sm font-semibold ${lang === 'bn' ? 'bengali' : ''}`}>
                    {t('No join requests submitted yet', 'এখনো কোনো জয়েন আবেদন পাঠানো হয়নি')}
                  </p>
                  <p className={`text-xs text-brand-dark/55 dark:text-zinc-400 mt-1 ${lang === 'bn' ? 'bengali' : ''}`}>
                    {t(
                      'Use an 8-character joining code above to request access to a coaching centre.',
                      'উপরে ৮ অক্ষরের জয়েনিং কোড দিয়ে কোনো কোচিং সেন্টারে আবেদন করুন।'
                    )}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {myRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-4 rounded-xl border border-cream-200 dark:border-zinc-800 bg-cream-50/60 dark:bg-zinc-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm sm:text-base">{req.centre_name}</span>
                          {req.centre_name_bn && (
                            <span className="bengali text-xs text-brand-dark/65 dark:text-zinc-400">
                              ({req.centre_name_bn})
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-brand-dark/10 dark:bg-zinc-800">
                            {formatRoleLabel(req.requested_role)}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${STATUS_BADGE_CLASSES[req.status]}`}>
                            {formatStatusLabel(req.status)}
                          </span>
                        </div>

                        {req.request_note && (
                          <p className="text-xs text-brand-dark/70 dark:text-zinc-300">
                            <span className="font-semibold">{t('Note:', 'নোট:')}</span> {req.request_note}
                          </p>
                        )}
                        {req.status === 'rejected' && req.rejection_reason && (
                          <p className="text-xs text-red-700 dark:text-red-300">
                            <span className="font-semibold">{t('Reason:', 'কারণ:')}</span> {req.rejection_reason}
                          </p>
                        )}
                        <p className="text-[11px] text-brand-dark/50 dark:text-zinc-500">
                          {t('Requested:', 'আবেদনের সময়:')} {new Date(req.created_at).toLocaleString()}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        {req.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => setCancelTarget(req)}
                            className="btn-outline py-1.5 px-3 text-xs text-red-600 border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/30"
                          >
                            <XCircle size={14} /> {t('Cancel Request', 'বাতিল করুন')}
                          </button>
                        )}
                        {req.status === 'approved' && (
                          <button
                            type="button"
                            disabled={openingId === req.id}
                            onClick={() => handleOpenApprovedWorkspace(req)}
                            className="btn-primary py-1.5 px-3 text-xs"
                          >
                            {openingId === req.id
                              ? t('Opening...', 'খুলছে...')
                              : t('Open Workspace', 'পোর্টালে যান')}
                            <ArrowRight size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Existing Onboarding Options Preserved */}
            <div className="grid md:grid-cols-2 gap-6">
              <div className="card">
                <div className="w-11 h-11 rounded-xl bg-brand-dark/10 dark:bg-zinc-800 text-brand-dark dark:text-white flex items-center justify-center mb-4">
                  <KeyRound size={22} />
                </div>
                <h2 className={`text-xl font-bold mb-2 ${lang === 'bn' ? 'bengali' : ''}`}>
                  {t('Join via Invitation Token', 'আমন্ত্রণ টোকেন দিয়ে যোগ দিন')}
                </h2>
                <p className={`text-sm text-brand-dark/70 dark:text-zinc-400 mb-4 ${lang === 'bn' ? 'bengali' : ''}`}>
                  {t(
                    'Received a direct invite token from a centre admin? Paste it below.',
                    'সেন্টার অ্যাডমিনের কাছ থেকে আমন্ত্রণ টোকেন পেয়ে থাকলে নিচে দিন।'
                  )}
                </p>
                <form onSubmit={handleAcceptInvite} className="space-y-3">
                  <input
                    type="text"
                    value={inviteToken}
                    onChange={(e) => setInviteToken(e.target.value)}
                    className="input-field font-mono text-sm"
                    placeholder={t('Paste invitation token', 'আমন্ত্রণ টোকেন লিখুন')}
                    required
                  />
                  <button type="submit" disabled={submittingInvite} className="btn-outline w-full justify-center">
                    {submittingInvite
                      ? t('Verifying...', 'যাচাই হচ্ছে...')
                      : t('Accept Invitation', 'আমন্ত্রণ গ্রহণ করুন')}
                  </button>
                </form>
              </div>

              <div className="card flex flex-col justify-between">
                <div>
                  <div className="w-11 h-11 rounded-xl bg-brand-red/10 text-brand-red flex items-center justify-center mb-4">
                    <Building2 size={22} />
                  </div>
                  <h2 className={`text-xl font-bold mb-2 ${lang === 'bn' ? 'bengali' : ''}`}>
                    {t('Register Your Coaching Centre', 'আপনার কোচিং সেন্টার নিবন্ধন করুন')}
                  </h2>
                  <p className={`text-sm text-brand-dark/70 dark:text-zinc-400 mb-6 ${lang === 'bn' ? 'bengali' : ''}`}>
                    {t(
                      'Launch an independent workspace for your coaching institute using our 3-step registration wizard.',
                      'আমাদের ৩-ধাপের উইজার্ড দিয়ে আপনার কোচিং সেন্টারের জন্য আলাদা ওয়ার্কস্পেস তৈরি করুন।'
                    )}
                  </p>
                </div>
                <Link to="/register-centre" className="btn-outline w-full justify-center">
                  {t('Start Registration', 'নিবন্ধন শুরু করুন')} <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          </>
        )}
      </div>

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title={t('Cancel Join Request?', 'জয়েন আবেদন বাতিল করবেন?')}
        description={t(
          `Your pending ${cancelTarget?.requested_role ?? ''} request to "${cancelTarget?.centre_name ?? ''}" will be cancelled.`,
          `"${cancelTarget?.centre_name ?? ''}" সেন্টারে আপনার অপেক্ষমাণ আবেদনটি বাতিল করা হবে।`
        )}
        confirmLabel={t('Yes, Cancel Request', 'হ্যাঁ, বাতিল করুন')}
        cancelLabel={t('Keep Request', 'ফিরে যান')}
        loading={cancelling}
        onConfirm={handleConfirmCancelRequest}
        onCancel={() => !cancelling && setCancelTarget(null)}
      />
    </div>
  )
}
