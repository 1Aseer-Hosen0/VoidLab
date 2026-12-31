'use client'

import { usePathname } from 'next/navigation'
import { GameArt } from '@/components/games/game-art'
import { Icon } from '@/components/shared/icons'
import type { GameArt as GameArtKind } from '@/games/registry/game-types'

const SHOWCASE_TILES: { name: string; art: GameArtKind }[] = [
  { name: 'Wordle', art: 'wordle' },
  { name: 'Sudoku', art: 'sudoku' },
  { name: 'Minesweeper', art: 'minesweeper' },
  { name: 'Signal', art: 'signal' },
  { name: 'Drop Four', art: 'dropfour' },
  { name: 'Echo', art: 'echo' },
]

function showcaseCopy(pathname: string): { headline: string; lead: string } {
  if (pathname.startsWith('/register')) {
    return {
      headline: 'Play here. Keep it all.',
      lead: 'One free VoidLab account keeps every streak, personal best, and saved session synced across your devices.',
    }
  }
  if (pathname.startsWith('/forgot-password') || pathname.startsWith('/reset-password')) {
    return {
      headline: 'Back in the lab in a minute.',
      lead: 'Your synced stats, streaks, and leaderboard rankings stay safe while you reset your password.',
    }
  }
  if (pathname.startsWith('/verify-email')) {
    return {
      headline: 'Almost ready to sync.',
      lead: 'Confirm your email once to protect your account and keep password recovery enabled.',
    }
  }
  return {
    headline: 'Your games. Every device.',
    lead: 'Sign in to pick up where you left off, climb global leaderboards, and keep your daily streaks alive.',
  }
}

export function AuthShowcase() {
  const pathname = usePathname() || '/login'
  const copy = showcaseCopy(pathname)

  return (
    <div className="au-stage" aria-hidden="true">
      <div className="au-stage-copy">
        <p className="au-stage-title">{copy.headline}</p>
        <p className="au-stage-lead">{copy.lead}</p>
      </div>

      <div className="au-mosaic">
        {SHOWCASE_TILES.map((tile) => (
          <div className="au-tile" key={tile.name}>
            <div className="au-tile-art">
              <GameArt kind={tile.art} />
            </div>
            <span>{tile.name}</span>
          </div>
        ))}
      </div>

      <ul className="au-points">
        <li>
          <span className="au-point-ic">
            <Icon name="reset" />
          </span>
          <div>
            <b>Cloud sync</b>
            <small>Finished rounds, streaks, and best times follow you between phone and desktop.</small>
          </div>
        </li>
        <li>
          <span className="au-point-ic">
            <Icon name="cup" />
          </span>
          <div>
            <b>Global leaderboards</b>
            <small>Rank across all 11 games with live competition places and percentiles.</small>
          </div>
        </li>
        <li>
          <span className="au-point-ic">
            <Icon name="flame" />
          </span>
          <div>
            <b>Guest progress welcome</b>
            <small>Stats already saved in this browser can be reviewed and linked after you sign in.</small>
          </div>
        </li>
      </ul>
    </div>
  )
}
