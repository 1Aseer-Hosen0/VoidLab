'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import {
  LEVELS,
  LEVEL_KEYS,
  MAX_MISTAKES,
  fmt,
  levelLabel,
  liveStreak,
  type GameMode,
  type Prefs,
  type Stats,
  type SudokuState,
} from '@/games/engines/sudoku-engine'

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
      className="sd-dlg"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="cut sd-frame">
        <div className="in">{children}</div>
      </div>
    </dialog>
  )
}

export function StatsView({
  stats,
  tab,
  today,
  allTime,
  onTab,
}: {
  stats: Stats
  tab: GameMode
  today: number
  allTime: number
  onTab: (mode: GameMode) => void
}) {
  const pct = stats.played ? Math.round((100 * stats.won) / stats.played) : 0
  const nums: [string, string | number][] = [
    ['Played', stats.played],
    ['Won', stats.won],
    ['Win rate', `${pct}%`],
    ['Streak', liveStreak(stats, today, tab === 'daily')],
    ['Best streak', stats.best],
    ['All-time score', allTime.toLocaleString('en-US')],
  ]

  return (
    <>
      <div className="tabs" role="group" aria-label="Statistics mode">
        {(['daily', 'practice'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={m === tab} onClick={() => onTab(m)}>
            {m === 'daily' ? 'Daily' : 'Practice'}
          </button>
        ))}
      </div>
      <div className="nums">
        {nums.map(([label, value]) => (
          <div key={label}>
            <b>{value}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
      <p>
        <b>Best times</b>
      </p>
      <div className="bt">
        {LEVEL_KEYS.map((k) => (
          <div key={k}>
            <span>{LEVELS[k].name}</span>
            <b>{stats.times[k] !== undefined ? fmt(stats.times[k] as number) : '–'}</b>
          </div>
        ))}
      </div>
    </>
  )
}

export function StatsDialog({
  open,
  onClose,
  stats,
  tab,
  today,
  allTime,
  onTab,
}: {
  open: boolean
  onClose: () => void
  stats: Stats
  tab: GameMode
  today: number
  allTime: number
  onTab: (mode: GameMode) => void
}) {
  return (
    <Modal open={open} onClose={onClose} titleId="sd-stats-title">
      <h2 className="h" id="sd-stats-title">
        Statistics
      </h2>
      <StatsView stats={stats} tab={tab} today={today} allTime={allTime} onTab={onTab} />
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
    <Modal open={open} onClose={onClose} titleId="sd-help-title">
      <h2 className="h" id="sd-help-title">
        How to play
      </h2>
      <p>
        Fill the 9×9 grid so every <b>row</b>, <b>column</b> and <b>3×3 box</b> holds each number from 1 to 9 once.
      </p>
      <ul>
        <li>Select a cell, then tap a number. A wrong number counts as a mistake. Three mistakes end the game.</li>
        <li>
          <b>Notes</b> let you pencil in possible numbers. Turn them on, then tap numbers.
        </li>
        <li>
          <b>Hint</b> fills one cell and explains the logic behind it. You get three per game.
        </li>
        <li>
          <b>Undo</b> takes back your last move. Mistakes stay counted.
        </li>
        <li>A number with a tick on the pad is fully placed.</li>
        <li>
          <b>Daily</b> is one puzzle a day for everyone, and its difficulty changes by weekday. <b>Practice</b> gives
          unlimited puzzles at any difficulty.
        </li>
      </ul>
      <p>
        <b>Keys.</b> 1 to 9 to enter, arrows to move, Backspace to erase, N notes, H hint, U undo, P pause.
      </p>
      <div className="btns">
        <button type="button" className="btn pri" onClick={onClose}>
          Got it
        </button>
      </div>
    </Modal>
  )
}

const PREF_ROWS: { key: keyof Prefs; label: string; desc: string }[] = [
  {
    key: 'auto',
    label: 'Remove notes automatically',
    desc: 'Clears a number from notes in the same row, column and box once you place it.',
  },
  {
    key: 'hl',
    label: 'Highlight matches',
    desc: 'Shades the row, column and box of the selected cell, and matching numbers.',
  },
  {
    key: 'ask',
    label: 'Confirm before a new game',
    desc: 'Asks first when a game is in progress.',
  },
]

export function SettingsDialog({
  open,
  onClose,
  prefs,
  onToggle,
}: {
  open: boolean
  onClose: () => void
  prefs: Prefs
  onToggle: (key: keyof Prefs) => void
}) {
  return (
    <Modal open={open} onClose={onClose} titleId="sd-set-title">
      <h2 className="h" id="sd-set-title">
        Settings
      </h2>
      {PREF_ROWS.map((row) => (
        <div className="srow" key={row.key}>
          <div>
            <b>{row.label}</b>
            <p>{row.desc}</p>
          </div>
          <button
            type="button"
            className="sw"
            role="switch"
            aria-checked={prefs[row.key]}
            aria-label={row.label}
            onClick={() => onToggle(row.key)}
          >
            <i />
          </button>
        </div>
      ))}
      <div className="btns">
        <button type="button" className="btn pri" onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  )
}

export function NewGameDialog({
  open,
  onClose,
  restartVisible,
  dontAsk,
  onDontAsk,
  onConfirm,
  onRestart,
}: {
  open: boolean
  onClose: () => void
  restartVisible: boolean
  dontAsk: boolean
  onDontAsk: (value: boolean) => void
  onConfirm: () => void
  onRestart: () => void
}) {
  return (
    <Modal open={open} onClose={onClose} titleId="sd-new-title">
      <h2 className="h" id="sd-new-title">
        Start a new game?
      </h2>
      <p>Your current game progress will be lost.</p>
      <label className="chk">
        <input type="checkbox" checked={dontAsk} onChange={(e) => onDontAsk(e.target.checked)} />
        Don’t ask me again
      </label>
      <div className="btns">
        <button type="button" className="btn pri" onClick={onConfirm}>
          New game
        </button>
        {restartVisible && (
          <button type="button" className="btn" onClick={onRestart}>
            Restart this puzzle
          </button>
        )}
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Modal>
  )
}

export function EndDialog({
  open,
  onClose,
  st,
  today,
  stats,
  onShare,
  onNext,
  onSecondChance,
}: {
  open: boolean
  onClose: () => void
  st: SudokuState
  today: number
  stats: Stats
  onShare: () => void
  onNext: () => void
  onSecondChance: () => void
}) {
  const won = st.status === 'won'
  const second = !won && !st.second
  return (
    <Modal open={open} onClose={onClose} titleId="sd-end-title">
      <h2 className="h" id="sd-end-title">
        {won ? 'Solved' : 'Game over'}
      </h2>
      {won ? (
        <>
          <p>
            {levelLabel(st)}. {st.newBest && <span className="tag">New best time.</span>}
          </p>
          <div className="nums">
            <div>
              <b>{fmt(st.secs)}</b>
              <small>Time</small>
            </div>
            <div>
              <b>{st.score}</b>
              <small>Score</small>
            </div>
            <div>
              <b>{st.mistakes}</b>
              <small>Mistakes</small>
            </div>
          </div>
          <p>
            Hints used: {st.hints}. Streak: {liveStreak(stats, today, st.mode === 'daily')}.
          </p>
        </>
      ) : (
        <p>
          You made {MAX_MISTAKES} mistakes and lost this game.{' '}
          {st.second ? '' : 'You have one free second chance.'}
        </p>
      )}
      <div className="btns">
        {won && (
          <button type="button" className="btn pri" onClick={onShare}>
            Share result
          </button>
        )}
        {second && (
          <button type="button" className="btn pri" onClick={onSecondChance}>
            Second chance
          </button>
        )}
        <button type="button" className={`btn${second ? '' : ' pri'}`} onClick={onNext}>
          {st.mode === 'daily' ? 'Play practice' : 'New game'}
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  )
}
