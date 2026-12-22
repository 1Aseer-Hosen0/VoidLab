import Link from 'next/link'
import { Icon } from '@/components/shared/icons'
import { Countdown } from '@/components/day-up/countdown'
import { dailyGames, STATE_LABEL, type DailyStatus } from '@/components/day-up/daily'

export function DayTeaser({ statuses }: { statuses: DailyStatus[] | null }) {
  return (
    <article className="cut daily" aria-labelledby="dayup-title">
      <div className="in">
        <h2 id="dayup-title">Day Up</h2>
        <p>Fresh daily puzzles. Solve them before midnight to build your streak.</p>
        <ul className="dmini">
          {dailyGames.map((g) => {
            const s = statuses?.find((x) => x.slug === g.slug)
            return (
              <li key={g.slug}>
                <span className="dmini-name">{g.name}</span>
                {s && <span className={`dstate ${s.state}`}>{STATE_LABEL[s.state]}</span>}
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
