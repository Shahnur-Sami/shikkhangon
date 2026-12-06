import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { User, Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Profile } from '../types/database'

export type ProfileErrorKind = 'permission' | 'not_found' | 'network' | 'unknown'

export interface ProfileError {
  kind: ProfileErrorKind
  status?: number
  code?: string
  message: string
}

interface AuthContextType {
  user: User | null
  session: Session | null
  profile: Profile | null
  loading: boolean
  profileLoading: boolean
  profileError: ProfileError | null
  signInWithGoogle: () => Promise<void>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
  isAdmin: boolean
  isStudent: boolean
  isApproved: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

interface ProfileFetchResult {
  profile: Profile | null
  error: ProfileError | null
}

function classifyProfileError(
  error: { code?: string; message?: string; details?: string; hint?: string },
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
        'প্রোফাইল দেখার অনুমতি পাওয়া যায়নি (403 Forbidden)। Supabase-এ আপনার প্রোফাইল পড়ার RLS নীতি সক্রিয় আছে কিনা তা পরীক্ষা করুন বা অ্যাডমিনের সাথে যোগাযোগ করুন।',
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
  const [loading, setLoading] = useState(true)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState<ProfileError | null>(null)

  const isMountedRef = useRef(true)
  const loadedUserIdRef = useRef<string | null>(null)
  const inFlightRef = useRef<{ userId: string; promise: Promise<ProfileFetchResult> } | null>(null)

  const fetchProfile = async (userId: string): Promise<ProfileFetchResult> => {
    try {
      const { data, error, status } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle()

      if (error) {
        console.error('Error fetching profile:', { status, code: error.code, message: error.message })
        return { profile: null, error: classifyProfileError(error, status) }
      }

      if (!data) {
        return {
          profile: null,
          error: {
            kind: 'not_found',
            status,
            message: 'আপনার শিক্ষার্থী প্রোফাইলটি এখনও তৈরি হয়নি বা খুঁজে পাওয়া যায়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন অথবা অ্যাডমিনের সাথে যোগাযোগ করুন।',
          },
        }
      }

      return { profile: data as Profile, error: null }
    } catch (err) {
      console.error('Profile fetch error:', err)
      return {
        profile: null,
        error: {
          kind: 'network',
          message: 'সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে। আপনার ইন্টারনেট সংযোগ পরীক্ষা করে পুনরায় চেষ্টা করুন।',
        },
      }
    }
  }

  const loadProfileForUser = async (
    userId: string,
    options: { allowTriggerWait?: boolean; force?: boolean } = {}
  ): Promise<ProfileFetchResult> => {
    const { allowTriggerWait = false, force = false } = options

    // Reuse an already in-flight request for the same user to avoid duplicate calls.
    if (!force && inFlightRef.current?.userId === userId) {
      return inFlightRef.current.promise
    }

    // Do not auto-retry if we already resolved (success or terminal error) for this user.
    if (!force && loadedUserIdRef.current === userId) {
      return { profile, error: profileError }
    }

    if (isMountedRef.current) {
      setProfileLoading(true)
      setProfileError(null)
    }

    const task = (async (): Promise<ProfileFetchResult> => {
      try {
        let result = await fetchProfile(userId)

        // Only if the query succeeded cleanly (200) and returned 0 rows right after
        // signup, allow at most 2 short checks for the DB trigger to commit.
        // NEVER retry on 403 / permission / network / unknown errors, and NEVER
        // attempt a client-side fallback profile insert/upsert.
        if (allowTriggerWait && result.error?.kind === 'not_found') {
          for (let retry = 0; retry < 2; retry++) {
            await new Promise((res) => setTimeout(res, 600))
            if (!isMountedRef.current) break
            result = await fetchProfile(userId)
            if (result.profile || result.error?.kind !== 'not_found') {
              break
            }
          }
        }

        if (isMountedRef.current) {
          loadedUserIdRef.current = userId
          setProfile(result.profile)
          setProfileError(result.error)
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
  }

  const refreshProfile = async () => {
    if (!user) return
    await loadProfileForUser(user.id, { force: true })
  }

  useEffect(() => {
    isMountedRef.current = true

    const initSession = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession()
        if (error) {
          console.error('Error getting initial session:', error)
        }
        if (!isMountedRef.current) return

        setSession(session ?? null)
        setUser(session?.user ?? null)

        if (session?.user) {
          await loadProfileForUser(session.user.id, { allowTriggerWait: true })
        }
      } catch (err) {
        console.error('Session initialization error:', err)
      } finally {
        if (isMountedRef.current) {
          setLoading(false)
        }
      }
    }

    initSession()

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, nextSession) => {
        if (!isMountedRef.current) return

        setSession(nextSession)
        setUser(nextSession?.user ?? null)

        if (event === 'SIGNED_OUT' || !nextSession?.user) {
          loadedUserIdRef.current = null
          inFlightRef.current = null
          setProfile(null)
          setProfileError(null)
          setProfileLoading(false)
          setLoading(false)
          return
        }

        if (event === 'INITIAL_SESSION') {
          // Handled by initSession() above; avoid duplicate parallel fetches.
          return
        }

        if (event === 'SIGNED_IN') {
          try {
            await loadProfileForUser(nextSession.user.id, { allowTriggerWait: true })
          } finally {
            if (isMountedRef.current) {
              setLoading(false)
            }
          }
          return
        }

        if (event === 'USER_UPDATED') {
          try {
            await loadProfileForUser(nextSession.user.id, { force: true })
          } finally {
            if (isMountedRef.current) {
              setLoading(false)
            }
          }
          return
        }

        setLoading(false)
      }
    )

    return () => {
      isMountedRef.current = false
      subscription.unsubscribe()
    }
  }, [])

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

  const signOut = async () => {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
    loadedUserIdRef.current = null
    inFlightRef.current = null
    setProfile(null)
    setProfileError(null)
    setProfileLoading(false)
  }

  const isAdmin = profile?.role === 'admin'
  const isStudent = profile?.role === 'student'
  const isApproved = profile?.account_status === 'active'

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        profileLoading,
        profileError,
        signInWithGoogle,
        signOut,
        refreshProfile,
        isAdmin,
        isStudent,
        isApproved,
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
