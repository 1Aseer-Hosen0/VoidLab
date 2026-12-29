'use client'

import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { GameHeader } from './game-header'
import { Icon, IconSprite } from '@/components/shared/icons'
import { EndDialog, HelpDialog, NewGameDialog, SettingsDialog, StatsDialog } from './minesweeper-panels'
import { ShareModal } from '@/components/share/share-modal'
import type { SharePayload } from '@/components/share/share-card'
import { recordResult } from '@/lib/stats/service'
import {
  HINT_COST,
  LEVELS,
  LEVEL_KEYS,
  chord,
  counts,
  dailyLevelFor,
  dailySeed,
  dayNum,
  finish as finishGame,
  flag,
  flagsLeft,
  fmt,
  hint,
  loadSave,
  newGame,
  pos,
  randomSeed,
  restart,
  reveal,
  shareText,
  type GameMode,
  type GameState,
  type GameStatus,
  type Level,
  type MinesweeperSave,
  type Prefs,
} from '@/games/engines/minesweeper-engine'
import './game.css'
import './minesweeper.css'

const KEY = 'voidlab:minesweeper'
const DEFAULT_TIP = 'Open every safe square. Right-click, press and hold, or use Flag mode to mark mines.'
type Panel = 'stats' | 'help' | 'set' | null

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
const inProgress = (g: GameState | null | undefined): boolean => !!g && g.status === 'play' && g.started
const withGame = (save: MinesweeperSave, mode: GameMode, state: GameState): MinesweeperSave =>
  mode === 'daily' ? { ...save, daily: state } : { ...save, practice: state }
const initialMsg = (m: GameMode, st: GameState): string =>
  st.status === 'play'
    ? m === 'daily'
      ? 'Today’s board is open in the middle. Pick a square.'
      : 'Click any square to start. Your first click is always safe.'
    : m === 'daily'
      ? 'Today’s board is done. Come back tomorrow, or try Practice.'
      : 'This game is over. Start a new one.'

interface BoardApi {
  click: (i: number) => void
  flag: (i: number) => void
  chord: (i: number) => void
}

interface BoardProps {
  cols: number
  rows: number
  mine: number[] | null
  cells: number[]
  status: GameStatus
  boom: number
  hintCell: number
  winWave: boolean
  fi: number
  api: { current: BoardApi }
  boardRef: { current: HTMLDivElement | null }
  onFi: (i: number) => void
}

/**
 * The grid is memoised and only receives the board arrays and view flags, so the one-second clock tick
 * does not re-render up to 480 cells.
 */
const Board = memo(function Board({
  cols,
  rows,
  mine,
  cells,
  status,
  boom,
  hintCell,
  winWave,
  fi,
  api,
  boardRef,
  onFi,
}: BoardProps) {
  const lp = useRef(false)
  const lpTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lpStart = useRef<[number, number] | null>(null)

  const clearLp = () => {
    if (lpTimer.current) {
      clearTimeout(lpTimer.current)
      lpTimer.current = null
    }
  }

  useEffect(() => clearLp, [])

  const cellOf = (e: { target: EventTarget | null }): HTMLButtonElement | null => {
    const t = e.target as Element | null
    return t && typeof t.closest === 'function' ? t.closest<HTMLButtonElement>('.c') : null
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    lp.current = false
    clearLp()
    const el = cellOf(e)
    if (!el) return
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      const i = Number(el.dataset.i)
      lpStart.current = [e.clientX, e.clientY]
      lpTimer.current = setTimeout(() => {
        lpTimer.current = null
        lp.current = true
        try {
          navigator.vibrate?.(15)
        } catch {}
        api.current.flag(i)
      }, 420)
    }
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = lpStart.current
    if (!start) return
    if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 10) clearLp()
  }

  const onPointerEnd = () => {
    clearLp()
    lpStart.current = null
  }

  const onClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    const el = cellOf(e)
    if (!el) return
    if (lp.current) {
      lp.current = false
      return
    }
    const i = Number(el.dataset.i)
    onFi(i)
    api.current.click(i)
  }

  const onContextMenu = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.preventDefault()
    if (lp.current) return
    const el = cellOf(e)
    if (!el) return
    const i = Number(el.dataset.i)
    onFi(i)
    api.current.flag(i)
  }

  const onAuxClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button !== 1) return
    e.preventDefault()
    const el = cellOf(e)
    if (el) api.current.chord(Number(el.dataset.i))
  }

  const num = mine ? counts(mine, cols, rows) : null
  const lost = status === 'lost'

  return (
    <div className="ms-boardwrap">
      <div
        className="ms-board"
        ref={boardRef}
        role="grid"
        aria-label="Minesweeper board"
        aria-rowcount={rows}
        aria-colcount={cols}
        style={{ '--cols': cols, '--rows': rows } as CSSProperties}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onPointerLeave={onPointerEnd}
        onClick={onClick}
        onMouseDown={(e) => {
          if (e.button === 1) e.preventDefault()
        }}
        onContextMenu={onContextMenu}
        onAuxClick={onAuxClick}
      >
        {cells.map((v, i) => {
          const isMine = mine ? mine[i] === 1 : false
          let k = 'c'
          let content: ReactNode = null
          let label: string
          if (v === 1) {
            if (isMine) {
              k += ' r mine' + (i === boom ? ' boom' : '')
              content = <Icon name="mine" />
              label = i === boom ? 'mine, exploded' : 'mine'
            } else {
              const n = num ? num[i] : 0
              k += ' r' + (n > 0 ? ` n${n}` : '')
              content = n > 0 ? n : null
              label = n > 0 ? `${n} mines nearby` : 'empty'
            }
          } else if (v === 2) {
            if (lost && !isMine) {
              k += ' h f wrong'
              content = <Icon name="flag" />
              label = 'flag, wrong'
            } else {
              k += ' h f'
              content = <Icon name="flag" />
              label = 'flagged'
            }
          } else if (lost && isMine) {
            k += ' r mine'
            content = <Icon name="mine" />
            label = 'mine'
          } else {
            k += ' h'
            label = 'unopened'
          }
          if (i === hintCell) k += ' hint'
          if (winWave) k += ' w'
          const row = (i / cols) | 0
          const col = i % cols
          return (
            <button
              key={i}
              type="button"
              className={k}
              data-i={i}
              role="gridcell"
              tabIndex={i === fi ? 0 : -1}
              aria-label={`Row ${row + 1}, column ${col + 1}, ${label}`}
              style={winWave ? ({ '--d': `${(row + col) * 25}ms` } as CSSProperties) : undefined}
            >
              {content}
            </button>
          )
        })}
      </div>
    </div>
  )
})

export function MinesweeperGame() {
  const [save, setSave] = useState<MinesweeperSave | null>(null)
  const [mode, setMode] = useState<GameMode>('daily')
  const [flagMode, setFlagModeState] = useState(false)
  const [fi, setFiState] = useState(0)
  const [today, setToday] = useState(0)
  const [msg, setMsg] = useState('')
  const [hintCell, setHintCell] = useState(-1)
  const [hintNote, setHintNote] = useState('')
  const [toast, setToast] = useState('')
  const [panel, setPanel] = useState<Panel>(null)
  const [statTab, setStatTab] = useState<GameMode>('daily')
  const [endOpen, setEndOpen] = useState(false)
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null)
  const [newOpen, setNewOpen] = useState(false)
  const [pendingLevel, setPendingLevel] = useState<Level | null>(null)
  const [dontAsk, setDontAsk] = useState(false)
  const [winWave, setWinWave] = useState(false)
  const [copied, setCopied] = useState(false)

  const saveRef = useRef<MinesweeperSave | null>(null)
  const modeRef = useRef<GameMode>('daily')
  const flagModeRef = useRef(false)
  const fiRef = useRef(0)
  const todayRef = useRef(0)
  const dailyLevelRef = useRef<Level>('easy')
  const mounted = useRef(true)
  const boardRef = useRef<HTMLDivElement | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const api = useRef<BoardApi>({ click: () => {}, flag: () => {}, chord: () => {} })
  const handlers = useRef({ tick: () => {}, hint: () => {}, flag: () => {}, newGame: () => {} })

  const commit = (next: MinesweeperSave) => {
    saveRef.current = next
    setSave(next)
  }

  const persist = (next: MinesweeperSave) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {}
  }

  const setFlagMode = (v: boolean) => {
    flagModeRef.current = v
    setFlagModeState(v)
  }

  const onFi = useCallback((i: number) => {
    fiRef.current = i
    setFiState(i)
  }, [])

  const focusFi = (v: number) => {
    fiRef.current = v
    setFiState(v)
    window.requestAnimationFrame(() => {
      boardRef.current?.querySelector<HTMLButtonElement>(`.c[data-i="${v}"]`)?.focus()
    })
  }

  const showToast = (m: string, ms = 3200) => {
    setToast(m)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => {
      if (mounted.current) setToast('')
    }, ms)
  }

  const say = (m: string, show = false, ms?: number) => {
    setMsg(m)
    if (show) showToast(m, ms)
  }

  const clearHint = () => {
    setHintCell(-1)
    setHintNote('')
  }

  const current = (): { s: MinesweeperSave; m: GameMode; st: GameState } | null => {
    const s = saveRef.current
    if (!s) return null
    const m = modeRef.current
    const st = s[m]
    return st ? { s, m, st } : null
  }

  const createGame = (m: GameMode, level: Level): MinesweeperSave => {
    const s0 = saveRef.current as MinesweeperSave
    const day = todayRef.current
    const seed = m === 'daily' ? dailySeed(day, level) : randomSeed()
    const game = newGame({ seed, level, mode: m, day: m === 'daily' ? day : null })
    const next: MinesweeperSave = { ...s0, [m]: game, ...(m === 'practice' ? { level } : {}) }
    commit(next)
    persist(next)
    return next
  }

  const open = (m: GameMode) => {
    const s0 = saveRef.current
    if (!s0) return
    let s = s0
    if (!s[m] || (m === 'daily' && s.daily && s.daily.day !== todayRef.current)) {
      s = createGame(m, m === 'daily' ? dailyLevelRef.current : s.level)
    }
    const game = s[m] as GameState
    modeRef.current = m
    setMode(m)
    setStatTab(m)
    setFlagMode(false)
    clearHint()
    setWinWave(false)
    setCopied(false)
    if (endTimer.current) clearTimeout(endTimer.current)
    setEndOpen(false)
    setFiState(0)
    fiRef.current = 0
    setMsg(initialMsg(m, game))
  }

  const startNew = (level: Level) => {
    if (endTimer.current) clearTimeout(endTimer.current)
    createGame('practice', level)
    modeRef.current = 'practice'
    setMode('practice')
    setFlagMode(false)
    clearHint()
    setWinWave(false)
    setCopied(false)
    setEndOpen(false)
    setFiState(0)
    fiRef.current = 0
    say('New game. Click any square to start.')
  }

  const requestNew = (level: Level) => {
    const c = current()
    if (!c) return
    if (c.m === 'practice' && inProgress(c.st) && c.s.prefs.ask) {
      setPendingLevel(level)
      setDontAsk(false)
      setNewOpen(true)
    } else {
      startNew(level)
    }
  }

  const confirmNew = () => {
    const s = saveRef.current
    const c = current()
    const lvl = pendingLevel ?? c?.st.level ?? 'easy'
    setNewOpen(false)
    if (!s) return
    if (dontAsk) {
      const next: MinesweeperSave = { ...s, prefs: { ...s.prefs, ask: false } }
      commit(next)
      persist(next)
    }
    startNew(lvl)
  }

  // Records a finished game once, stamps its result, and opens the end dialog after a short beat.
  const after = (n: GameState) => {
    const s = saveRef.current
    if (!s) return
    const m = modeRef.current
    if (n.status !== 'play' && !n.ended) {
      const res = finishGame(n, m, s.stats[m])
      const next = withGame({ ...s, stats: { ...s.stats, [m]: res.stats } }, m, res.state)
      commit(next)
      persist(next)
      recordResult({
        gameId: 'minesweeper',
        mode: m,
        outcome: res.won ? 'win' : 'loss',
        durationMs: Math.round(n.secs * 1000),
        details: {
          level: res.state.level,
          secs: n.secs,
          ...(res.won ? { bv: res.state.bv, rate: res.state.rate } : {}),
          ...(m === 'daily' && res.state.day != null ? { day: res.state.day } : {}),
        },
      })
      clearHint()
      setMsg(res.won ? 'Board cleared.' : 'Boom. You opened a mine.')
      if (res.won) setWinWave(true)
      setCopied(false)
      if (endTimer.current) clearTimeout(endTimer.current)
      endTimer.current = setTimeout(
        () => {
          if (mounted.current) setEndOpen(true)
        },
        res.won ? (reduced() ? 0 : 1000) : reduced() ? 0 : 700,
      )
      return
    }
    const next = withGame(s, m, n)
    commit(next)
    persist(next)
  }

  const apply = (fn: (s: GameState) => GameState): boolean => {
    const c = current()
    if (!c) return false
    const n = fn(c.st)
    if (n === c.st) return false
    clearHint()
    after(n)
    return true
  }

  const doOpen = (i: number) => {
    const c = current()
    if (!c || c.st.status !== 'play') return
    if (c.st.st[i] === 1) {
      if (c.s.prefs.chord && !apply((s) => chord(s, i))) {
        say('Flag the mines around this number first, then it opens the rest.', true, 2200)
      }
      return
    }
    apply((s) => reveal(s, i))
  }

  const doFlag = (i: number) => {
    apply((s) => flag(s, i))
  }

  const doChord = (i: number) => {
    apply((s) => chord(s, i))
  }

  const doHint = () => {
    const c = current()
    if (!c || c.st.status !== 'play') return
    const r = hint(c.st)
    if (!r) return
    if (r.i < 0) {
      say(r.why, true, 5200)
      return
    }
    const next = withGame(c.s, c.m, r.state)
    commit(next)
    persist(next)
    // The hint points at a square to open, so leave flag mode; the status line switches to the hint.
    if (flagModeRef.current) setFlagMode(false)
    setMsg('')
    setHintCell(r.i)
    setHintNote(`Hint: ${pos(r.i, c.st.c)} is ${r.safe ? 'safe' : 'a mine'}. ${r.why}`)
    focusFi(r.i)
  }

  const toggleFlagMode = () => {
    const c = current()
    if (!c || c.st.status !== 'play') return
    // The status line switches to the flag-mode instruction, so no toast is needed.
    const v = !flagModeRef.current
    if (v) clearHint()
    setFlagMode(v)
  }

  const newGameButton = () => {
    const c = current()
    if (!c) return
    if (c.m === 'daily') open('practice')
    else requestNew(c.st.level)
  }

  const switchMode = (m: GameMode) => {
    if (m === modeRef.current) return
    open(m)
  }

  const selectLevel = (level: Level) => {
    const c = current()
    if (!c || c.m !== 'practice' || level === c.st.level) return
    requestNew(level)
  }

  const togglePref = (key: keyof Prefs) => {
    const s = saveRef.current
    if (!s) return
    const next: MinesweeperSave = { ...s, prefs: { ...s.prefs, [key]: !s.prefs[key] } }
    commit(next)
    persist(next)
  }

  const openStats = () => {
    setStatTab(modeRef.current)
    setPanel('stats')
  }

  const nextFromEnd = () => {
    const c = current()
    setEndOpen(false)
    if (!c) return
    if (c.m === 'daily') open('practice')
    else startNew(c.st.level)
  }

  const retry = () => {
    const c = current()
    setEndOpen(false)
    if (!c || c.st.mode !== 'practice') return
    if (endTimer.current) clearTimeout(endTimer.current)
    clearHint()
    setWinWave(false)
    setCopied(false)
    const next = withGame(c.s, c.m, restart(c.st))
    commit(next)
    persist(next)
    say('Same board, fresh start.')
  }

  const share = () => {
    const c = current()
    const s = saveRef.current
    if (!c || !s) return
    const st = c.st
    const daily = st.mode === 'daily'
    const modeLabel = daily ? `Daily #${(st.day ?? todayRef.current) + 1} · ${LEVELS[st.level].name}` : `Practice · ${LEVELS[st.level].name}`
    const streak = s.stats[st.mode].streak
    setSharePayload({
      slug: 'minesweeper',
      gameName: 'Minesweeper',
      modeLabel,
      headline: 'Board cleared',
      heroValue: fmt(st.secs),
      heroLabel: 'Clear time',
      badge: st.newBest ? 'New best time' : streak >= 2 ? `${streak} streak` : undefined,
      stats: [
        { label: '3BV', value: String(st.bv ?? 0) },
        { label: '3BV/s', value: (st.rate ?? 0).toFixed(2), accent: true },
        { label: 'Hints', value: String(st.hints) },
        { label: daily ? 'Day streak' : 'Streak', value: String(streak) },
      ],
      text: shareText(st),
    })
  }

  const tick = () => {
    const c = current()
    if (!c || c.st.status !== 'play' || !c.st.started || document.hidden) return
    const game: GameState = { ...c.st, secs: c.st.secs + 1 }
    const next = withGame(c.s, c.m, game)
    commit(next)
    if (game.secs % 5 === 0) persist(next)
  }

  api.current = {
    click: (i) => {
      const c = current()
      if (!c) return
      if (flagModeRef.current && c.st.st[i] !== 1) doFlag(i)
      else doOpen(i)
    },
    flag: doFlag,
    chord: doChord,
  }

  handlers.current = {
    tick,
    hint: doHint,
    flag: () => doFlag(fiRef.current),
    newGame: newGameButton,
  }

  useEffect(() => {
    mounted.current = true
    const now = new Date()
    const day = dayNum(now)
    todayRef.current = day
    dailyLevelRef.current = dailyLevelFor(now)
    setToday(day)
    let raw: string | null = null
    try {
      raw = localStorage.getItem(KEY)
    } catch {}
    let s = loadSave(raw)
    if (!s.daily || s.daily.day !== day) {
      const game = newGame({
        seed: dailySeed(day, dailyLevelRef.current),
        level: dailyLevelRef.current,
        mode: 'daily',
        day,
      })
      s = { ...s, daily: game }
      try {
        localStorage.setItem(KEY, JSON.stringify(s))
      } catch {}
    }
    commit(s)
    modeRef.current = 'daily'
    setMode('daily')
    setStatTab('daily')
    const game = s.daily as GameState
    setMsg(initialMsg('daily', game))
    if (!s.seen) {
      const next: MinesweeperSave = { ...s, seen: true }
      commit(next)
      persist(next)
      setPanel('help')
    }
    return () => {
      mounted.current = false
      if (toastTimer.current) clearTimeout(toastTimer.current)
      if (endTimer.current) clearTimeout(endTimer.current)
    }
    // Load once on mount. Later actions persist explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const id = setInterval(() => handlers.current.tick(), 1000)
    const onVis = () => {
      if (document.hidden && saveRef.current) persist(saveRef.current)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const c = current()
      if (!c) return
      const k = e.key.length > 1 ? e.key : e.key.toLowerCase()
      const cols = c.st.c
      const n = cols * c.st.r
      const cur = fiRef.current
      let mv: number | null = null
      if (k === 'ArrowRight') mv = cur % cols < cols - 1 ? 1 : 0
      else if (k === 'ArrowLeft') mv = cur % cols ? -1 : 0
      else if (k === 'ArrowDown') mv = cur + cols < n ? cols : 0
      else if (k === 'ArrowUp') mv = cur >= cols ? -cols : 0
      if (mv !== null) {
        e.preventDefault()
        focusFi(cur + mv)
        return
      }
      if (k === ' ' || k === 'Enter') {
        const cell = boardRef.current?.querySelector<HTMLButtonElement>(`.c[data-i="${cur}"]`)
        if (cell && document.activeElement === cell) {
          e.preventDefault()
          doOpen(cur)
        }
        return
      }
      if (k === 'f') handlers.current.flag()
      else if (k === 'h') handlers.current.hint()
      else if (k === 'n') handlers.current.newGame()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
    // Keyboard shortcuts read the latest handlers through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const headerActions = (
    <>
      <button type="button" className="ic" aria-label="Statistics" onClick={openStats}>
        <Icon name="chart" />
      </button>
      <button type="button" className="ic" aria-label="How to play" onClick={() => setPanel('help')}>
        <Icon name="help" />
      </button>
      <button type="button" className="ic" aria-label="Settings" onClick={() => setPanel('set')}>
        <Icon name="set" />
      </button>
    </>
  )

  const st = save ? save[mode] : null
  if (!save || !st) {
    return (
      <div className="gp ms-page">
        <IconSprite />
        <GameHeader actions={headerActions} />
        <main className="ms-stage" />
      </div>
    )
  }

  const off = st.status !== 'play'
  const left = flagsLeft(st)
  const hintActive = hintCell >= 0 && !!hintNote
  const flagTip = flagMode && !off
  const statusText = hintActive
    ? hintNote
    : flagTip
      ? 'Flag mode is on. Tap a square to flag it, or turn it off to open squares.'
      : msg || DEFAULT_TIP

  return (
    <div className="gp ms-page">
      <IconSprite />
      <GameHeader actions={headerActions} />
      <main className="ms-stage">
        <div className="ms-bar">
          <div className="seg" role="group" aria-label="Game mode">
            <button type="button" aria-pressed={mode === 'daily'} onClick={() => switchMode('daily')}>
              Daily
            </button>
            <button type="button" aria-pressed={mode === 'practice'} onClick={() => switchMode('practice')}>
              Practice
            </button>
          </div>
          <div className="levels" role="group" aria-label="Difficulty">
            {LEVEL_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={k === st.level}
                disabled={mode === 'daily'}
                onClick={() => selectLevel(k)}
              >
                {LEVELS[k].name}
              </button>
            ))}
          </div>
        </div>

        <div className="ms-hud">
          <div className={`st${left < 0 ? ' neg' : ''}`}>
            <small>Mines left</small>
            <b>
              <Icon name="flag" />
              <span>{left}</span>
            </b>
          </div>
          <div className="st">
            <small>Time</small>
            <b data-vl-time>{fmt(st.secs)}</b>
          </div>
          <span className="ms-gap" aria-hidden="true" />
          <button
            type="button"
            className="tool hn"
            aria-label={`Hint, adds ${HINT_COST} seconds`}
            disabled={off}
            onClick={doHint}
          >
            <Icon name="hint" />
            Hint
            <b aria-hidden="true">+{HINT_COST}s</b>
          </button>
          <button type="button" className="tool" aria-pressed={flagMode} disabled={off} onClick={toggleFlagMode}>
            <Icon name="flag" />
            Flag mode
          </button>
          <button type="button" className="tool" onClick={newGameButton}>
            <Icon name="plus" />
            {mode === 'daily' ? 'Practice' : 'New game'}
          </button>
        </div>

        <Board
          cols={st.c}
          rows={st.r}
          mine={st.mine}
          cells={st.st}
          status={st.status}
          boom={st.boom}
          hintCell={hintActive ? hintCell : -1}
          winWave={winWave}
          fi={fi}
          api={api}
          boardRef={boardRef}
          onFi={onFi}
        />

        <p
          className={`ms-status${hintActive ? ' hint' : flagTip ? ' on' : ''}`}
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {hintActive ? <Icon name="hint" /> : flagTip ? <Icon name="flag" /> : null}
          <span>{statusText}</span>
        </p>
      </main>

      <div className={`toast${toast ? ' on' : ''}`} aria-hidden="true">
        {toast}
      </div>

      <StatsDialog
        open={panel === 'stats'}
        onClose={() => setPanel(null)}
        stats={save.stats[statTab]}
        tab={statTab}
        today={today}
        onTab={setStatTab}
      />
      <HelpDialog open={panel === 'help'} onClose={() => setPanel(null)} />
      <SettingsDialog
        open={panel === 'set'}
        onClose={() => setPanel(null)}
        prefs={save.prefs}
        onToggle={togglePref}
      />
      <NewGameDialog
        open={newOpen}
        onClose={() => setNewOpen(false)}
        dontAsk={dontAsk}
        onDontAsk={setDontAsk}
        onConfirm={confirmNew}
      />
      <EndDialog
        open={endOpen}
        onClose={() => setEndOpen(false)}
        st={st}
        today={today}
        stats={save.stats[mode]}
        copied={copied}
        onShare={() => share()}
        onNext={nextFromEnd}
        onRetry={retry}
      />
      <ShareModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </div>
  )
}
