import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type {
  CentreMembershipWithCentre,
  CoachingCentre,
  Profile,
} from '../types/database'

const ACTIVE_CENTRE_STORAGE_KEY = 'shikkhangon_active_centre_id'

export type ProfileErrorKind = 'permission' | 'not_found' | 'network' | 'unknown'

export interface ProfileError {
  kind: ProfileErrorKind
  status?: number
  code?: string
  message: string
}

interface AuthContextLoadResult {
  profile: Profile | null
  memberships: CentreMembershipWithCentre[]
  error: ProfileError | null
}

export interface SignUpWithEmailInput {
  email: string
  password: string
  fullName?: string
}

export interface AuthContextType {
  user: User | null
  session: Session | null
  profile: Profile | null
  memberships: CentreMembershipWithCentre[]
  activeMembership: CentreMembershipWithCentre | null
  activeCentre: CoachingCentre | null
  loading: boolean
  profileLoading: boolean
  profileError: ProfileError | null
  isEmailVerified: boolean
  isSuperAdmin: boolean
  isCentreAdmin: boolean
  isTeacher: boolean
  isStudent: boolean
  /** @deprecated Legacy compat alias for un-migrated Phase 3 pages */
  isAdmin: boolean
  /** @deprecated Legacy compat alias for un-migrated Phase 3 pages */
  isApproved: boolean
  signInWithGoogle: () => Promise<void>
  signInWithEmail: (email: string, password: string) => Promise<void>
  signUpWithEmail: (input: SignUpWithEmailInput) => Promise<{ needsEmailVerification: boolean }>
  resendVerificationEmail: (email: string) => Promise<void>
  resetPasswordForEmail: (email: string) => Promise<void>
  updatePassword: (newPassword: string) => Promise<void>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
  setActiveCentre: (centreId: string) => void
  selectCentreBySlug: (slug: string) => CentreMembershipWithCentre | null
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

function classifyProfileError(
  error: { code?: string; message?: string },
  status?: number
): ProfileError {
  const rawMessage = error.message || ''
  const isPermissionError =
    status === 401 ||
    status === 403 ||
    error.code === '42501' ||
    /permission denied|row-level security|not allowed|forbidden|jwt/i.test(rawMessage)

  if (isPermissionError) {
    return {
      kind: 'permission',
      status: status ?? 403,
      code: error.code,
      message:
        'প্রোফাইল দেখার অনুমতি পাওয়া যায়নি (403 Forbidden)। অনুগ্রহ করে অ্যাডমিনের সাথে যোগাযোগ করুন।',
    }
  }

  return {
    kind: 'unknown',
    status,
    code: error.code,
    message: rawMessage || 'প্রোফাইল লোড করতে সমস্যা হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।',
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [memberships, setMemberships] = useState<CentreMembershipWithCentre[]>([])
  const [activeCentreId, setActiveCentreId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_CENTRE_STORAGE_KEY)
    } catch {
      return null
    }
  })
  const [loading, setLoading] = useState(true)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState<ProfileError | null>(null)

  const isMountedRef = useRef(true)
  const loadedUserIdRef = useRef<string | null>(null)
  const inFlightRef = useRef<{ userId: string; promise: Promise<AuthContextLoadResult> } | null>(null)

  const fetchUserAndMemberships = async (userId: string): Promise<AuthContextLoadResult> => {
    try {
      const [profileRes, membershipRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
        supabase
          .from('centre_memberships')
          .select('*, centre:coaching_centres(*)')
          .eq('user_id', userId)
          .order('joined_at', { ascending: true }),
      ])

      if (profileRes.error) {
        return {
          profile: null,
          memberships: [],
          error: classifyProfileError(profileRes.error, profileRes.status),
        }
      }

      if (!profileRes.data) {
        return {
          profile: null,
          memberships: [],
          error: {
            kind: 'not_found',
            status: profileRes.status,
            message: 'আপনার Shikkhangon প্রোফাইলটি এখনও তৈরি হয়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।',
          },
        }
      }

      const loadedMemberships = (
        (membershipRes.data as CentreMembershipWithCentre[] | null) ?? []
      ).filter((m) => Boolean(m.centre))

      return {
        profile: profileRes.data as Profile,
        memberships: loadedMemberships,
        error: null,
      }
    } catch (err) {
      console.error('[AuthContext] fetch error:', err)
      return {
        profile: null,
        memberships: [],
        error: {
          kind: 'network',
          message: 'সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে। আপনার ইন্টারনেট সংযোগ পরীক্ষা করুন।',
        },
      }
    }
  }

  const syncDefaultActiveCentre = useCallback(
    (loadedProfile: Profile | null, loadedMemberships: CentreMembershipWithCentre[]) => {
      if (loadedMemberships.length === 0) {
        setActiveCentreId(null)
        return
      }

      setActiveCentreId((prev) => {
        const candidates = [prev, loadedProfile?.last_centre_id].filter(Boolean) as string[]
        for (const candidate of candidates) {
          if (loadedMemberships.some((m) => m.centre_id === candidate)) {
            return candidate
          }
        }
        if (loadedMemberships.length === 1) {
          return loadedMemberships[0].centre_id
        }
        return loadedMemberships[0].centre_id
      })
    },
    []
  )

  const loadContextForUser = useCallback(
    async (
      userId: string,
      options: { allowTriggerWait?: boolean; force?: boolean } = {}
    ): Promise<AuthContextLoadResult> => {
      const { allowTriggerWait = false, force = false } = options

      if (!force && inFlightRef.current?.userId === userId) {
        return inFlightRef.current.promise
      }

      if (!force && loadedUserIdRef.current === userId) {
        return { profile, memberships, error: profileError }
      }

      if (isMountedRef.current) {
        setProfileLoading(true)
        setProfileError(null)
      }

      const task = (async (): Promise<AuthContextLoadResult> => {
        try {
          let result = await fetchUserAndMemberships(userId)

          if (allowTriggerWait && result.error?.kind === 'not_found') {
            for (let retry = 0; retry < 2; retry++) {
              await new Promise((res) => setTimeout(res, 600))
              if (!isMountedRef.current) break
              result = await fetchUserAndMemberships(userId)
              if (result.profile || result.error?.kind !== 'not_found') {
                break
              }
            }
          }

          if (isMountedRef.current) {
            loadedUserIdRef.current = userId
            setProfile(result.profile)
            setMemberships(result.memberships)
            setProfileError(result.error)
            syncDefaultActiveCentre(result.profile, result.memberships)
          }

          return result
        } finally {
          if (inFlightRef.current?.userId === userId) {
            inFlightRef.current = null
          }
          if (isMountedRef.current) {
            setProfileLoading(false)
          }
        }
      })()

      inFlightRef.current = { userId, promise: task }
      return task
    },
    [memberships, profile, profileError, syncDefaultActiveCentre]
  )

  const refreshProfile = useCallback(async () => {
    if (!user) return
    await loadContextForUser(user.id, { force: true })
  }, [loadContextForUser, user])

  useEffect(() => {
    isMountedRef.current = true

    const initSession = async () => {
      try {
        const {
          data: { session: initialSession },
          error,
        } = await supabase.auth.getSession()
        if (error) {
          console.error('[AuthContext] getSession error:', error)
        }
        if (!isMountedRef.current) return

        setSession(initialSession ?? null)
        setUser(initialSession?.user ?? null)

        if (initialSession?.user) {
          await loadContextForUser(initialSession.user.id, { allowTriggerWait: true })
        }
      } catch (err) {
        console.error('[AuthContext] initSession error:', err)
      } finally {
        if (isMountedRef.current) {
          setLoading(false)
        }
      }
    }

    initSession()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      if (!isMountedRef.current) return

      setSession(nextSession)
      setUser(nextSession?.user ?? null)

      if (event === 'SIGNED_OUT' || !nextSession?.user) {
        loadedUserIdRef.current = null
        inFlightRef.current = null
        setProfile(null)
        setMemberships([])
        setActiveCentreId(null)
        setProfileError(null)
        setProfileLoading(false)
        setLoading(false)
        try {
          localStorage.removeItem(ACTIVE_CENTRE_STORAGE_KEY)
        } catch {
          // Ignore storage errors
        }
        return
      }

      if (event === 'INITIAL_SESSION') {
        return
      }

      if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        try {
          await loadContextForUser(nextSession.user.id, {
            allowTriggerWait: event === 'SIGNED_IN',
            force: event === 'USER_UPDATED',
          })
        } finally {
          if (isMountedRef.current) {
            setLoading(false)
          }
        }
        return
      }

      setLoading(false)
    })

    return () => {
      isMountedRef.current = false
      subscription.unsubscribe()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const setActiveCentre = useCallback(
    (centreId: string) => {
      setActiveCentreId(centreId)
      try {
        localStorage.setItem(ACTIVE_CENTRE_STORAGE_KEY, centreId)
      } catch {
        // Ignore storage errors in restricted environments
      }
      if (user) {
        supabase
          .from('profiles')
          .update({ last_centre_id: centreId })
          .eq('id', user.id)
          .then(({ error }) => {
            if (error) console.warn('[AuthContext] could not persist last_centre_id:', error.message)
          })
      }
    },
    [user]
  )

  const selectCentreBySlug = useCallback(
    (slug: string): CentreMembershipWithCentre | null => {
      const match = memberships.find((m) => m.centre?.slug === slug) ?? null
      if (!match || match.status !== 'active') {
        return null
      }
      if (match.centre_id !== activeCentreId) {
        setActiveCentre(match.centre_id)
      }
      return match
    },
    [activeCentreId, memberships, setActiveCentre]
  )

  const signInWithGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: {
          access_type: 'offline',
          prompt: 'consent',
        },
      },
    })
    if (error) throw error
  }

  const signInWithEmail = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    if (error) throw error
  }

  const signUpWithEmail = async ({ email, password, fullName }: SignUpWithEmailInput) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: fullName ? { full_name: fullName.trim() } : undefined,
      },
    })
    if (error) throw error
    return {
      needsEmailVerification: !data.session,
    }
  }

  const resendVerificationEmail = async (email: string) => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    })
    if (error) throw error
  }

  const resetPasswordForEmail = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) throw error
  }

  const updatePassword = async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    if (error) throw error
  }

  const signOut = async () => {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
    loadedUserIdRef.current = null
    inFlightRef.current = null
    setProfile(null)
    setMemberships([])
    setActiveCentreId(null)
    setProfileError(null)
    setProfileLoading(false)
    try {
      localStorage.removeItem(ACTIVE_CENTRE_STORAGE_KEY)
    } catch {
      // Ignore storage errors
    }
  }

  const activeMembership = useMemo(
    () => memberships.find((m) => m.centre_id === activeCentreId) ?? memberships[0] ?? null,
    [activeCentreId, memberships]
  )

  const activeCentre = activeMembership?.centre ?? null
  const isEmailVerified = Boolean(user?.email_confirmed_at)
  const isSuperAdmin = profile?.platform_role === 'super_admin'
  const isCentreAdmin = activeMembership?.role === 'centre_admin' && activeMembership.status === 'active'
  const isTeacher = activeMembership?.role === 'teacher' && activeMembership.status === 'active'
  const isStudent = activeMembership?.role === 'student' && activeMembership.status === 'active'

  // Legacy compatibility flags (for un-migrated Phase 3 pages)
  const isAdmin = isSuperAdmin || isCentreAdmin || profile?.role === 'admin'
  const isApproved =
    activeMembership?.status === 'active' || profile?.account_status === 'active'

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        memberships,
        activeMembership,
        activeCentre,
        loading,
        profileLoading,
        profileError,
        isEmailVerified,
        isSuperAdmin,
        isCentreAdmin,
        isTeacher,
        isStudent,
        isAdmin,
        isApproved,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resendVerificationEmail,
        resetPasswordForEmail,
        updatePassword,
        signOut,
        refreshProfile,
        setActiveCentre,
        selectCentreBySlug,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
