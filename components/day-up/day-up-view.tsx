'use client'

import { PlatformShell } from '@/components/layout/platform-shell'
import { Icon } from '@/components/shared/icons'
import { Countdown } from './countdown'
import { dailyGames } from './daily'
import { DayCard } from './day-card'
import { useDailyStatus } from './use-daily-status'

export function DayUpView() {
  const data = useDailyStatus()

  return (
    <PlatformShell active="day-up">
      {({ message }) => (
        <section className="du" aria-labelledby="du-title">
          <header className="du-head">
            <div>
              <h1 id="du-title">Day Up</h1>
              <p className="lead">Fresh daily puzzles every day. Finish before midnight to keep your streak going.</p>
            </div>
            <div className="cut timer">
              <div className="in">
                <span className="clabel">
                  <Icon name="clock" />
                  Resets in
                </span>
                <Countdown className="ct" />
              </div>
            </div>
          </header>
          <p className="msg" aria-hidden="true">
            {message}
          </p>
          <div className="sh">
            <h2>Today’s puzzles</h2>
            {data && <span>{data.dateLabel}</span>}
          </div>
          <ul className="dlist">
            {dailyGames.map((g) => (
              <li key={g.slug}>
                <DayCard game={g} status={data?.statuses.find((s) => s.slug === g.slug) ?? null} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </PlatformShell>
  )
}
