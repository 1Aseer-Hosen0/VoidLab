'use client'

import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from 'react'
import { GameHeader } from './game-header'
import { Icon, IconSprite } from '@/components/shared/icons'
import { EndDialog, HelpDialog, NewPuzzleDialog, StatsDialog } from './signal-panels'
import { ShareModal } from '@/components/share/share-modal'
import type { SharePayload } from '@/components/share/share-card'
import { recordResult } from '@/lib/stats/service'
import {
  BLOCK,
  DX,
  DY,
  LEVELS,
  LEVEL_KEYS,
  MIRROR,
  NODE,
  SPLIT,
  dailyLevelFor,
  dailySeed,
  dayNum,
  finish as finishGame,
  fmt,
  getPuzzle,
  hint,
  isTurn,
  loadSave,
  newGame,
  randomSeed,
  reset,
  rotate,
  shareText,
  stars,
  trace,
  undo,
  type GameMode,
  type GameState,
  type GameStatus,
  type Level,
  type Puzzle,
  type SignalSave,
} from '@/games/engines/signal-engine'
import './game.css'
import './signal.css'

const KEY = 'voidlab:signal'
type Panel = 'stats' | 'help' | null

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
const withGame = (save: SignalSave, mode: GameMode, state: GameState): SignalSave =>
  mode === 'daily' ? { ...save, daily: state } : { ...save, practice: state }
const firstTurn = (p: Puzzle): number => Math.max(0, p.t.findIndex(isTurn))
const initialMsg = (m: GameMode, st: GameState): string =>
  st.status === 'won'
    ? m === 'daily'
      ? 'Today’s signal is solved. Try Practice for more.'
      : 'Solved. Start a new puzzle.'
    : 'Turn the mirrors to light every node.'

interface BoardApi {
  click: (i: number) => void
}

interface BoardProps {
  p: Puzzle
  cur: number[]
  locked: number[]
  status: GameStatus
  fi: number
  api: { current: BoardApi }
  boardRef: { current: HTMLDivElement | null }
}

/**
 * The grid is memoised and only receives the puzzle and view flags, so the one-second clock tick
 * does not re-render the board.
 */
const Board = memo(function Board({ p, cur, locked, status, fi, api, boardRef }: BoardProps) {
  const { lit, paths } = useMemo(() => trace(p, cur), [p, cur])
  const { n, t, src } = p
  const d = src.d
  const ex = (src.i % n) + 0.5 - DX[d]
  const ey = ((src.i / n) | 0) + 0.5 - DY[d]
  const pt = (a: number, s: number) => `${ex + DX[d] * a - DY[d] * s},${ey + DY[d] * a + DX[d] * s}`
  const emit = `${pt(0.35, 0)} ${pt(-0.2, 0.32)} ${pt(-0.2, -0.32)}`

  const onClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    const el = (e.target as Element | null)?.closest<HTMLButtonElement>('.sg-q')
    if (el && el.dataset.i !== undefined) api.current.click(Number(el.dataset.i))
  }

  return (
    <div className={`sg-board${status === 'won' ? ' won' : ''}`} style={{ '--n': n } as CSSProperties}>
      <div
        className="sg-grid"
        ref={boardRef}
        role="grid"
        aria-label="Signal board"
        aria-rowcount={n}
        aria-colcount={n}
        onClick={onClick}
      >
        {t.map((tile, i) => {
          const turn = isTurn(tile)
          let k = 'sg-q'
          if (tile === MIRROR) k += ' sg-m'
          else if (tile === SPLIT) k += ' sg-s'
          else if (tile === NODE) k += ' sg-nd'
          else if (tile === BLOCK) k += ' sg-bk'
          if (turn && cur[i]) k += ' sg-r1'
          if (lit.has(i)) k += ' sg-lit'
          if (locked[i]) k += ' sg-lk'
          const what =
            tile === MIRROR
              ? `mirror, ${cur[i] ? 'leaning left' : 'leaning right'}`
              : tile === SPLIT
                ? `splitter, ${cur[i] ? 'leaning left' : 'leaning right'}`
                : tile === NODE
                  ? `node, ${lit.has(i) ? 'lit' : 'not lit'}`
                  : tile === BLOCK
                    ? 'block'
                    : 'empty'
          const row = ((i / n) | 0) + 1
          const col = (i % n) + 1
          return (
            <button
              key={i}
              type="button"
              className={k}
              data-i={i}
              role="gridcell"
              tabIndex={i === fi ? 0 : -1}
              disabled={!turn}
              aria-label={`Row ${row}, column ${col}, ${what}${locked[i] ? ', locked' : ''}`}
            />
          )
        })}
      </div>
      <svg viewBox={`-1 -1 ${n + 2} ${n + 2}`} aria-hidden="true">
        {paths.map((pts, idx) => {
          const points = pts.map((c) => c.join(',')).join(' ')
          return <polyline key={`${idx}:${points}`} className="sg-beam" pathLength={1} points={points} />
        })}
        <polygon className="sg-emit" points={emit} />
      </svg>
    </div>
  )
})

export function SignalGame() {
  const [save, setSave] = useState<SignalSave | null>(null)
  const [mode, setMode] = useState<GameMode>('daily')
  const [fi, setFiState] = useState(0)
  const [today, setToday] = useState(0)
  const [msg, setMsg] = useState('')
  const [hintActive, setHintActive] = useState(false)
  const [shareState, setShareState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [panel, setPanel] = useState<Panel>(null)
  const [statTab, setStatTab] = useState<GameMode>('daily')
  const [endOpen, setEndOpen] = useState(false)
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [pendingLevel, setPendingLevel] = useState<Level | null>(null)

  const saveRef = useRef<SignalSave | null>(null)
  const modeRef = useRef<GameMode>('daily')
  const fiRef = useRef(0)
  const todayRef = useRef(0)
  const dailyLevelRef = useRef<Level>('easy')
  const mounted = useRef(true)
  const boardRef = useRef<HTMLDivElement | null>(null)
  const shareTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const api = useRef<BoardApi>({ click: () => {} })
  const handlers = useRef({ tick: () => {}, hint: () => {}, undo: () => {}, reset: () => {}, newGame: () => {} })

  const commit = (next: SignalSave) => {
    saveRef.current = next
    setSave(next)
  }

  const persist = (next: SignalSave) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {}
  }

  const clearHint = () => setHintActive(false)

  const resetShare = () => {
    if (shareTimer.current) clearTimeout(shareTimer.current)
    setShareState('idle')
  }

  const focusFi = (v: number) => {
    fiRef.current = v
    setFiState(v)
    window.requestAnimationFrame(() => {
      boardRef.current?.querySelector<HTMLButtonElement>(`.sg-q[data-i="${v}"]`)?.focus()
    })
  }

  const current = (): { s: SignalSave; m: GameMode; st: GameState; p: Puzzle } | null => {
    const s = saveRef.current
    if (!s) return null
    const m = modeRef.current
    const st = s[m]
    return st ? { s, m, st, p: getPuzzle(st.seed, st.level) } : null
  }

  const createGame = (m: GameMode, level: Level): SignalSave => {
    const s0 = saveRef.current as SignalSave
    const day = todayRef.current
    const seed = m === 'daily' ? dailySeed(day, level) : randomSeed()
    const game = newGame(getPuzzle(seed, level), { seed, level, mode: m, day: m === 'daily' ? day : null })
    const next: SignalSave = { ...s0, [m]: game, ...(m === 'practice' ? { level } : {}) }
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
    const pz = getPuzzle(game.seed, game.level)
    modeRef.current = m
    setMode(m)
    setStatTab(m)
    clearHint()
    resetShare()
    if (endTimer.current) clearTimeout(endTimer.current)
    setEndOpen(false)
    setConfirmOpen(false)
    const f = firstTurn(pz)
    fiRef.current = f
    setFiState(f)
    setMsg(initialMsg(m, game))
  }

  const startNew = (level: Level) => {
    if (endTimer.current) clearTimeout(endTimer.current)
    const s = createGame('practice', level)
    const game = s.practice as GameState
    const pz = getPuzzle(game.seed, game.level)
    modeRef.current = 'practice'
    setMode('practice')
    setStatTab('practice')
    clearHint()
    resetShare()
    setEndOpen(false)
    setConfirmOpen(false)
    const f = firstTurn(pz)
    fiRef.current = f
    setFiState(f)
    setMsg('New puzzle. Turn the mirrors to light every node.')
  }

  const requestNew = (level: Level) => {
    const c = current()
    if (!c) return
    if (c.m === 'practice' && c.st.status === 'play' && (c.st.moves > 0 || c.st.hints > 0)) {
      setPendingLevel(level)
      setConfirmOpen(true)
    } else {
      startNew(level)
    }
  }

  const confirmNew = () => {
    const lvl = pendingLevel ?? current()?.st.level ?? 'easy'
    setPendingLevel(null)
    startNew(lvl)
  }

  const closeConfirm = () => {
    setConfirmOpen(false)
    setPendingLevel(null)
  }

  // Stores a new state. A winning move records the result once and opens the end dialog after a short beat.
  const applyState = (n: GameState) => {
    const c = current()
    if (!c || n === c.st) return
    clearHint()
    if (n.status === 'won' && !n.ended) {
      const res = finishGame(c.p, n, c.s.stats[c.m])
      const next = withGame({ ...c.s, stats: { ...c.s.stats, [c.m]: res.stats } }, c.m, res.state)
      commit(next)
      persist(next)
      recordResult({
        gameId: 'signal',
        mode: c.m,
        outcome: 'win',
        durationMs: Math.round(n.secs * 1000),
        details: {
          level: n.level,
          rating: stars(res.state, c.p.par),
          secs: n.secs,
          ...(c.m === 'daily' && n.day != null ? { day: n.day } : {}),
        },
      })
      setMsg(`All nodes lit. ${stars(res.state, c.p.par)} of 3 stars.`)
      resetShare()
      if (endTimer.current) clearTimeout(endTimer.current)
      endTimer.current = setTimeout(
        () => {
          if (mounted.current) setEndOpen(true)
        },
        reduced() ? 0 : 900,
      )
      return
    }
    const next = withGame(c.s, c.m, n)
    commit(next)
    persist(next)
    setMsg(`${trace(c.p, n.cur).lit.size} of ${c.p.nodes} nodes lit.`)
  }

  const apply = (fn: (s: GameState, p: Puzzle) => GameState): boolean => {
    const c = current()
    if (!c) return false
    const n = fn(c.st, c.p)
    if (n === c.st) return false
    applyState(n)
    return true
  }

  const doHint = () => {
    const c = current()
    if (!c || c.st.status !== 'play') return
    const r = hint(c.p, c.st)
    if (!r) return
    const row = ((r.i / c.p.n) | 0) + 1
    const col = (r.i % c.p.n) + 1
    const what = c.p.t[r.i] === SPLIT ? 'splitter' : 'mirror'
    const won = r.state.status === 'won'
    applyState(r.state)
    if (!won) {
      setHintActive(true)
      setMsg(`Hint: the ${what} in row ${row}, column ${col} is now correct and locked.`)
    }
    focusFi(r.i)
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

  const openStats = () => {
    setStatTab(modeRef.current)
    setPanel('stats')
  }

  const nextFromEnd = () => {
    const c = current()
    setEndOpen(false)
    if (!c) return
    if (c.m === 'daily') {
      const pr = c.s.practice
      if (!pr || pr.status === 'won') startNew(pr ? pr.level : c.s.level)
      else open('practice')
    } else {
      startNew(c.st.level)
    }
  }

  const share = () => {
    const c = current()
    if (!c) return
    const { p, st } = c
    const rating = stars(st, p.par)
    const daily = st.mode === 'daily'
    const modeLabel = daily ? `Daily #${(st.day ?? todayRef.current) + 1} · ${LEVELS[st.level].name}` : `Practice · ${LEVELS[st.level].name}`
    setSharePayload({
      slug: 'signal',
      gameName: 'Signal',
      modeLabel,
      headline: 'All nodes lit',
      heroValue: fmt(st.secs),
      heroLabel: rating === 3 ? 'Solved at par' : `Par was ${p.par} turns`,
      badge: st.newBest ? 'New best time' : rating === 3 ? '3 of 3 stars' : undefined,
      stats: [
        { label: 'Turns', value: String(st.moves), accent: st.moves <= p.par },
        { label: 'Par', value: String(p.par) },
        { label: 'Hints', value: String(st.hints) },
      ],
      visual: { kind: 'stars', count: rating, total: 3 },
      text: shareText(p, st),
    })
  }

  const tick = () => {
    const c = current()
    if (!c || c.st.status !== 'play' || !c.st.moves || document.hidden) return
    const game: GameState = { ...c.st, secs: c.st.secs + 1 }
    const next = withGame(c.s, c.m, game)
    commit(next)
    if (game.secs % 5 === 0) persist(next)
  }

  api.current = {
    click: (i) => {
      const c = current()
      if (!c) return
      fiRef.current = i
      setFiState(i)
      applyState(rotate(c.p, c.st, i))
    },
  }

  handlers.current = {
    tick,
    hint: doHint,
    undo: () => {
      apply((s, p) => undo(p, s))
    },
    reset: () => {
      apply((s, p) => reset(p, s))
    },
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
      const seed = dailySeed(day, dailyLevelRef.current)
      const game = newGame(getPuzzle(seed, dailyLevelRef.current), {
        seed,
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
    const pz = getPuzzle(game.seed, game.level)
    const f = firstTurn(pz)
    fiRef.current = f
    setFiState(f)
    setMsg(initialMsg('daily', game))
    if (!s.seen) {
      const next: SignalSave = { ...s, seen: true }
      commit(next)
      persist(next)
      setPanel('help')
    }
    return () => {
      mounted.current = false
      if (shareTimer.current) clearTimeout(shareTimer.current)
      if (endTimer.current) clearTimeout(endTimer.current)
      if (saveRef.current) persist(saveRef.current)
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
      const d = ({ ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 } as Record<string, number>)[k]
      if (d !== undefined) {
        // Jump to the next turnable tile in that direction, or the nearest one if the line is empty.
        e.preventDefault()
        const n = c.p.n
        const x = fiRef.current % n
        const y = (fiRef.current / n) | 0
        let best = -1
        let score = 1e9
        c.p.t.forEach((t, i) => {
          if (!isTurn(t)) return
          const ax = (i % n) - x
          const ay = ((i / n) | 0) - y
          const fwd = ax * DX[d] + ay * DY[d]
          const side = Math.abs(ax * DY[d] - ay * DX[d])
          if (fwd > 0 && fwd + side * 3 < score) {
            score = fwd + side * 3
            best = i
          }
        })
        if (best >= 0) focusFi(best)
        return
      }
      if (k === 'u') handlers.current.undo()
      else if (k === 'h') handlers.current.hint()
      else if (k === 'r') handlers.current.reset()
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
    </>
  )

  const st = save ? save[mode] : null
  if (!save || !st) {
    return (
      <div className="gp sg-page">
        <IconSprite />
        <GameHeader actions={headerActions} />
        <main className="sg-stage" />
      </div>
    )
  }

  const p = getPuzzle(st.seed, st.level)
  const { lit } = trace(p, st.cur)
  const off = st.status !== 'play'
  const levelName = LEVELS[st.level].name
  const sub = mode === 'daily' ? `Daily #${(st.day ?? 0) + 1}, ${levelName}` : `Practice, ${levelName}`

  return (
    <div className="gp sg-page">
      <IconSprite />
      <GameHeader actions={headerActions} />
      <main className="sg-stage">
        <div className="sg-bw">
          <Board p={p} cur={st.cur} locked={st.locked} status={st.status} fi={fi} api={api} boardRef={boardRef} />
        </div>

        <div className="sg-panel">
          <h1>Signal</h1>
          <p className="sg-lead">{sub}</p>
          <div className="sg-bar">
            <div className="sg-seg" role="group" aria-label="Game mode">
              <button type="button" aria-pressed={mode === 'daily'} onClick={() => switchMode('daily')}>
                Daily
              </button>
              <button type="button" aria-pressed={mode === 'practice'} onClick={() => switchMode('practice')}>
                Practice
              </button>
            </div>
            <div className="sg-levels" role="group" aria-label="Difficulty">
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
          <div className="sg-stats">
            <div>
              <small>Nodes lit</small>
              <b>
                {lit.size}/{p.nodes}
              </b>
            </div>
            <div>
              <small>Turns</small>
              <b>{st.moves}</b>
            </div>
            <div>
              <small>Par</small>
              <b>{p.par}</b>
            </div>
            <div>
              <small>Time</small>
              <b data-vl-time>{fmt(st.secs)}</b>
            </div>
          </div>
          <div className="sg-tools">
            <button
              type="button"
              className="sg-tool"
              disabled={off || !st.hist.length}
              onClick={() => handlers.current.undo()}
            >
              <Icon name="undo" />
              Undo
            </button>
            <button type="button" className="sg-tool" disabled={off} onClick={doHint}>
              <Icon name="hint" />
              Hint
            </button>
            <button type="button" className="sg-tool" disabled={off} onClick={() => handlers.current.reset()}>
              <Icon name="reset" />
              Reset
            </button>
            <button type="button" className="sg-tool" onClick={newGameButton}>
              <Icon name="plus" />
              <span>{mode === 'daily' ? 'Practice' : 'New'}</span>
            </button>
          </div>
          <div className="sg-legend" aria-hidden="true">
            <span>
              <i className="sg-q sg-m" />
              Mirror
            </span>
            <span>
              <i className="sg-q sg-s" />
              Splitter
            </span>
            <span>
              <i className="sg-q sg-nd" />
              Node
            </span>
            <span>
              <i className="sg-q sg-bk" />
              Block
            </span>
          </div>
        </div>

        <p className={`sg-status${hintActive ? ' hint' : ''}`} role="status" aria-live="polite" aria-atomic="true">
          {hintActive ? <Icon name="hint" /> : null}
          <span>{msg}</span>
        </p>
      </main>

      <StatsDialog
        open={panel === 'stats'}
        onClose={() => setPanel(null)}
        stats={save.stats[statTab]}
        tab={statTab}
        today={today}
        onTab={setStatTab}
      />
      <HelpDialog open={panel === 'help'} onClose={() => setPanel(null)} />
      <NewPuzzleDialog open={confirmOpen} onClose={closeConfirm} onConfirm={confirmNew} />
      <EndDialog
        open={endOpen}
        onClose={() => setEndOpen(false)}
        st={st}
        p={p}
        share={shareState}
        onShare={() => share()}
        onNext={nextFromEnd}
      />
      <ShareModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </div>
  )
}
