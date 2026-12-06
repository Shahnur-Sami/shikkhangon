import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import LoadingSpinner from '../components/LoadingSpinner'

export default function AuthCallbackPage() {
  const navigate = useNavigate()
  // Guard against double-navigation
  const navigated = useRef(false)

  useEffect(() => {
    const goTo = (path: string, state?: Record<string, string>) => {
      if (!navigated.current) {
        navigated.current = true
        navigate(path, { replace: true, state })
      }
    }

    // Check for OAuth errors returned in URL query or hash before waiting
    const searchParams = new URLSearchParams(window.location.search)
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const oauthError =
      searchParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error_description') ||
      hashParams.get('error')

    if (oauthError) {
      goTo('/login', { oauthError })
      return
    }

    // 1️⃣ Listen for the SIGNED_IN event that Supabase fires after exchanging
    //    the OAuth code/hash in the URL. This is the most reliable signal.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session?.user) {
        goTo('/student/dashboard')
      } else if (
        (event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED') && !session
      ) {
        goTo('/login')
      }
    })

    // 2️⃣ Also try getSession() — handles the case where Supabase already
    //    exchanged the token before our listener attached (e.g. fast redirects).
    supabase.auth.getSession().then(({ data: { session }, error }) => {
      if (error) {
        goTo('/login', { oauthError: error.message })
        return
      }
      if (session?.user) {
        goTo('/student/dashboard')
      }
    })

    // 3️⃣ Safety-net: if nothing resolved in 15 s, redirect to login.
    const timeout = setTimeout(
      () => goTo('/login', { oauthError: 'লগইন সময়সীমা শেষ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।' }),
      15000
    )

    return () => {
      subscription.unsubscribe()
      clearTimeout(timeout)
    }
  }, [navigate])

  return (
    <div className="min-h-screen flex items-center justify-center bg-cream-100">
      <div className="text-center">
        <LoadingSpinner size="lg" />
        <p className="bengali text-brand-dark/60 mt-6">লগইন হচ্ছে, একটু অপেক্ষা করুন...</p>
        <p className="text-xs text-brand-dark/40 mt-2">Authenticating with Google...</p>
      </div>
    </div>
  )
}
