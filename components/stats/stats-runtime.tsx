'use client'

import { useEffect } from 'react'
import { useAuth } from '@/components/auth/auth-provider'
import { bootstrapStats, syncRuntimeAuth } from '@/lib/stats/runtime'

/**
 * Invisible bridge that keeps the statistics runtime in step with auth state
 * and captures the frozen legacy baseline on first load. Mounted once in the
 * root layout inside `AuthProvider`.
 */
export function StatsRuntime() {
  const { configured, loading, user } = useAuth()
  const userId = user?.id ?? null

  useEffect(() => {
    bootstrapStats()
  }, [])

  useEffect(() => {
    syncRuntimeAuth({ configured, loading, userId })
  }, [configured, loading, userId])

  return null
}
