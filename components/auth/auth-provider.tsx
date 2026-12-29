'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { userFromClaims } from '@/lib/auth/claims'
import { signOutAction } from '@/lib/auth/actions'
import type { AuthUser } from '@/lib/auth/types'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'
import { getSupabaseConfig } from '@/lib/supabase/config'
import { clearAccountCache } from '@/lib/stats/store'

interface AuthContextValue {
  configured: boolean
  loading: boolean
  user: AuthUser | null
  isGuest: boolean
  refreshUser: () => Promise<void>
  /** Signs out and sends the visitor to `redirectTo` (defaults to the home page). */
  signOut: (redirectTo?: string) => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const configured = useMemo(() => getSupabaseConfig().configured, [])
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(configured)
  const requestSeq = useRef(0)
  const lastUserId = useRef<string | null>(null)
  const firstPath = useRef(true)

  useEffect(() => {
    lastUserId.current = user?.id ?? null
  }, [user])

  const loadUser = useCallback(async () => {
    const seq = ++requestSeq.current
    const supabase = getSupabaseBrowserClient()
    if (!supabase) {
      if (seq === requestSeq.current) {
        setUser(null)
        setLoading(false)
      }
      return
    }

    try {
      const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()
      const claims = !claimsError ? claimsData?.claims : null
      if (seq !== requestSeq.current) return
      if (!claims?.sub) {
        setUser(null)
        return
      }

      const base = userFromClaims(claims)
      if (!base) {
        setUser(null)
        return
      }

      // Show the authenticated shell immediately, then enrich from profile/auth.
      setUser(base)

      const [profileResult, userResult] = await Promise.allSettled([
        supabase.from('profiles').select('username').eq('id', base.id).maybeSingle(),
        supabase.auth.getUser(),
      ])
      if (seq !== requestSeq.current) return

      let username: string | null = null
      let profileMissing = true
      if (profileResult.status === 'fulfilled' && !profileResult.value.error && profileResult.value.data?.username) {
        username = profileResult.value.data.username
        profileMissing = false
      }

      let emailVerified: boolean | null = null
      let email: string | null = null
      let createdAt: string | null = null
      if (userResult.status === 'fulfilled' && !userResult.value.error && userResult.value.data.user) {
        const authUser = userResult.value.data.user
        emailVerified = Boolean(authUser.email_confirmed_at)
        email = authUser.email ?? null
        createdAt = authUser.created_at ?? null
      }

      const enriched = userFromClaims(claims, { username, emailVerified, createdAt, profileMissing })
      if (enriched) {
        if (email) enriched.email = email
        setUser(enriched)
      }
    } catch {
      // Offline or storage blocked: keep the user signed out; guest mode still works.
      if (seq === requestSeq.current) setUser(null)
    } finally {
      if (seq === requestSeq.current) setLoading(false)
    }
  }, [])

  // Server actions (sign in, email verification, password reset) change the
  // session cookies before redirecting, so re-read the session on navigation.
  useEffect(() => {
    if (firstPath.current) {
      firstPath.current = false
      return
    }
    if (!configured) return
    void loadUser()
  }, [pathname, configured, loadUser])

  useEffect(() => {
    if (!configured) {
      setLoading(false)
      return
    }
    const supabase = getSupabaseBrowserClient()
    if (!supabase) {
      setLoading(false)
      return
    }

    void loadUser()

    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        const previous = lastUserId.current
        if (previous) clearAccountCache(previous)
        lastUserId.current = null
        setUser(null)
        setLoading(false)
        return
      }
      if (
        event === 'INITIAL_SESSION' ||
        event === 'SIGNED_IN' ||
        event === 'TOKEN_REFRESHED' ||
        event === 'USER_UPDATED' ||
        event === 'PASSWORD_RECOVERY'
      ) {
        // Defer so Supabase calls inside loadUser do not deadlock the auth callback.
        setTimeout(() => {
          void loadUser()
        }, 0)
      }
    })

    return () => {
      data.subscription.unsubscribe()
    }
  }, [configured, loadUser])

  const refreshUser = useCallback(async () => {
    await loadUser()
  }, [loadUser])

  const signOut = useCallback(async (redirectTo?: string) => {
    const target = redirectTo || '/'
    const previous = lastUserId.current ?? user?.id ?? null
    const supabase = getSupabaseBrowserClient()
    let serverFallback = false
    if (supabase) {
      try {
        await supabase.auth.signOut({ scope: 'local' })
      } catch {
        serverFallback = true
      }
    }
    if (serverFallback) {
      // Server action clears cookies and redirects (Settings passes its own path).
      if (previous) clearAccountCache(previous)
      await signOutAction(target)
      return
    }
    if (previous) clearAccountCache(previous)
    lastUserId.current = null
    setUser(null)
    router.refresh()
    // Staying on the same page (e.g. signing out from Settings) needs no navigation.
    if (target !== pathname) router.push(target)
  }, [pathname, router, user?.id])

  const value = useMemo<AuthContextValue>(
    () => ({
      configured,
      loading,
      user,
      isGuest: !loading && !user,
      refreshUser,
      signOut,
    }),
    [configured, loading, user, refreshUser, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
