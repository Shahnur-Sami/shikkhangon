import { Navigate, Outlet, useNavigate } from 'react-router-dom'
import { AlertTriangle, LogOut, MailCheck, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../../contexts/AuthContext'
import { ROUTES } from '../../lib/authRouting'
import LoadingSpinner from '../LoadingSpinner'

interface ProtectedRouteProps {
  requireVerifiedEmail?: boolean
}

/**
 * Base authentication guard for Shikkhangon protected routes.
 * Verifies Supabase session and loaded profile before rendering child routes.
 */
export default function ProtectedRoute({ requireVerifiedEmail = false }: ProtectedRouteProps) {
  const {
    user,
    profile,
    loading,
    profileLoading,
    profileError,
    isEmailVerified,
    refreshProfile,
    resendVerificationEmail,
    signOut,
  } = useAuth()
  const navigate = useNavigate()
  const [resending, setResending] = useState(false)

  if (loading) return <LoadingSpinner />
  if (!user) return <Navigate to={ROUTES.login} replace />

  if (profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-100">
        <div className="text-center">
          <LoadingSpinner size="lg" />
          <p className="bengali text-brand-dark/60 mt-4 text-sm">প্রোফাইল লোড হচ্ছে...</p>
        </div>
      </div>
    )
  }

  if (!profile) {
    const isPermission = profileError?.kind === 'permission'
    const handleSignOut = async () => {
      try {
        await signOut()
      } finally {
        navigate(ROUTES.login, { replace: true })
      }
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-100 px-4">
        <div className="text-center p-8 card max-w-md w-full shadow-lg">
          <div className="w-14 h-14 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="text-brand-red" size={28} />
          </div>
          <h2 className="bengali text-xl font-bold text-brand-dark mb-2">
            {isPermission ? 'প্রোফাইল অ্যাক্সেস অনুমোদিত নয়' : 'প্রোফাইল লোড করা যায়নি'}
          </h2>
          <p className="bengali text-sm text-brand-dark/70 leading-relaxed mb-4">
            {profileError?.message ??
              'আপনার Shikkhangon প্রোফাইল তথ্য লোড করা সম্ভব হয়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।'}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button onClick={() => refreshProfile()} className="btn-primary inline-flex items-center justify-center gap-2">
              <RefreshCw size={16} />
              <span className="bengali">পুনরায় চেষ্টা করুন</span>
            </button>
            <button
              onClick={handleSignOut}
              className="px-4 py-2.5 rounded-xl border border-cream-300 bg-white hover:bg-cream-50 text-brand-dark font-medium inline-flex items-center justify-center gap-2"
            >
              <LogOut size={16} />
              <span className="bengali">লগআউট করুন</span>
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (requireVerifiedEmail && !isEmailVerified && user.email) {
    const handleResend = async () => {
      setResending(true)
      try {
        await resendVerificationEmail(user.email!)
        toast.success('Verification email sent! / ভেরিফিকেশন ইমেইল পাঠানো হয়েছে।')
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Unable to send verification email.')
      } finally {
        setResending(false)
      }
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-100 px-4">
        <div className="text-center p-8 card max-w-md w-full shadow-lg">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto mb-4">
            <MailCheck className="text-amber-600" size={28} />
          </div>
          <h2 className="text-xl font-bold text-brand-dark mb-2">Verify your email</h2>
          <p className="text-sm text-brand-dark/70 mb-5">
            Please verify <strong>{user.email}</strong> before accessing this workspace.
          </p>
          <div className="flex flex-col gap-3">
            <button onClick={handleResend} disabled={resending} className="btn-primary justify-center">
              {resending ? 'Sending...' : 'Resend Verification Email'}
            </button>
            <button onClick={() => signOut()} className="btn-outline justify-center text-sm">
              Sign Out
            </button>
          </div>
        </div>
      </div>
    )
  }

  return <Outlet />
}
