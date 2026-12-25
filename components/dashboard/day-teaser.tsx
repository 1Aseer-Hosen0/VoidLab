import Link from 'next/link'
import { gameHref } from '@/games/registry/game-registry'
import { Icon } from '@/components/shared/icons'
import { Countdown } from '@/components/day-up/countdown'
import { dailyGames, STATE_LABEL, type DailyStatus } from '@/components/day-up/daily'

const MAX_TEASER_GAMES = 4

export function DayTeaser({ statuses }: { statuses: DailyStatus[] | null }) {
  const featured = dailyGames.slice(0, MAX_TEASER_GAMES)

  return (
    <article className="cut daily" aria-labelledby="dayup-title">
      <div className="in">
        <h2 id="dayup-title">Day Up</h2>
        <p>Fresh daily puzzles. Solve them before midnight to build your streak.</p>
        <ul className="dmini">
          {featured.map((g) => {
            const s = statuses?.find((x) => x.slug === g.slug)
            return (
              <li key={g.slug}>
                <Link className="dmini-link" href={gameHref(g.slug)}>
                  <span className="dmini-name">{g.name}</span>
                  {s && <span className={`dstate ${s.state}`}>{STATE_LABEL[s.state]}</span>}
                </Link>
              </li>
            )
          })}
        </ul>
        <div className="dft">
          <span className="cdw">
            <Icon name="clock" />
            Resets in <Countdown className="cdv" />
          </span>
          <Link className="btn pri" href="/day-up">
            <Icon name="play" />
            Open Day Up
          </Link>
        </div>
      </div>
    </article>
  )
}
