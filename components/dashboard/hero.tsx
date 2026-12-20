import { games, quickStartBuckets } from '@/games/registry/game-registry'
import { DailyCard } from './daily-card'

interface HeroProps {
  hidden: boolean
  message: string
  onQuickStart: (min: number, max: number) => void
}

const buckets = quickStartBuckets.map((b) => ({
  ...b,
  count: games.filter((g) => g.mins >= b.min && g.mins <= b.max).length,
}))

export function Hero({ hidden, message, onQuickStart }: HeroProps) {
  return (
    <section className="hero pre" id="top" hidden={hidden}>
      <div>
        <h1>How long have you got?</h1>
        <p className="lead">{'Pick a length and we\u2019ll open a game that fits. No account, no setup.'}</p>
        <div className="times">
          {buckets.map((b) => (
            <button
              key={b.minutes}
              type="button"
              className="cut qs"
              disabled={!b.count}
              aria-label={`${b.title}, ${b.range.charAt(0).toLowerCase()}${b.range.slice(1)}`}
              onClick={() => onQuickStart(b.min, b.max)}
            >
              <span className="in">
                <b>
                  {b.minutes}
                  <i>min</i>
                </b>
                <strong>{b.title}</strong>
                <small>{b.range}</small>
              </span>
            </button>
          ))}
        </div>
        <p className="msg" aria-hidden="true">
          {message}
        </p>
      </div>
      <DailyCard />
    </section>
  )
}
