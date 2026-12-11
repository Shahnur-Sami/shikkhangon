import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { resolvePostLoginPath, ROUTES } from '../lib/authRouting'
import { supabase } from '../lib/supabase'
import LoadingSpinner from '../components/LoadingSpinner'

export default function AuthCallbackPage() {
  const navigate = useNavigate()
  const { user, profile, memberships, loading, profileLoading, refreshProfile } = useAuth()
  const navigated = useRef(false)
  const refreshTriggered = useRef(false)

  useEffect(() => {
    const goTo = (path: string, state?: Record<string, string>) => {
      if (!navigated.current) {
        navigated.current = true
        navigate(path, { replace: true, state })
      }
    }

    const searchParams = new URLSearchParams(window.location.search)
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const oauthError =
      searchParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error_description') ||
      hashParams.get('error')

    if (oauthError) {
      goTo(ROUTES.login, { oauthError })
      return
    }

    if (searchParams.get('type') === 'recovery' || hashParams.get('type') === 'recovery') {
      goTo(ROUTES.resetPassword)
      return
    }

    const timeout = setTimeout(() => {
      if (!navigated.current) {
        goTo(ROUTES.login, {
          oauthError: 'Authentication timed out. Please try signing in again.',
        })
      }
    }, 15000)

    return () => clearTimeout(timeout)
  }, [navigate])

  useEffect(() => {
    if (navigated.current || loading || profileLoading) return

    if (!user) {
      supabase.auth.getSession().then(({ data }) => {
        if (!data.session && !navigated.current) {
          navigated.current = true
          navigate(ROUTES.login, { replace: true })
        }
      })
      return
    }

    if (!profile && !refreshTriggered.current) {
      refreshTriggered.current = true
      refreshProfile()
      return
    }

    if (profile) {
      navigated.current = true
      const dest = resolvePostLoginPath(profile, memberships, { preferLastCentre: true })
      navigate(dest, { replace: true })
    }
  }, [user, profile, memberships, loading, profileLoading, navigate, refreshProfile])

  return (
    <div className="min-h-screen flex items-center justify-center bg-cream-100">
      <div className="text-center">
        <LoadingSpinner size="lg" />
        <p className="bengali text-brand-dark/60 mt-6">সাইন ইন যাচাই হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন...</p>
        <p className="text-xs text-brand-dark/40 mt-2">Completing Shikkhangon authentication...</p>
      </div>
    </div>
  )
}
