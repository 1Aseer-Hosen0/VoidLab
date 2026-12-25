import Link from 'next/link'
import type { GameDefinition } from '@/games/registry/game-types'
import { gameHref } from '@/games/registry/game-registry'
import { Icon } from '@/components/shared/icons'
import { GameArt } from './game-art'

export function GameCard({ game }: { game: GameDefinition }) {
  return (
    <Link className="cut card" href={gameHref(game.slug)}>
      <span className="in">
        <span className="artw">
          <GameArt kind={game.art} />
          <span className="play">
            <Icon name="play" />
            Play
          </span>
        </span>
        <span className="cb">
          <b className="nm">{game.name}</b>
          <span className="ds">{game.desc}</span>
          <span className="meta">
            <span>{game.genre}</span>
            <span>
              <Icon name="clock" />
              {game.mins} min
            </span>
            {game.ai && <span className="ai">vs CPU</span>}
          </span>
        </span>
      </span>
    </Link>
  )
}
