'use client'

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  LEVEL_PAGE_COUNT,
  MAX_LEVEL_INDEX,
  MAX_LEVEL_NUMBER,
  formatNumber,
  levelPage,
  levelRange,
  levelStats,
  liveStreak,
  type DailyRun,
  type Run,
  type Stats,
} from '@/games/engines/echo-engine'

export type ShareState = 'idle' | 'copied' | 'failed'

export type EndResult =
  | { kind: 'daily'; daily: DailyRun; par: number; earned: number }
  | { kind: 'levels'; level: number; run: Run; par: number; earned: number }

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
      className="ec-dlg"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="cut ec-frame">
        <div className="in">{children}</div>
      </div>
    </dialog>
  )
}

export function StatsDialog({
  open,
  onClose,
  stats,
  stars,
  today,
}: {
  open: boolean
  onClose: () => void
  stats: Stats
  stars: Record<string, number>
  today: number
}) {
  const levels = levelStats(stars)
  const nums: [string, string | number][] = [
    ['Dailies solved', stats.solved],
    ['Streak', liveStreak(stats, today)],
    ['Best streak', stats.best],
    ['Levels cleared', levels.cleared],
    ['Stars', levels.stars],
    ['Three-star levels', levels.perfect],
  ]

  return (
    <Modal open={open} onClose={onClose} titleId="ec-stats-title">
      <h2 id="ec-stats-title">Statistics</h2>
      <div className="ec-nums">
        {nums.map(([label, value]) => (
          <div key={label}>
            <b>{value}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
      <div className="ec-btns">
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  )
}

export function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} titleId="ec-help-title">
      <h2 id="ec-help-title">How to play</h2>
      <p>
        Get the <b>lime square</b> to the exit. Doors are in the way, and a door only stays open while its plates are stood
        on. You can’t be in two places, but your echo can.
      </p>
      <ul>
        <li>
          <b>Walk</b> where you want your helper to go, then press <b>Record echo</b>. Time rewinds.
        </li>
        <li>
          Now walk again. Your <b>echo replays your button presses</b> one for one, at the same time as you. It then stays
          where it ends up.
        </li>
        <li>
          It repeats presses, not places. A press into a closed door does nothing, unless someone has opened that door this
          time.
        </li>
        <li>
          Doors are marked A to D. A door needs <b>every</b> plate with the same letter held at once. <b>Wait</b> (the dot)
          lets time pass.
        </li>
        <li>
          Reach the exit in <b>par</b> steps for three stars. A <b>hint</b> shows one recording and caps you at two.
        </li>
        <li>
          <b>Levels</b> never run out, and each one brings more echoes and more doors. <b>Daily</b> is one puzzle a day for
          everyone.
        </li>
      </ul>
      <p>
        <b>Keys.</b> Arrows or WASD move, Space waits, E records, Z undoes, R restarts, C clears echoes, H hint. On a phone,
        swipe the board or tap a neighboring tile.
      </p>
      <div className="ec-btns">
        <button type="button" className="btn pri" onClick={onClose}>
          Got it
        </button>
      </div>
    </Modal>
  )
}

export function LevelsDialog({
  open,
  level,
  stars,
  onClose,
  onPick,
}: {
  open: boolean
  level: number
  stars: Record<string, number>
  onClose: () => void
  onPick: (index: number) => void
}) {
  const [page, setPage] = useState(() => levelPage(level))
  const [jump, setJump] = useState('')
  const [error, setError] = useState('')
  const last = LEVEL_PAGE_COUNT - 1

  // Reopening the picker starts on the page that holds the level being played.
  useEffect(() => {
    if (!open) return
    setPage(levelPage(level))
    setJump('')
    setError('')
  }, [open, level])

  const { from, to } = levelRange(page)

  const turnPage = (delta: number) => {
    setPage((p) => Math.max(0, Math.min(last, p + delta)))
    setError('')
  }

  const submitJump = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const digits = jump.replace(/[,\s]/g, '')
    const n = /^\d{1,9}$/.test(digits) ? Number(digits) : NaN
    if (!Number.isSafeInteger(n) || n < 1 || n > MAX_LEVEL_NUMBER) {
      setError(`Enter a level from 1 to ${formatNumber(MAX_LEVEL_NUMBER)}.`)
      return
    }
    onPick(n - 1)
  }

  return (
    <Modal open={open} onClose={onClose} titleId="ec-levels-title">
      <h2 id="ec-levels-title">Levels</h2>
      <div className="ec-pager">
        <button
          type="button"
          className="btn"
          aria-label="Previous levels"
          disabled={page === 0}
          onClick={() => turnPage(-1)}
        >
          ‹
        </button>
        <span className="ec-range" aria-live="polite">
          Levels {formatNumber(from + 1)}–{formatNumber(to + 1)} of {formatNumber(MAX_LEVEL_NUMBER)}
        </span>
        <button
          type="button"
          className="btn"
          aria-label="Next levels"
          disabled={page === last}
          onClick={() => turnPage(1)}
        >
          ›
        </button>
      </div>
      <div className="ec-lgrid">
        {Array.from({ length: to - from + 1 }, (_, n) => {
          const i = from + n
          const got = stars[String(i)] ?? 0
          const label = formatNumber(i + 1)
          const size = label.length > 6 ? ' xlong' : label.length > 5 ? ' long' : ''
          return (
            <button
              key={i}
              type="button"
              className={`ec-lvbtn${size}`}
              data-lv={i}
              aria-current={i === level ? 'true' : undefined}
              aria-label={`Level ${label}, ${got} of 3 stars`}
              onClick={() => onPick(i)}
            >
              {label}
              <span className="ec-pips" aria-hidden="true">
                {[1, 2, 3].map((k) => (
                  <i key={k} className={k <= got ? 'on' : ''} />
                ))}
              </span>
            </button>
          )
        })}
      </div>
      <form className="ec-jump" onSubmit={submitJump}>
        <label htmlFor="ec-jump-input">Go to level</label>
        <div className="ec-jumprow">
          <input
            id="ec-jump-input"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            maxLength={12}
            placeholder={`1 to ${formatNumber(MAX_LEVEL_NUMBER)}`}
            value={jump}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? 'ec-jump-err' : undefined}
            onChange={(e) => {
              setJump(e.target.value)
              if (error) setError('')
            }}
          />
          <button type="submit" className="btn">
            Go
          </button>
        </div>
        {error && (
          <p id="ec-jump-err" className="ec-err" role="alert">
            {error}
          </p>
        )}
      </form>
      <div className="ec-btns">
        <button type="button" className="btn" onClick={onClose}>
          Close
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
  onNextLevel,
  onPlayLevels,
}: {
  open: boolean
  onClose: () => void
  result: EndResult | null
  share: ShareState
  onShare: () => void
  onNextLevel: () => void
  onPlayLevels: () => void
}) {
  const run = result ? (result.kind === 'daily' ? result.daily : result.run) : null
  return (
    <Modal open={open && result !== null} onClose={onClose} titleId="ec-end-title">
      {result && run && (
        <>
          <h2 id="ec-end-title">{result.kind === 'daily' ? 'Daily solved' : 'Level cleared'}</h2>
          <div className="ec-pips big" role="img" aria-label={`${result.earned} of 3 stars`}>
            {[1, 2, 3].map((k) => (
              <i key={k} className={k <= result.earned ? 'on' : ''} />
            ))}
          </div>
          <div className="ec-nums">
            <div>
              <b>{run.live.length}</b>
              <small>Steps</small>
            </div>
            <div>
              <b>{result.par}</b>
              <small>Par</small>
            </div>
            <div>
              <b>{run.echoes.length}</b>
              <small>Echoes</small>
            </div>
          </div>
          <div className="ec-btns">
            {result.kind === 'daily' ? (
              <>
                <button type="button" className="btn pri" onClick={onShare}>
                  {share === 'copied' ? 'Copied' : share === 'failed' ? 'Copy failed' : 'Share result'}
                </button>
                <button type="button" className="btn" onClick={onPlayLevels}>
                  Play levels
                </button>
                <button type="button" className="btn" onClick={onClose}>
                  Close
                </button>
              </>
            ) : result.level < MAX_LEVEL_INDEX ? (
              <>
                <button type="button" className="btn pri" onClick={onNextLevel}>
                  Next level
                </button>
                <button type="button" className="btn" onClick={onShare}>
                  Share result
                </button>
                <button type="button" className="btn" onClick={onClose}>
                  Close
                </button>
              </>
            ) : (
              <>
                <p>That was the last level.</p>
                <button type="button" className="btn pri" onClick={onShare}>
                  Share result
                </button>
                <button type="button" className="btn" onClick={onClose}>
                  Close
                </button>
              </>
            )}
          </div>
          {result.kind === 'daily' && (
            <span className="ec-sr" role="status" aria-live="polite">
              {share === 'copied' ? 'Result copied' : share === 'failed' ? 'Could not copy the result' : ''}
            </span>
          )}
        </>
      )}
    </Modal>
  )
}
