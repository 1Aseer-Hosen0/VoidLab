'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useAuth } from '@/components/auth/auth-provider'
import {
  computeScopedStats,
  type AccountExtras,
  type ActivitySummary,
  type ScopedStatsComputation,
} from '@/lib/stats/selectors'
import {
  getRuntimeSnapshot,
  getServerRuntimeSnapshot,
  subscribeRuntime,
  type RuntimeSnapshot,
} from '@/lib/stats/runtime'
import { subscribeStatsChanges } from '@/lib/stats/store'
import type { PlatformStats } from './stats-data'

export interface PlatformStatsResult {
  stats: PlatformStats | null
  /** 'guest' for signed-out visitors, 'account' for signed-in users. */
  mode: 'guest' | 'account'
  /** Signed-in only: overall, activity, per-game breakdown, and achievements. */
  account: AccountExtras | null
  /** Signed-out only: activity from guest sessions recorded since the baseline snapshot. */
  guestActivity: ActivitySummary | null
  guestSessionCount: number
  /** Migration + sync status from the statistics runtime. */
  runtime: RuntimeSnapshot
  refresh: () => void
}

function sameComputation(a: ScopedStatsComputation, b: ScopedStatsComputation): boolean {
  if (a.mode !== b.mode) return false
  if (a.guestSessionCount !== b.guestSessionCount) return false
  const strip = (s: PlatformStats) => ({ ...s, updatedAt: 0 })
  return (
    JSON.stringify(strip(a.stats)) === JSON.stringify(strip(b.stats)) &&
    JSON.stringify(a.account) === JSON.stringify(b.account) &&
    JSON.stringify(a.guestActivity) === JSON.stringify(b.guestActivity)
  )
}

/**
 * Platform statistics for the current viewer. Guests see local guest data;
 * signed-in users see their account copy. Refreshes on focus, storage changes,
 * stats mutations, auth changes, and local midnight.
 */
export function usePlatformStats(): PlatformStatsResult {
  const { loading, user } = useAuth()
  const uid = user?.id ?? null
  const runtime = useSyncExternalStore(subscribeRuntime, getRuntimeSnapshot, getServerRuntimeSnapshot)
  const [snapshot, setSnapshot] = useState<ScopedStatsComputation | null>(null)
  const authRef = useRef<{ loading: boolean; userId: string | null }>({ loading, userId: uid })
  authRef.current = { loading, userId: uid }

  const refresh = useCallback(() => {
    const current = authRef.current
    // While the session is being restored, avoid briefly showing guest stats.
    if (current.loading) return
    const next = computeScopedStats(current.userId, new Date())
    setSnapshot((prev) => {
      if (!prev) return next
      return sameComputation(prev, next) ? prev : next
    })
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh, loading, uid])

  useEffect(() => {
    const unsub = subscribeStatsChanges(() => refresh())
    const onFocus = () => refresh()
    const onVisible = () => {
      if (!document.hidden) refresh()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)

    let timer: ReturnType<typeof setTimeout>
    const scheduleMidnight = () => {
      const now = new Date()
      const midnight = new Date(now)
      midnight.setHours(24, 0, 0, 0)
      timer = setTimeout(
        () => {
          refresh()
          scheduleMidnight()
        },
        Math.max(1000, midnight.getTime() - now.getTime() + 250),
      )
    }
    scheduleMidnight()

    return () => {
      unsub()
      clearTimeout(timer)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  return {
    stats: snapshot?.stats ?? null,
    mode: snapshot?.mode ?? 'guest',
    account: snapshot?.account ?? null,
    guestActivity: snapshot?.guestActivity ?? null,
    guestSessionCount: snapshot?.guestSessionCount ?? 0,
    runtime,
    refresh,
  }
}
