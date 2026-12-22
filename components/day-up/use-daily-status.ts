'use client'

import { useCallback, useEffect, useState } from 'react'
import { formatDay, readDailyStatuses, type DailyStatus } from './daily'

export interface DailyStatusData {
  statuses: DailyStatus[]
  dateLabel: string
}

/** Today's daily progress from local saves. Refreshes on focus, storage changes and local midnight. */
export function useDailyStatus(): DailyStatusData | null {
  const [data, setData] = useState<DailyStatusData | null>(null)

  const refresh = useCallback(() => {
    const now = new Date()
    const next: DailyStatusData = { statuses: readDailyStatuses(now), dateLabel: formatDay(now) }
    setData((prev) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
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

  return data
}
