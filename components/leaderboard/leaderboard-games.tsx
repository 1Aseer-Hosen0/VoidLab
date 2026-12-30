'use client'

import type { RefObject } from 'react'
import { Icon } from '@/components/shared/icons'
import { LEADERBOARD_GAMES, type GameId } from '@/lib/leaderboard/model'

interface LeaderboardGamesProps {
  active: GameId
  open: boolean
  onClose: () => void
  closeRef: RefObject<HTMLButtonElement | null>
  onSelect: (gameId: GameId) => void
}

/**
 * Right-hand game list. Lives in the profile panel's slot (`.me`) so desktop
 * keeps its three columns and small screens reuse the drawer.
 */
export function LeaderboardGames({ active, open, onClose, closeRef, onSelect }: LeaderboardGamesProps) {
  return (
    <aside className={`me lb-nav${open ? ' open' : ''}`} id="me" aria-label="Game list">
      <button ref={closeRef} className="x" type="button" aria-label="Close game list" onClick={onClose}>
        <Icon name="x" />
      </button>
      <div className="lb-nav-head">
        <h3>Games</h3>
        <p className="note">Pick a game to see its top 50.</p>
      </div>
      <nav aria-label="Leaderboard games">
        <ul className="lb-nav-list">
          {LEADERBOARD_GAMES.map((game) => {
            const on = game.id === active
            return (
              <li key={game.id}>
                <button
                  type="button"
                  className={on ? 'on' : undefined}
                  aria-current={on ? 'true' : undefined}
                  onClick={() => {
                    onSelect(game.id)
                    onClose()
                  }}
                >
                  {game.name}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
    </aside>
  )
}
