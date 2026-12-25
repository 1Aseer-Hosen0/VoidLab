import Link from 'next/link'
import type { GameDefinition } from '@/games/registry/game-types'
import { gameHref } from '@/games/registry/game-registry'
import { GameArt } from '@/components/games/game-art'
import { Icon } from '@/components/shared/icons'
import { STATE_LABEL, type DailyStatus } from './daily'

export function DayCard({ game, status }: { game: GameDefinition; status: DailyStatus | null }) {
  const state = status?.state ?? 'new'
  const action = state === 'new' ? 'Play daily' : state === 'play' ? 'Continue' : 'View result'
  const primary = state === 'new' || state === 'play'

  return (
    <article className="cut dc">
      <div className="in">
        <div className="dc-art">
          <GameArt kind={game.art} />
        </div>
        <div className="dc-body">
          <div className="dc-head">
            <h2>{game.name}</h2>
            {status && <span className={`dstate ${state}`}>{STATE_LABEL[state]}</span>}
          </div>
          <p className="dc-desc">{game.desc}</p>
          <p className="dc-meta">
            <span className="dc-label">{status?.label ?? 'Daily puzzle'}</span>
            {status?.detail && <span>{status.detail}</span>}
          </p>
          <div className="dc-foot">
            <div className="dc-stats">
              <span className="dc-stat">
                <b>{status ? status.streak : '–'}</b>
                <small>day streak</small>
              </span>
              <span className="dc-stat">
                <b>{status ? status.best : '–'}</b>
                <small>best</small>
              </span>
            </div>
            <Link className={`btn${primary ? ' pri' : ''}`} href={gameHref(game.slug)}>
              <Icon name="play" />
              {action}
            </Link>
          </div>
        </div>
      </div>
    </article>
  )
}
