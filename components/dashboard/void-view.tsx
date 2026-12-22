'use client'

import { openPick, PlatformShell } from '@/components/layout/platform-shell'
import { games } from '@/games/registry/game-registry'
import { useDailyStatus } from '@/components/day-up/use-daily-status'
import { Hero } from './hero'
import { DayTeaser } from './day-teaser'

export function VoidView() {
  const data = useDailyStatus()

  return (
    <PlatformShell active="void">
      {({ message, announce }) => (
        <section className="hero pre" id="top" aria-labelledby="void-title">
          <Hero
            message={message}
            onQuickStart={(min, max) => {
              const msg = openPick(games.filter((g) => g.mins >= min && g.mins <= max))
              if (msg) announce(msg)
            }}
          />
          <DayTeaser statuses={data?.statuses ?? null} />
        </section>
      )}
    </PlatformShell>
  )
}
