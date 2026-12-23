'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import {
  LEVELS,
  LEVEL_KEYS,
  fmt,
  liveStreak,
  stars,
  type GameMode,
  type GameState,
  type Puzzle,
  type Stats,
} from '@/games/engines/signal-engine'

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
      className="sg-dlg"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="cut sg-frame">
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
  const daily = tab === 'daily'
  const nums: [string, string | number][] = [
    ['Solved', stats.solved],
    ['Three stars', stats.perfect],
    ['Streak', liveStreak(stats, today, daily)],
    ['Best streak', stats.best],
  ]

  return (
    <Modal open={open} onClose={onClose} titleId="sg-stats-title">
      <h2 className="h" id="sg-stats-title">
        Statistics
      </h2>
      <div className="tabs" role="group" aria-label="Statistics mode">
        {(['daily', 'practice'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={m === tab} onClick={() => onTab(m)}>
            {m === 'daily' ? 'Daily' : 'Practice'}
          </button>
        ))}
      </div>
      <div className="nums sg-nums2">
        {nums.map(([label, value]) => (
          <div key={label}>
            <b>{value}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
      <p>
        {daily
          ? 'The daily streak counts days in a row.'
          : 'The practice streak counts three-star solves in a row.'}
      </p>
      <p>
        <b>Best times</b>
      </p>
      <div className="sg-bt">
        {LEVEL_KEYS.map((k) => (
          <div key={k}>
            <span>{LEVELS[k].name}</span>
            <b>{stats.times[k] !== undefined ? fmt(stats.times[k] as number) : '–'}</b>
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
    <Modal open={open} onClose={onClose} titleId="sg-help-title">
      <h2 className="h" id="sg-help-title">
        How to play
      </h2>
      <p>
        A laser enters from the edge. <b>Turn the mirrors</b> until the beam lights <b>every node at the same time</b>.
      </p>
      <ul>
        <li>
          <b>Mirrors</b> (solid line) bounce the beam. Click or tap one to turn it.
        </li>
        <li>
          <b>Splitters</b> (dashed line with a ring) send it straight on and sideways at once.
        </li>
        <li>
          <b>Nodes</b> (diamonds) light up as the beam passes through. <b>Blocks</b> stop it.
        </li>
        <li>Some mirrors are decoys that the answer never touches.</li>
        <li>
          <b>Par</b> is the fewest turns possible. Every turn counts, even ones you undo. Solve at par for three stars.
        </li>
        <li>
          <b>Hint</b> turns one mirror or splitter the right way and locks it. A hinted solve earns two stars at most.
        </li>
        <li>
          <b>Daily</b> is one puzzle a day for everyone. <b>Practice</b> gives unlimited puzzles.
        </li>
      </ul>
      <p>
        <b>Keys.</b> Arrows move, Space or Enter turns, U undo, H hint, R reset, N new.
      </p>
      <div className="btns">
        <button type="button" className="btn pri" onClick={onClose}>
          Got it
        </button>
      </div>
    </Modal>
  )
}

export function NewPuzzleDialog({
  open,
  onClose,
  onConfirm,
}: {
  open: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <Modal open={open} onClose={onClose} titleId="sg-new-title">
      <h2 className="h" id="sg-new-title">
        Start a new puzzle?
      </h2>
      <p>Your current puzzle progress will be lost.</p>
      <div className="btns">
        <button type="button" className="btn pri" onClick={onConfirm}>
          New puzzle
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
  p,
  share,
  onShare,
  onNext,
}: {
  open: boolean
  onClose: () => void
  st: GameState
  p: Puzzle
  share: 'idle' | 'copied' | 'failed'
  onShare: () => void
  onNext: () => void
}) {
  const rating = stars(st, p.par)
  const daily = st.mode === 'daily'
  return (
    <Modal open={open} onClose={onClose} titleId="sg-end-title">
      <h2 className="h" id="sg-end-title">
        All nodes lit
      </h2>
      <div className="sg-stars" role="img" aria-label={`${rating} of 3 stars`}>
        {[1, 2, 3].map((k) => (
          <i key={k} className={k <= rating ? 'on' : ''} />
        ))}
      </div>
      <p>
        {rating === 3
          ? 'Solved at par.'
          : st.hints
            ? `Solved with ${st.hints} ${st.hints === 1 ? 'hint' : 'hints'}.`
            : `Solved. Par was ${p.par}.`}
        {st.newBest && (
          <>
            {' '}
            <span className="tag">New best time.</span>
          </>
        )}
      </p>
      <div className="nums">
        <div>
          <b>{st.moves}</b>
          <small>Turns</small>
        </div>
        <div>
          <b>{p.par}</b>
          <small>Par</small>
        </div>
        <div>
          <b>{fmt(st.secs)}</b>
          <small>Time</small>
        </div>
      </div>
      <div className="btns">
        <button type="button" className="btn pri" onClick={onShare}>
          {share === 'copied' ? 'Copied' : share === 'failed' ? 'Copy failed' : 'Share result'}
        </button>
        <button type="button" className="btn" onClick={onNext}>
          {daily ? 'Play practice' : 'Next puzzle'}
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </div>
      <span className="sg-sr" role="status" aria-live="polite">
        {share === 'copied' ? 'Result copied' : share === 'failed' ? 'Could not copy the result' : ''}
      </span>
    </Modal>
  )
}
