'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import {
  OPPONENTS,
  OPPONENT_KEYS,
  attemptsUsed,
  liveDailyStreak,
  type DailyState,
  type DropFourStats,
  type PracticeState,
} from '@/games/engines/dropfour-engine'

export type ShareState = 'idle' | 'copied' | 'failed'

export type EndResult =
  | { kind: 'daily'; daily: DailyState; stats: DropFourStats }
  | { kind: 'practice'; practice: PracticeState; stats: DropFourStats }

function Modal({
  open,
  onClose,
  titleId,
  children,
}: {
  open: boolean
  onClose: () => void
  titleId: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open) {
      if (!d.open) d.showModal()
    } else if (d.open) {
      d.close()
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      className="df-dlg"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="cut df-frame">
        <div className="in">{children}</div>
      </div>
    </dialog>
  )
}

export function StatsDialog({
  open,
  onClose,
  stats,
  today,
}: {
  open: boolean
  onClose: () => void
  stats: DropFourStats
  today: number
}) {
  return (
    <Modal open={open} onClose={onClose} titleId="df-stats-title">
      <h2 id="df-stats-title">Statistics</h2>
      <p>
        <b>Daily</b>
      </p>
      <div className="nums df-nums4">
        <div>
          <b>{stats.daily.solved}</b>
          <small>Solved</small>
        </div>
        <div>
          <b>{stats.daily.first}</b>
          <small>First try</small>
        </div>
        <div>
          <b>{liveDailyStreak(stats, today)}</b>
          <small>Streak</small>
        </div>
        <div>
          <b>{stats.daily.best}</b>
          <small>Best</small>
        </div>
      </div>
      <p>
        <b>Practice</b>
      </p>
      <table className="df-bt">
        <thead>
          <tr>
            <th scope="col">Opponent</th>
            <th scope="col">Won</th>
            <th scope="col">Lost</th>
            <th scope="col">Drawn</th>
          </tr>
        </thead>
        <tbody>
          {OPPONENT_KEYS.map((k) => (
            <tr key={k}>
              <th scope="row">{OPPONENTS[k].name}</th>
              <td>
                <b>{stats.games[k][0]}</b>
              </td>
              <td>
                <b>{stats.games[k][1]}</b>
              </td>
              <td>
                <b>{stats.games[k][2]}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="df-bt-note">
        Win streak <b>{stats.streak}</b>, best <b>{stats.best}</b>.
      </p>
      <div className="btns">
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  )
}

export function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} titleId="df-help-title">
      <h2 id="df-help-title">How to play</h2>
      <p>
        Take turns dropping discs. The first to line up <b>four in a row</b>, across, down or diagonally, wins.
      </p>
      <ul>
        <li>
          <b>Pip</b> plays fast and slips up. <b>Warden</b> blocks everything it can see. <b>Oracle</b> plans far ahead.
        </li>
        <li>
          <b>Gravity Shift:</b> once per game, each side may turn the board a quarter turn instead of dropping. Every
          disc falls again. It can win the game, or hand it to your opponent. If both get four at once, it is a draw.
        </li>
        <li>
          <b>Daily:</b> a set position. Find the way to <b>win in three moves</b>. There is only one right first move.
        </li>
        <li>
          <b>Hint</b> and <b>Undo</b> are allowed, but a game that used them does not add to your streak.
        </li>
      </ul>
      <p>
        <b>Keys.</b> 1 to 7 drop, arrows move between columns, Q and E turn the board, H hint, U undo, N new.
      </p>
      <div className="btns">
        <button type="button" className="btn pri" onClick={onClose}>
          Got it
        </button>
      </div>
    </Modal>
  )
}

export function EndDialog({
  open,
  onClose,
  result,
  share,
  onShare,
  onPlayPractice,
  onPlayAgain,
}: {
  open: boolean
  onClose: () => void
  result: EndResult | null
  share: ShareState
  onShare: () => void
  onPlayPractice: () => void
  onPlayAgain: () => void
}) {
  return (
    <Modal open={open} onClose={onClose} titleId="df-end-title">
      {result?.kind === 'daily' && (
        <>
          <h2 id="df-end-title">Solved</h2>
          <p>You forced the win in three moves.</p>
          <div className="nums">
            <div>
              <b>{attemptsUsed(result.daily)}</b>
              <small>Attempts</small>
            </div>
            <div>
              <b>{result.daily.hints}</b>
              <small>Hints</small>
            </div>
            <div>
              <b>{result.stats.daily.streak}</b>
              <small>Day streak</small>
            </div>
          </div>
          <div className="btns">
            <button type="button" className="btn pri" onClick={onShare}>
              {share === 'copied' ? 'Copied' : share === 'failed' ? 'Copy failed' : 'Share result'}
            </button>
            <button type="button" className="btn" onClick={onPlayPractice}>
              Play practice
            </button>
            <button type="button" className="btn" onClick={onClose}>
              Close
            </button>
          </div>
          <span className="df-sr" role="status" aria-live="polite">
            {share === 'copied' ? 'Result copied' : share === 'failed' ? 'Could not copy the result' : ''}
          </span>
        </>
      )}
      {result?.kind === 'practice' && <PracticeResult result={result} onShare={onShare} onClose={onClose} onPlayAgain={onPlayAgain} />}
    </Modal>
  )
}

function PracticeResult({
  result,
  onShare,
  onClose,
  onPlayAgain,
}: {
  result: Extract<EndResult, { kind: 'practice' }>
  onShare: () => void
  onClose: () => void
  onPlayAgain: () => void
}) {
  const { practice, stats } = result
  const name = OPPONENTS[practice.opp].name
  const title = practice.status === 'won' ? 'You win' : practice.status === 'lost' ? `${name} wins` : 'Draw'
  const line =
    practice.status === 'won'
      ? `You beat ${name}.`
      : practice.status === 'lost'
        ? 'Four in a row for the other side.'
        : 'Nobody gets the point.'
  return (
    <>
      <h2 id="df-end-title">{title}</h2>
      <p>
        {line}
        {practice.assisted ? ' This was an assisted game.' : ''}
      </p>
      <div className="nums">
        <div>
          <b>{stats.games[practice.opp][0]}</b>
          <small>Wins</small>
        </div>
        <div>
          <b>{stats.games[practice.opp][1]}</b>
          <small>Losses</small>
        </div>
        <div>
          <b>{stats.streak}</b>
          <small>Win streak</small>
        </div>
      </div>
      <div className="btns">
        <button type="button" className="btn pri" onClick={onPlayAgain}>
          Play again
        </button>
        <button type="button" className="btn" onClick={onShare}>
          Share result
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </div>
    </>
  )
}
