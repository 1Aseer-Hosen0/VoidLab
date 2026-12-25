'use client'

import { useCallback, useEffect, useState } from 'react'
import { readPlatformStats, type PlatformStats } from './stats-data'

/** Full platform stats from local saves. Refreshes on focus, storage changes, and local midnight. */
export function usePlatformStats(): { stats: PlatformStats | null; refresh: () => void } {
  const [stats, setStats] = useState<PlatformStats | null>(null)

  const refresh = useCallback(() => {
    const next = readPlatformStats(new Date())
    setStats((prev) => {
      if (!prev) return next
      const strip = (s: PlatformStats) => ({ ...s, updatedAt: 0 })
      return JSON.stringify(strip(prev)) === JSON.stringify(strip(next)) ? prev : next
    })
  }, [])

  useEffect(() => {
    refresh()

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

    const onFocus = () => refresh()
    const onVisible = () => {
      if (!document.hidden) refresh()
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key.startsWith('voidlab:')) refresh()
    }

    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('storage', onStorage)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('storage', onStorage)
    }
  }, [refresh])

  return { stats, refresh }
}
