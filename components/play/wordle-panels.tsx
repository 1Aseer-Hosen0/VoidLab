'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { liveStreak, type GameMode, type LastResult, type Stats } from '@/games/engines/wordle-engine'

export function StatsView({
  stats,
  tab,
  today,
  last,
  onTab,
}: {
  stats: Stats
  tab: GameMode
  today: number
  last: LastResult | null
  onTab: (mode: GameMode) => void
}) {
  const max = Math.max(1, ...stats.dist)
  const current = liveStreak(stats, today, tab === 'daily')
  const nums: [string, string | number][] = [
    ['Played', stats.played],
    ['Won', stats.won],
    ['Win rate', `${stats.played ? Math.round((100 * stats.won) / stats.played) : 0}%`],
    ['Current streak', current],
    ['Best streak', stats.best],
    ['Avg guesses', stats.won ? (stats.total / stats.won).toFixed(1) : '–'],
  ]

  return (
    <>
      <div className="wl-tabs" role="group" aria-label="Statistics mode">
        {(['daily', 'practice'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={m === tab} onClick={() => onTab(m)}>
            {m === 'daily' ? 'Daily' : 'Practice'}
          </button>
        ))}
      </div>
      <div className="wl-nums">
        {nums.map(([label, value]) => (
          <div key={label}>
            <b>{value}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
      <h3 className="wl-h3">Guess distribution</h3>
      <div className="wl-dist">
        {stats.dist.map((n, i) => {
          const hl = last?.mode === tab && last.tries === i + 1
          return (
            <div className={`wl-dr${hl ? ' hl' : ''}`} key={i}>
              <span>{i + 1}</span>
              <div className="wl-bar2">
                <i style={{ width: `${n ? Math.max(6, (100 * n) / max) : 0}%` }} />
              </div>
              <b>{n}</b>
            </div>
          )
        })}
      </div>
    </>
  )
}

function Modal({
  open,
  onClose,
  titleId,
  blurOnClose = false,
  children,
}: {
  open: boolean
  onClose: () => void
  titleId: string
  blurOnClose?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const blurRef = useRef(false)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open) {
      blurRef.current = blurOnClose
      if (!d.open) d.showModal()
    } else if (d.open) {
      d.close()
    }
  }, [open, blurOnClose])

  // A dialog opened by pointer should not leave focus on its toolbar button:
  // otherwise the next physical Enter would reopen the dialog instead of submitting a guess.
  const handleClose = () => {
    if (blurRef.current) {
      blurRef.current = false
      const clear = () => {
        const a = document.activeElement
        if (a instanceof HTMLElement && !ref.current?.contains(a)) a.blur()
      }
      clear()
      setTimeout(clear, 0)
    }
    onClose()
  }

  return (
    <dialog
      ref={ref}
      className="wl-dlg"
      aria-labelledby={titleId}
      onClose={handleClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="cut wl-dlg-frame">
        <div className="in">{children}</div>
      </div>
    </dialog>
  )
}

export function HelpDialog({ open, onClose, blurOnClose }: { open: boolean; onClose: () => void; blurOnClose?: boolean }) {
  return (
    <Modal open={open} onClose={onClose} titleId="wl-help-title" blurOnClose={blurOnClose}>
      <h2 className="wl-h2" id="wl-help-title">
        How to play
      </h2>
      <p>
        Find the hidden five-letter word in <b>six tries</b>. Each guess must be a real word. Press Enter to submit.
      </p>
      <p>After every guess, the tiles show how close you were.</p>
      <div className="wl-ex" aria-hidden="true">
        <div className="wl-t c">s</div>
        <div className="wl-t">l</div>
        <div className="wl-t">a</div>
        <div className="wl-t">t</div>
        <div className="wl-t">e</div>
      </div>
      <p>
        <b>S</b> is in the word and in the right place.
      </p>
      <div className="wl-ex" aria-hidden="true">
        <div className="wl-t">p</div>
        <div className="wl-t">i</div>
        <div className="wl-t p">l</div>
        <div className="wl-t">o</div>
        <div className="wl-t">t</div>
      </div>
      <p>
        <b>L</b> is in the word, but in a different place.
      </p>
      <div className="wl-ex" aria-hidden="true">
        <div className="wl-t">v</div>
        <div className="wl-t">a</div>
        <div className="wl-t">g</div>
        <div className="wl-t a">u</div>
        <div className="wl-t">e</div>
      </div>
      <p>
        <b>U</b> is not in the word.
      </p>
      <p>
        <b>Hints.</b> You get two per game. The first names a letter in the word. The second gives one letter’s exact
        place.
      </p>
      <p>
        <b>Daily and Practice.</b> There is one daily puzzle for everyone. Your streak counts the days in a row you
        solve it. Practice gives you unlimited words.
      </p>
      <button type="button" className="btn pri wl-close" onClick={onClose}>
        Got it
      </button>
    </Modal>
  )
}

export function StatsDialog({
  open,
  onClose,
  blurOnClose,
  stats,
  tab,
  today,
  last,
  onTab,
}: {
  open: boolean
  onClose: () => void
  blurOnClose?: boolean
  stats: Stats
  tab: GameMode
  today: number
  last: LastResult | null
  onTab: (mode: GameMode) => void
}) {
  return (
    <Modal open={open} onClose={onClose} titleId="wl-stats-title" blurOnClose={blurOnClose}>
      <h2 className="wl-h2" id="wl-stats-title">
        Statistics
      </h2>
      <StatsView stats={stats} tab={tab} today={today} last={last} onTab={onTab} />
      <button type="button" className="btn wl-close" onClick={onClose}>
        Close
      </button>
    </Modal>
  )
}

export function SettingsDialog({
  open,
  onClose,
  blurOnClose,
  hard,
  onToggleHard,
  onReset,
}: {
  open: boolean
  onClose: () => void
  blurOnClose?: boolean
  hard: boolean
  onToggleHard: () => void
  onReset: () => void
}) {
  const [armed, setArmed] = useState(false)

  useEffect(() => {
    if (!armed) return
    const id = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(id)
  }, [armed])

  const close = () => {
    setArmed(false)
    onClose()
  }

  return (
    <Modal open={open} onClose={close} titleId="wl-set-title" blurOnClose={blurOnClose}>
      <h2 className="wl-h2" id="wl-set-title">
        Settings
      </h2>
      <div className="wl-srow">
        <div>
          <b>Hard mode</b>
          <p>Letters you have found must be used in your next guesses.</p>
        </div>
        <button
          type="button"
          className="wl-sw"
          role="switch"
          aria-checked={hard}
          aria-label="Hard mode"
          onClick={onToggleHard}
        >
          <i />
        </button>
      </div>
      <div className="wl-srow">
        <div>
          <b>Reset statistics</b>
          <p>Clears Daily and Practice stats. This can’t be undone.</p>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => {
            if (!armed) {
              setArmed(true)
              return
            }
            setArmed(false)
            onReset()
          }}
        >
          {armed ? 'Press again to confirm' : 'Reset'}
        </button>
      </div>
      <button type="button" className="btn pri wl-close" onClick={close}>
        Done
      </button>
    </Modal>
  )
}
