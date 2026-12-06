import { useEffect, useState } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import toast from 'react-hot-toast'
import { ArrowRight, BookOpen, AlertCircle } from 'lucide-react'

export default function LoginPage() {
  const { user, profile, signInWithGoogle, loading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const initialOAuthError = (location.state as { oauthError?: string } | null)?.oauthError ?? null
  const [authError, setAuthError] = useState<string | null>(initialOAuthError)
  const [signingIn, setSigningIn] = useState(false)

  // Redirect as soon as the user object exists — don't wait for profile,
  // because AuthCallbackPage handles post-OAuth routing.
  // We only handle the case where the user is already logged in when they
  // visit the login page.
  useEffect(() => {
    if (!loading && user) {
      const dest = profile?.role === 'admin' ? '/admin/dashboard' : '/student/dashboard'
      navigate(dest, { replace: true })
    }
  }, [user, profile, loading, navigate])

  const handleGoogleSignIn = async () => {
    setAuthError(null)
    setSigningIn(true)
    try {
      await signInWithGoogle()
      // signInWithOAuth triggers a full-page redirect — the code below
      // only runs if the redirect doesn't happen (e.g., popup mode or error).
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google লগইন করতে সমস্যা হয়েছে।'
      setAuthError(msg)
      toast.error('Google লগইন করতে সমস্যা হয়েছে।')
      console.error('[LoginPage] OAuth error:', err)
      setSigningIn(false)
    }
  }

  return (
    <div className="min-h-screen bg-cream-100 flex flex-col">
      {/* Header */}
      <div className="bg-brand-dark py-4">
        <div className="max-w-7xl mx-auto px-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3">
            <div className="w-8 h-8 bg-brand-red rounded-lg flex items-center justify-center">
              <span className="text-white font-bold" style={{ fontFamily: 'serif' }}>V</span>
            </div>
            <div>
              <div className="text-white font-bold">Vector Academy</div>
              <div className="text-brand-red text-xs italic">A Direction to Excellence</div>
            </div>
          </Link>
          <Link to="/" className="text-cream-300 text-sm hover:text-white transition-colors">
            ← হোমে ফিরুন
          </Link>
        </div>
      </div>

      {/* Main */}
      <div className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-brand-red rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg">
              <span className="text-white font-bold text-3xl" style={{ fontFamily: 'serif' }}>V</span>
            </div>
            <h1 className="bengali text-3xl font-bold text-brand-dark">শিক্ষার্থী লগইন</h1>
            <p className="bengali text-brand-dark/60 mt-2 text-sm leading-relaxed">
              আপনার Google/Gmail অ্যাকাউন্ট দিয়ে লগইন করুন।
            </p>
          </div>

          <div className="card shadow-lg">
            <div className="mb-5 p-4 bg-cream-50 rounded-xl border border-cream-200">
              <div className="flex items-start gap-2">
                <BookOpen size={16} className="text-brand-red flex-shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-semibold text-brand-dark bengali">ডিজিটাল স্টাডি পোর্টাল</p>
                  <p className="bengali text-brand-dark/60 text-xs mt-0.5">
                    লগইন করুন এবং স্টাডি ম্যাটেরিয়াল, নোটিশ ও অ্যাসাইনমেন্ট দেখুন।
                  </p>
                </div>
              </div>
            </div>

            <button
              onClick={handleGoogleSignIn}
              disabled={signingIn}
              className="w-full flex items-center justify-center gap-3 px-5 py-3.5 bg-white border-2 border-cream-200 rounded-xl hover:border-brand-red/30 hover:shadow-sm transition-all duration-200 font-semibold text-brand-dark disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {signingIn ? (
                <>
                  <svg className="w-5 h-5 animate-spin text-brand-red" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  <span className="bengali">রিডাইরেক্ট হচ্ছে...</span>
                </>
              ) : (
                <>
                  {/* Google Icon */}
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                  </svg>
                  <span>Google দিয়ে লগইন করুন</span>
                </>
              )}
            </button>

            {/* Inline error display */}
            {authError && (
              <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2">
                <AlertCircle size={15} className="text-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-red-700">{authError}</p>
              </div>
            )}

            <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2">
              <AlertCircle size={15} className="text-amber-600 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-amber-700 bengali">
                লগইনের পর আপনার অ্যাকাউন্ট পর্যালোচনার অপেক্ষায় থাকতে পারে।
                অনুমোদনের জন্য শিক্ষকের সাথে যোগাযোগ করুন।
              </p>
            </div>
          </div>

          <div className="mt-6 text-center space-y-2">
            <p className="bengali text-brand-dark/60 text-sm">ভর্তি হননি এখনো?</p>
            <Link to="/admission" className="inline-flex items-center gap-1.5 text-brand-red font-semibold text-sm hover:underline bengali">
              ভর্তির আবেদন করুন <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
