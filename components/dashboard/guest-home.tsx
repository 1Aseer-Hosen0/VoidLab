import Link from 'next/link'
import { gameHref, games, gamesBySlug } from '@/games/registry/game-registry'
import { GameCard } from '@/components/games/game-card'
import { Icon } from '@/components/shared/icons'
import type { DailyStatus } from '@/components/day-up/daily'
import type { ActiveRun } from '@/components/stats/stats-data'
import { Hero } from './hero'
import { DayTeaser } from './day-teaser'

const FEATURED_SLUGS = ['wordle', '2048', 'signal', 'echo'] as const

interface GuestHomeProps {
  configured: boolean
  message: string
  statuses: DailyStatus[] | null
  activeRuns: ActiveRun[]
  onQuickStart: (min: number, max: number) => void
}

export function GuestHome({ configured, message, statuses, activeRuns, onQuickStart }: GuestHomeProps) {
  const featured = FEATURED_SLUGS.map((slug) => gamesBySlug[slug]).filter(Boolean)

  return (
    <div className="hm">
      <section className="hero pre" id="top" aria-labelledby="void-title">
        <div className="hm-guest-hero">
          <Hero message={message} onQuickStart={onQuickStart} />
          {configured && (
            <div className="hm-guest-cta">
              <Link className="btn pri" href="/register">
                Create free account
              </Link>
              <Link className="btn" href="/login">
                Sign in
              </Link>
              <span className="hm-guest-note">Play free as a guest, or sync stats everywhere.</span>
            </div>
          )}
        </div>
        <DayTeaser statuses={statuses} />
      </section>

      {activeRuns.length > 0 && (
        <section className="hm-sec" aria-labelledby="hm-guest-resume">
          <div className="sh">
            <div className="hm-sh-left">
              <h2 id="hm-guest-resume">Pick up where you left off</h2>
              <span>Saved in this browser</span>
            </div>
            <Link className="hm-sh-link" href="/stats">
              View stats
            </Link>
          </div>
          <ul className="hm-runs">
            {activeRuns.slice(0, 4).map((run) => (
              <li key={`${run.slug}-${run.modeLabel}`}>
                <Link className="cut hm-run" href={gameHref(run.slug)}>
                  <span className="in">
                    <span className="hm-run-copy">
                      <b>{run.gameName}</b>
                      <span>{run.modeLabel}</span>
                      <small>{run.detail}</small>
                    </span>
                    <span className="hm-run-go">
                      <Icon name="play" />
                      Resume
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="hm-sec" aria-labelledby="hm-featured-title">
        <div className="sh">
          <div className="hm-sh-left">
            <h2 id="hm-featured-title">Start playing now</h2>
            <span>{games.length} single-player games in the Lab</span>
          </div>
          <Link className="hm-sh-link" href="/lab">
            Browse all {games.length} games
          </Link>
        </div>
        <div className="grid">
          {featured.map((game) => (
            <GameCard key={game.slug} game={game} />
          ))}
        </div>
      </section>

      <section className="hm-sec" aria-labelledby="hm-why-title">
        <div className="sh">
          <div className="hm-sh-left">
            <h2 id="hm-why-title">Why sign in?</h2>
            <span>Guest play always works. An account unlocks the rest.</span>
          </div>
        </div>
        <div className="hm-perks">
          <article className="cut hm-perk">
            <div className="in">
              <span className="hm-perk-ic" aria-hidden="true">
                <Icon name="reset" />
              </span>
              <h3>Cloud sync</h3>
              <p>Keep your streaks, records, and finished rounds synced across your phone and desktop automatically.</p>
            </div>
          </article>
          <article className="cut hm-perk">
            <div className="in">
              <span className="hm-perk-ic" aria-hidden="true">
                <Icon name="cup" />
              </span>
              <h3>Global leaderboards</h3>
              <p>Compare best scores, daily streaks, and 3BV/s rates across all {games.length} games with percentile rankings.</p>
            </div>
          </article>
          <article className="cut hm-perk">
            <div className="in">
              <span className="hm-perk-ic" aria-hidden="true">
                <Icon name="flame" />
              </span>
              <h3>History &amp; achievements</h3>
              <p>Track 16 achievements, daily play calendars, and bring existing guest progress with you when you join.</p>
            </div>
          </article>
        </div>
        {configured && (
          <div className="hm-perk-bar">
            <p>
              <strong>Ready to save your progress?</strong> Create an account in seconds, or check the boards first.
            </p>
            <div className="hm-perk-acts">
              <Link className="btn pri" href="/register">
                Create account
              </Link>
              <Link className="btn" href="/leaderboard">
                View leaderboards
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
