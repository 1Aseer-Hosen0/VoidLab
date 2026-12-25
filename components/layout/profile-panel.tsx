'use client'

import Link from 'next/link'
import type { Ref } from 'react'
import { Icon } from '@/components/shared/icons'
import { usePlatformStats } from '@/components/stats/use-platform-stats'
import { fmtMoney, fmtNum, fmtPct } from '@/components/stats/stats-data'
import type { PlatformSection } from './sidebar'

interface ProfilePanelProps {
  active: PlatformSection
  open: boolean
  onClose: () => void
  closeRef: Ref<HTMLButtonElement>
}

export function ProfilePanel({ active, open, onClose, closeRef }: ProfilePanelProps) {
  const { stats } = usePlatformStats()

  const bests: { label: string; value: string }[] = []
  if (stats) {
    if (stats.games.merge.best > 0) bests.push({ label: '2048', value: fmtNum(stats.games.merge.best) })
    if (stats.games.wordle.daily.best > 0) {
      bests.push({ label: 'Wordle streak', value: String(stats.games.wordle.daily.best) })
    }
    if (stats.games.sudoku.allTimeScore > 0) {
      bests.push({ label: 'Sudoku score', value: fmtNum(stats.games.sudoku.allTimeScore) })
    }
    if (stats.games.echo.totalStars > 0) {
      bests.push({ label: 'Echo stars', value: fmtNum(stats.games.echo.totalStars) })
    }
    if (stats.games.blackjack.hasData && stats.games.blackjack.peak > 0) {
      bests.push({ label: 'Blackjack peak', value: fmtMoney(stats.games.blackjack.peak) })
    }
    if (stats.games.verbal.hasData) bests.push({ label: 'Verbal Memory', value: fmtNum(stats.games.verbal.best) })
    if (stats.games.number.hasData) bests.push({ label: 'Number Memory', value: `${stats.games.number.best}d` })
    if (stats.games.visual.hasData) bests.push({ label: 'Visual Memory', value: `Lv ${stats.games.visual.best}` })
  }

  return (
    <aside className={`me${open ? ' open' : ''}`} id="me" aria-label="Your profile">
      <button ref={closeRef} className="x" type="button" aria-label="Close profile" onClick={onClose}>
        <Icon name="x" />
      </button>
      <div className="who">
        <div className="cut avatar" aria-hidden="true">
          <span className="in">G</span>
        </div>
        <div>
          <b>Guest player</b>
          <small>No account needed</small>
        </div>
      </div>
      <section className="me-sec">
        <h3>Your stats</h3>
        {!stats || stats.activeGames === 0 ? (
          <p className="note">No stats yet. Pick a game from the Lab to start playing.</p>
        ) : (
          <div className="me-stats">
            <dl className="me-grid">
              <div>
                <dt>Games played</dt>
                <dd>
                  {stats.activeGames}/{stats.totalGames}
                </dd>
              </div>
              <div>
                <dt>Today’s Day Up</dt>
                <dd>
                  {stats.dailySolvedToday}/{stats.dailyTotalGames}
                </dd>
              </div>
              <div>
                <dt>Top streak</dt>
                <dd className={stats.topLiveDailyStreak.streak > 0 ? 'me-acc' : ''}>
                  {stats.topLiveDailyStreak.streak}
                </dd>
              </div>
              <div>
                <dt>Win rate</dt>
                <dd>{fmtPct(stats.winLossWon, stats.winLossPlayed)}</dd>
              </div>
            </dl>
            {bests.length > 0 && (
              <ul className="me-bests">
                {bests.slice(0, 4).map((b) => (
                  <li key={b.label}>
                    <span>{b.label}</span>
                    <b>{b.value}</b>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {active !== 'stats' && (
          <Link className="btn me-link" href="/stats" onClick={onClose}>
            <Icon name="chart" />
            View all stats
          </Link>
        )}
      </section>
      <p className="note">Progress is saved locally in this browser.</p>
    </aside>
  )
}
