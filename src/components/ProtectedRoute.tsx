import { Navigate, Outlet, useNavigate } from 'react-router-dom'
import { AlertTriangle, RefreshCw, LogOut } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import LoadingSpinner from './LoadingSpinner'

export default function ProtectedRoute() {
  const { user, profile, loading, profileLoading, profileError, refreshProfile, signOut } = useAuth()
  const navigate = useNavigate()

  // Still resolving initial session
  if (loading) return <LoadingSpinner />

  // Not authenticated at all → go to login
  if (!user) return <Navigate to="/login" replace />

  // Profile fetch actively in progress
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

  // Profile failed to load (e.g. 403 RLS permission error, missing profile, network error)
  if (!profile) {
    const isPermission = profileError?.kind === 'permission'
    const handleSignOut = async () => {
      try {
        await signOut()
      } finally {
        navigate('/login', { replace: true })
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
              'আপনার প্রোফাইল তথ্য লোড করা সম্ভব হয়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।'}
          </p>
          {profileError?.status && (
            <p className="text-xs font-mono text-brand-dark/50 bg-cream-50 border border-cream-200 rounded-lg py-1.5 px-3 mb-5">
              Error {profileError.status}
              {profileError.code ? ` (${profileError.code})` : ''} · User: {user.email}
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={() => refreshProfile()}
              className="btn-primary inline-flex items-center justify-center gap-2"
            >
              <RefreshCw size={16} />
              <span className="bengali">পুনরায় চেষ্টা করুন</span>
            </button>
            <button
              onClick={handleSignOut}
              className="px-4 py-2.5 rounded-xl border border-cream-300 bg-white hover:bg-cream-50 text-brand-dark font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut size={16} />
              <span className="bengali">লগআউট করুন</span>
            </button>
          </div>
          <div className="mt-5 pt-4 border-t border-cream-200 text-xs text-brand-dark/60 bengali">
            সহায়তার জন্য যোগাযোগ করুন:{' '}
            <a href="tel:01979615751" className="text-brand-red font-semibold hover:underline">
              01979-615751
            </a>
          </div>
        </div>
      </div>
    )
  }

  if (profile.account_status === 'suspended') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-100">
        <div className="text-center p-8 card max-w-md mx-4">
          <div className="text-6xl mb-4">🚫</div>
          <h2 className="text-2xl font-bold text-brand-dark mb-2">Account Suspended</h2>
          <p className="text-gray-600">Your account has been suspended. Please contact the administration.</p>
          <div className="mt-4">
            <a href="tel:01979615751" className="btn-primary">Contact Admin</a>
          </div>
        </div>
      </div>
    )
  }

  return <Outlet />
}
