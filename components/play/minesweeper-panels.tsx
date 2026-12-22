'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from '@/components/shared/icons'
import {
  HINT_COST,
  LEVELS,
  LEVEL_KEYS,
  fmt,
  liveStreak,
  type GameMode,
  type GameState,
  type Prefs,
  type Stats,
} from '@/games/engines/minesweeper-engine'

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
      className="ms-dlg"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="cut ms-frame">
        <div className="in">{children}</div>
      </div>
    </dialog>
  )
}

export function StatsDialog({
  open,
  onClose,
  stats,
  tab,
  today,
  onTab,
}: {
  open: boolean
  onClose: () => void
  stats: Stats
  tab: GameMode
  today: number
  onTab: (mode: GameMode) => void
}) {
  const pct = stats.played ? Math.round((100 * stats.won) / stats.played) : 0
  const wonLevels = LEVEL_KEYS.filter((k) => stats.times[k] !== undefined).length
  const nums: [string, string | number][] = [
    ['Played', stats.played],
    ['Won', stats.won],
    ['Win rate', `${pct}%`],
    ['Streak', liveStreak(stats, today, tab === 'daily')],
    ['Best streak', stats.best],
    ['Levels won', `${wonLevels}/3`],
  ]

  return (
    <Modal open={open} onClose={onClose} titleId="ms-stats-title">
      <h2 className="h" id="ms-stats-title">
        Statistics
      </h2>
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
      <div className="bt">
        <div className="hd">
          <span>Personal bests</span>
          <span>Time</span>
          <span>3BV/s</span>
        </div>
        {LEVEL_KEYS.map((k) => (
          <div key={k}>
            <span>{LEVELS[k].name}</span>
            <b>{stats.times[k] !== undefined ? fmt(stats.times[k] as number) : '–'}</b>
            <b>{stats.rates[k] !== undefined ? stats.rates[k]?.toFixed(2) : '–'}</b>
          </div>
        ))}
      </div>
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
    <Modal open={open} onClose={onClose} titleId="ms-help-title">
      <h2 className="h" id="ms-help-title">
        How to play
      </h2>
      <p>
        Open every square that is not a mine. A number tells you how many of the <b>8 squares around it</b> are mines.
      </p>
      <div className="ms-legend" aria-hidden="true">
        <div>
          <span className="ms-lg hid" />
          <small>Unopened</small>
        </div>
        <div>
          <span className="ms-lg open" />
          <small>Empty</small>
        </div>
        <div>
          <span className="ms-lg open n2">2</span>
          <small>2 mines nearby</small>
        </div>
        <div>
          <span className="ms-lg hid fl">
            <Icon name="flag" />
          </span>
          <small>Flagged</small>
        </div>
        <div>
          <span className="ms-lg open mn">
            <Icon name="mine" />
          </span>
          <small>Mine</small>
        </div>
      </div>
      <ul>
        <li>
          <b>Open</b> a square with a click or tap. Your first click is always safe.
        </li>
        <li>
          <b>Flag</b> a square you think is a mine: right-click, press and hold on touch, or turn on <b>Flag mode</b>{' '}
          and tap.
        </li>
        <li>
          <b>Open around a number:</b> click a number whose flags add up and everything else around it opens at once. A
          wrong flag sets off a mine.
        </li>
        <li>
          <b>Hint</b> points at a move that is certain and explains why. Each hint adds {HINT_COST} seconds to your
          time.
        </li>
        <li>
          <b>Daily</b> is one board a day for everyone, already opened in the middle, with the size set by the weekday.{' '}
          <b>Practice</b> gives unlimited boards.
        </li>
        <li>
          <b>3BV</b> is the fewest clicks a board needs. Your 3BV per second is the pro measure of speed.
        </li>
      </ul>
      <p>
        <b>Keys.</b> Arrows move, Space or Enter opens, F flags, H hint, N new game.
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
    key: 'chord',
    label: 'Open around numbers',
    desc: 'Click or tap a number to open the squares around it when its flags add up.',
  },
  {
    key: 'ask',
    label: 'Confirm before a new game',
    desc: 'Asks first when a practice game is in progress.',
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
    <Modal open={open} onClose={onClose} titleId="ms-set-title">
      <h2 className="h" id="ms-set-title">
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
  dontAsk,
  onDontAsk,
  onConfirm,
}: {
  open: boolean
  onClose: () => void
  dontAsk: boolean
  onDontAsk: (value: boolean) => void
  onConfirm: () => void
}) {
  return (
    <Modal open={open} onClose={onClose} titleId="ms-new-title">
      <h2 className="h" id="ms-new-title">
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
  copied,
  onShare,
  onNext,
  onRetry,
}: {
  open: boolean
  onClose: () => void
  st: GameState
  today: number
  stats: Stats
  copied: boolean
  onShare: () => void
  onNext: () => void
  onRetry: () => void
}) {
  const won = st.status === 'won'
  const daily = st.mode === 'daily'
  const lv = LEVELS[st.level].name
  return (
    <Modal open={open} onClose={onClose} titleId="ms-end-title">
      <h2 className="h" id="ms-end-title">
        {won ? 'Board cleared' : 'Boom'}
      </h2>
      {won ? (
        <>
          <p>
            {daily ? `Daily #${(st.day ?? 0) + 1}, ` : ''}
            {lv}. {st.newBest && <span className="tag">New best time.</span>}
          </p>
          <div className="nums">
            <div>
              <b>{fmt(st.secs)}</b>
              <small>Time</small>
            </div>
            <div>
              <b>{st.bv ?? 0}</b>
              <small>3BV</small>
            </div>
            <div>
              <b>{(st.rate ?? 0).toFixed(2)}</b>
              <small>3BV per second</small>
            </div>
          </div>
          <p>
            Hints used: {st.hints}. Clicks: {st.moves}. Streak: {liveStreak(stats, today, daily)}.
          </p>
        </>
      ) : (
        <p>
          You opened a mine.{' '}
          {daily
            ? 'Today’s board is over, and your streak starts again.'
            : 'You can try this exact board again or start a new one.'}
        </p>
      )}
      <div className="btns">
        {won && (
          <button type="button" className="btn pri" onClick={onShare}>
            {copied ? 'Copied' : 'Share result'}
          </button>
        )}
        {!won && !daily && (
          <button type="button" className="btn pri" onClick={onRetry}>
            Try this board again
          </button>
        )}
        <button type="button" className={`btn${!won && daily ? ' pri' : ''}`} onClick={onNext}>
          {daily ? 'Play practice' : 'New game'}
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  )
}
