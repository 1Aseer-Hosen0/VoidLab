'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { GameHeader } from './game-header'
import { Icon, IconSprite } from '@/components/shared/icons'
import { EndDialog, HelpDialog, StatsDialog, type EndResult, type ShareState } from './dropfour-panels'
import { ShareModal } from '@/components/share/share-modal'
import type { SharePayload } from '@/components/share/share-card'
import { recordResult } from '@/lib/stats/service'
import {
  OPPONENTS,
  OPPONENT_KEYS,
  SAVE_KEY,
  attemptsUsed,
  chooseMove,
  dayNum,
  forced,
  four,
  freshDaily,
  getDailyPuzzle,
  loadSave,
  movesLeft,
  play as playMove,
  puzzleBoard,
  puzzleMove,
  recordDaily,
  recordGame,
  replay,
  rowOf,
  shareText,
  topIndex,
  type Board,
  type DailyState,
  type DailyStatus,
  type DropFourSave,
  type GameMode,
  type GameState,
  type GameStatus,
  type Move,
  type Player,
  type PracticeState,
  type Shift,
} from '@/games/engines/dropfour-engine'
import './game.css'
import './dropfour.css'

interface DailyView {
  moves: number[]
  status: DailyStatus
}

interface FallView {
  map: ReadonlyMap<number, number>
  seq: number
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export function DropFourGame() {
  const [save, setSave] = useState<DropFourSave | null>(null)
  const [mode, setMode] = useState<GameMode>('daily')
  const [today, setToday] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [tip, setTip] = useState<number | null>(null)
  const [view, setView] = useState<DailyView | null>(null)
  const [fall, setFall] = useState<FallView | null>(null)
  const [spin, setSpin] = useState<Shift | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const [panel, setPanel] = useState<'stats' | 'help' | null>(null)
  const [endOpen, setEndOpen] = useState(false)
  const [shareState, setShareState] = useState<ShareState>('idle')
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null)

  const saveRef = useRef<DropFourSave | null>(null)
  const modeRef = useRef<GameMode>('daily')
  const busyRef = useRef(false)
  const tipRef = useRef<number | null>(null)
  const todayRef = useRef(0)
  const runRef = useRef(0)
  const armedRef = useRef('')
  const mountedRef = useRef(true)
  const shownWRef = useRef(0)
  const fallSeqRef = useRef(0)
  const colFocusRef = useRef<number | null>(null)
  const armTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const shareTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const handlers = useRef<{
    move: (m: Move) => void
    turn: (d: Shift) => void
    hint: () => void
    undo: () => void
    newGame: () => void
  }>({ move: () => {}, turn: () => {}, hint: () => {}, undo: () => {}, newGame: () => {} })

  const store = (next: DropFourSave) => {
    saveRef.current = next
    setSave(next)
  }

  const persist = (next: DropFourSave) => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(next))
    } catch {}
  }

  const commit = (next: DropFourSave) => {
    store(next)
    persist(next)
  }

  const flagBusy = (v: boolean) => {
    busyRef.current = v
    setBusy(v)
  }

  const flagTip = (v: number | null) => {
    tipRef.current = v
    setTip(v)
  }

  /** Each drop gets its own sequence number so back-to-back falls replay their animation. */
  const showFall = (map: ReadonlyMap<number, number>) => {
    fallSeqRef.current += 1
    setFall({ map, seq: fallSeqRef.current })
  }

  const pause = (ms: number) => sleep(reduced() ? Math.min(ms, 120) : ms)
  const stale = (token: number) => !mountedRef.current || token !== runRef.current

  const clearEndTimer = () => {
    if (endTimer.current) {
      clearTimeout(endTimer.current)
      endTimer.current = null
    }
  }

  const resetShare = () => {
    if (shareTimer.current) {
      clearTimeout(shareTimer.current)
      shareTimer.current = null
    }
    setShareState('idle')
  }

  /** Announces every message politely; with show, the same line also appears as a brief toast. */
  const say = (text: string, show = false, ms = 2600) => {
    setMsg(text)
    if (!show) return
    setToast(text)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => {
      toastTimer.current = null
      if (mountedRef.current) setToast(null)
    }, ms)
  }

  /** Shows a practice move. A turn of the board plays first, then the move is saved and drawn. */
  async function animateMove(m: Move, token: number): Promise<GameState | null> {
    const turned = m === 'L' || m === 'R'
    if (turned) {
      setSpin(m)
      await pause(420)
      if (stale(token) || modeRef.current !== 'practice') return null
    }
    const s = saveRef.current
    const p = s?.practice
    if (!s || !p) {
      setSpin(null)
      return null
    }
    const moves = [...p.moves, m]
    const g = replay(p.first, p.gravity, moves)
    if (!g) {
      setSpin(null)
      return null
    }
    setSpin(null)
    const map = new Map<number, number>()
    if (turned) {
      g.b.c.forEach((v, i) => {
        if (v) map.set(i, 1.4)
      })
    } else {
      map.set(g.last, g.b.h - Math.floor(g.last / g.b.w))
    }
    showFall(map)
    commit({ ...s, practice: { ...p, moves } })
    return g
  }

  function finish(g: GameState) {
    const s = saveRef.current
    const p = s?.practice
    if (!s || !p || p.recorded) return
    if (g.status !== 'won' && g.status !== 'lost' && g.status !== 'draw') return
    const status = g.status
    const recorded: PracticeState = { ...p, recorded: true, status }
    const next: DropFourSave = {
      ...s,
      next: (3 - p.first) as Player,
      stats: recordGame(s.stats, { opp: p.opp, status, assisted: p.assisted }),
      practice: recorded,
    }
    commit(next)
    recordResult({
      gameId: 'dropfour',
      mode: 'practice',
      outcome: status === 'won' ? 'win' : status === 'lost' ? 'loss' : 'draw',
      details: { opponent: p.opp, assisted: p.assisted },
    })
    const name = OPPONENTS[p.opp].name
    say(status === 'won' ? 'You win' : status === 'lost' ? `${name} wins` : 'Draw')
    clearEndTimer()
    endTimer.current = setTimeout(
      () => {
        endTimer.current = null
        if (!mountedRef.current || modeRef.current !== 'practice') return
        if (saveRef.current?.practice !== recorded) return
        resetShare()
        setEndOpen(true)
      },
      reduced() ? 0 : 900,
    )
  }

  async function cpuTurn() {
    const token = ++runRef.current
    flagBusy(true)
    await pause(380)
    if (stale(token)) return
    const s = saveRef.current
    const p = s?.practice
    if (!s || !p || modeRef.current !== 'practice') return
    const g = replay(p.first, p.gravity, p.moves)
    if (!g || g.status !== 'play' || g.turn !== 2) {
      flagBusy(false)
      return
    }
    const m = chooseMove(g, p.opp)
    const n = await animateMove(m, token)
    if (!n || stale(token)) return
    const name = OPPONENTS[p.opp].name
    const turned = m === 'L' || m === 'R'
    say(
      turned ? `${name} turned the board ${m === 'L' ? 'left' : 'right'}.` : `${name} played column ${(m as number) + 1}.`,
      turned,
    )
    flagBusy(false)
    if (n.status !== 'play') finish(n)
  }

  async function dailyDrop(x: number) {
    const s = saveRef.current
    if (!s) return
    const day = todayRef.current
    const d = s.daily
    if (d.status !== 'play') return
    const pz = getDailyPuzzle(day)
    const r = puzzleMove(pz, d.moves, x)
    if (!r) return
    const token = ++runRef.current
    const before = d.moves.length
    let nextDaily: DailyState = { ...d, moves: r.moves.slice(), status: r.status }
    let stats = s.stats
    if (r.status === 'solved' && !nextDaily.recorded) {
      nextDaily = { ...nextDaily, recorded: true }
      const usedAttempts = attemptsUsed(nextDaily)
      stats = recordDaily(stats, day, usedAttempts)
      recordResult({
        gameId: 'dropfour',
        mode: 'daily',
        outcome: 'win',
        details: { attempts: usedAttempts, first: usedAttempts === 1, day },
      })
    }
    // Saved before the discs fall, so a reload or a tab switch cannot take a move back.
    commit({ ...s, daily: nextDaily, stats })
    flagBusy(true)
    for (let k = before + 1; k <= r.moves.length; k++) {
      const moves = r.moves.slice(0, k)
      const b = puzzleBoard(pz, moves)
      const i = topIndex(b, r.moves[k - 1])
      setView({ moves, status: 'play' })
      showFall(new Map([[i, b.h - Math.floor(i / b.w)]]))
      await pause(480)
      if (stale(token)) return
    }
    setView(null)
    setFall(null)
    flagBusy(false)
    if (r.status !== 'solved') {
      say(r.status === 'failed' ? 'No forced win left. Press Try again.' : 'Good. Keep going.', true)
      return
    }
    say('Solved.')
    await sleep(reduced() ? 0 : 1300)
    if (stale(token) || modeRef.current !== 'daily') return
    resetShare()
    setEndOpen(true)
  }

  function move(m: Move) {
    if (busyRef.current) return
    flagTip(null)
    if (modeRef.current === 'daily') {
      if (typeof m === 'number') void dailyDrop(m)
      return
    }
    const s = saveRef.current
    const p = s?.practice
    if (!s || !p) return
    const g = replay(p.first, p.gravity, p.moves)
    if (!g || g.status !== 'play' || g.turn !== 1 || !playMove(g, m)) return
    const token = ++runRef.current
    flagBusy(true)
    void (async () => {
      const n = await animateMove(m, token)
      if (!n || stale(token)) return
      flagBusy(false)
      if (n.status !== 'play') {
        setFall(null)
        finish(n)
      } else {
        await cpuTurn()
      }
    })()
  }

  function doHint() {
    if (busyRef.current) return
    const s = saveRef.current
    if (!s) return
    if (modeRef.current === 'daily') {
      const d = s.daily
      if (d.status !== 'play') return
      const c = forced(puzzleBoard(getDailyPuzzle(todayRef.current), d.moves), movesLeft(d))[0]
      if (c === undefined) return
      if (tipRef.current !== c) commit({ ...s, daily: { ...d, hints: d.hints + 1 } })
      flagTip(c)
      say(`Try column ${c + 1}.`, true)
      return
    }
    const p = s.practice
    if (!p) return
    const g = replay(p.first, p.gravity, p.moves)
    if (!g || g.status !== 'play' || g.turn !== 1) return
    flagBusy(true)
    say('Asking the Oracle.', true, 900)
    const token = runRef.current
    setTimeout(() => {
      if (!mountedRef.current || token !== runRef.current) return
      const s2 = saveRef.current
      const p2 = s2?.practice
      if (!s2 || !p2) return
      const g2 = replay(p2.first, p2.gravity, p2.moves)
      if (!g2 || g2.status !== 'play' || g2.turn !== 1) {
        flagBusy(false)
        return
      }
      const m = chooseMove(g2, 'oracle')
      flagBusy(false)
      commit({ ...s2, practice: { ...p2, assisted: true } })
      flagTip(typeof m === 'number' ? m : null)
      say(typeof m === 'number' ? `Try column ${m + 1}.` : `Try turning the board ${m === 'L' ? 'left' : 'right'}.`, true)
    }, 60)
  }

  function undoMove() {
    const s = saveRef.current
    if (!s) return
    const p = s.practice
    if (modeRef.current !== 'practice' || !p || busyRef.current) return
    if (p.moves.length < (p.first === 2 ? 3 : 2)) return
    const g = replay(p.first, p.gravity, p.moves)
    if (!g || g.status !== 'play' || g.turn !== 1) return
    commit({ ...s, practice: { ...p, moves: p.moves.slice(0, -2), assisted: true } })
    flagTip(null)
    setFall(null)
    say('Took back your last move.', true, 1400)
  }

  /** Asks for a second press before dropping a practice game in progress. */
  function guarded(key: string, fn: () => void) {
    const s = saveRef.current
    if (!s) return
    const p = s.practice
    let live = false
    if (modeRef.current === 'practice' && p) {
      const g = replay(p.first, p.gravity, p.moves)
      live = p.moves.length > 1 && !!g && g.status === 'play'
    }
    if (live && armedRef.current !== key) {
      armedRef.current = key
      if (armTimer.current) clearTimeout(armTimer.current)
      armTimer.current = setTimeout(() => {
        if (armedRef.current === key) armedRef.current = ''
        armTimer.current = null
      }, 3000)
      say('Press again to leave this game.', true)
      return
    }
    armedRef.current = ''
    if (armTimer.current) {
      clearTimeout(armTimer.current)
      armTimer.current = null
    }
    fn()
  }

  function newPractice() {
    const s0 = saveRef.current
    if (!s0) return
    runRef.current++
    flagBusy(false)
    flagTip(null)
    setView(null)
    setFall(null)
    setSpin(null)
    clearEndTimer()
    resetShare()
    armedRef.current = ''
    setEndOpen(false)
    modeRef.current = 'practice'
    setMode('practice')
    const p: PracticeState = {
      opp: s0.opp,
      gravity: s0.gravity,
      first: s0.next,
      moves: [],
      assisted: false,
      recorded: false,
      status: 'play',
    }
    commit({ ...s0, practice: p })
    const name = OPPONENTS[p.opp].name
    if (p.first === 2) {
      say(`${name} starts this one.`, true, 1600)
      void cpuTurn()
    } else {
      say('Your move first.', true, 1400)
    }
  }

  function open(m: GameMode) {
    runRef.current++
    flagBusy(false)
    flagTip(null)
    setView(null)
    setFall(null)
    setSpin(null)
    clearEndTimer()
    resetShare()
    armedRef.current = ''
    setEndOpen(false)
    modeRef.current = m
    setMode(m)
    const s0 = saveRef.current
    if (!s0) return
    if (m === 'practice') {
      if (!s0.practice) {
        newPractice()
        return
      }
      const p = s0.practice
      if (s0.opp !== p.opp || s0.gravity !== p.gravity) commit({ ...s0, opp: p.opp, gravity: p.gravity })
      const g = replay(p.first, p.gravity, p.moves)
      if (g && g.status === 'play' && g.turn === 2) void cpuTurn()
      return
    }
    let s = s0
    if (s.daily.day !== todayRef.current) s = { ...s, daily: freshDaily(todayRef.current) }
    else if (s.daily.status === 'play' && s.daily.moves.length % 2) {
      s = { ...s, daily: { ...s.daily, moves: s.daily.moves.slice(0, -1) } }
    }
    if (s !== s0) commit(s)
  }

  function newBtn() {
    const s = saveRef.current
    if (!s) return
    if (modeRef.current === 'practice') {
      guarded('new', newPractice)
      return
    }
    if (s.daily.status === 'solved') {
      open('practice')
      return
    }
    if (!s.daily.moves.length) return
    runRef.current++
    flagBusy(false)
    flagTip(null)
    setView(null)
    setFall(null)
    setSpin(null)
    clearEndTimer()
    const d = s.daily
    commit({ ...s, daily: { ...d, attempts: d.attempts + 1, moves: [], status: 'play' } })
    say('Position restored.', true, 1200)
  }

  function switchMode(m: GameMode) {
    if (m === modeRef.current) return
    open(m)
  }

  function pickOpponent(k: (typeof OPPONENT_KEYS)[number]) {
    if (saveRef.current?.opp === k) return
    guarded(k, () => {
      const s = saveRef.current
      if (!s) return
      commit({ ...s, opp: k })
      newPractice()
    })
  }

  function pickGravity(v: boolean) {
    if (saveRef.current?.gravity === v) return
    guarded(v ? 'gtrue' : 'gfalse', () => {
      const s = saveRef.current
      if (!s) return
      commit({ ...s, gravity: v })
      newPractice()
    })
  }

  function share() {
    const s = saveRef.current
    if (!s) return
    if (modeRef.current === 'practice' && s.practice && s.practice.status !== 'play') {
      const p = s.practice
      const oppName = OPPONENTS[p.opp].name
      const headline = p.status === 'won' ? `Beat ${oppName}` : p.status === 'lost' ? `${oppName} wins` : 'Draw'
      const text = `VoidLab Drop Four vs ${oppName}: ${headline} (${s.stats.games[p.opp][0]}W–${s.stats.games[p.opp][1]}L${s.stats.games[p.opp][2] ? `–${s.stats.games[p.opp][2]}D` : ''}).`
      setSharePayload({
        slug: 'dropfour',
        gameName: 'Drop Four',
        modeLabel: `Practice · vs ${oppName}`,
        headline,
        heroValue: p.status === 'won' ? 'WIN' : p.status === 'lost' ? 'LOSS' : 'DRAW',
        heroLabel: p.assisted ? 'Assisted match' : 'Unaided match',
        badge: !p.assisted && s.stats.streak >= 2 ? `${s.stats.streak} win streak` : undefined,
        stats: [
          { label: 'Wins', value: String(s.stats.games[p.opp][0]), accent: p.status === 'won' },
          { label: 'Losses', value: String(s.stats.games[p.opp][1]) },
          { label: 'Win streak', value: String(s.stats.streak) },
        ],
        text,
      })
      return
    }
    const day = todayRef.current
    const tries = attemptsUsed(s.daily)
    const streak = s.stats.daily.streak
    setSharePayload({
      slug: 'dropfour',
      gameName: 'Drop Four',
      modeLabel: `Daily #${day + 1}`,
      headline: 'Win in three',
      heroValue: `${tries} ${tries === 1 ? 'try' : 'tries'}`,
      heroLabel: 'Forced victory solved',
      badge: tries === 1 && !s.daily.hints ? 'First try' : streak >= 2 ? `${streak} day streak` : undefined,
      stats: [
        { label: 'Attempts', value: String(tries), accent: tries === 1 },
        { label: 'Hints', value: String(s.daily.hints) },
        { label: 'Day streak', value: String(streak) },
      ],
      text: shareText(day, s.daily),
    })
  }

  function closeEnd() {
    setEndOpen(false)
    resetShare()
  }

  function playPracticeFromEnd() {
    setEndOpen(false)
    resetShare()
    open('practice')
  }

  function playAgainFromEnd() {
    setEndOpen(false)
    resetShare()
    newPractice()
  }

  handlers.current = {
    move,
    turn: (d) => {
      const p = saveRef.current?.practice
      if (modeRef.current === 'practice' && p?.gravity) move(d)
    },
    hint: doHint,
    undo: undoMove,
    newGame: newBtn,
  }

  useEffect(() => {
    mountedRef.current = true
    const day = dayNum(new Date())
    todayRef.current = day
    setToday(day)
    let raw: string | null = null
    try {
      raw = localStorage.getItem(SAVE_KEY)
    } catch {}
    const s = loadSave(raw, day)
    store(s)
    modeRef.current = 'daily'
    setMode('daily')
    if (!s.seen) {
      commit({ ...s, seen: true })
      setPanel('help')
    }
    return () => {
      mountedRef.current = false
      if (armTimer.current) clearTimeout(armTimer.current)
      if (toastTimer.current) clearTimeout(toastTimer.current)
      clearEndTimer()
      if (shareTimer.current) clearTimeout(shareTimer.current)
      if (saveRef.current) persist(saveRef.current)
    }
    // Load once on mount. Later actions persist explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return
      const k = e.key.length > 1 ? e.key : e.key.toLowerCase()
      if (/^[1-7]$/.test(k)) {
        const x = Number(k) - 1
        if (shownWRef.current && x < shownWRef.current) handlers.current.move(x)
      } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
        e.preventDefault()
        const all = Array.from(document.querySelectorAll<HTMLButtonElement>('.df-board .df-col:not(:disabled)'))
        if (!all.length) return
        const i = all.indexOf(document.activeElement as HTMLButtonElement)
        const next = all[i < 0 ? all.length >> 1 : (i + (k === 'ArrowRight' ? 1 : -1) + all.length) % all.length]
        next.focus()
      } else if (k === 'q') {
        handlers.current.turn('L')
      } else if (k === 'e') {
        handlers.current.turn('R')
      } else if (k === 'h') {
        handlers.current.hint()
      } else if (k === 'u') {
        handlers.current.undo()
      } else if (k === 'n') {
        handlers.current.newGame()
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  // The board is disabled between turns, which drops focus to the page. When it is the player's turn
  // again, hand focus back to the column they left (or landed on) so keyboard play can continue.
  useEffect(() => {
    const x = colFocusRef.current
    if (x === null || document.activeElement !== document.body) return
    const el = document.querySelector<HTMLButtonElement>(`.df-board .df-col[data-x="${x}"]`)
    if (el && !el.disabled) el.focus({ preventScroll: true })
  })

  const headerActions = (
    <>
      <button type="button" className="ic" aria-label="Statistics" onClick={() => setPanel('stats')}>
        <Icon name="chart" />
      </button>
      <button type="button" className="ic" aria-label="How to play" onClick={() => setPanel('help')}>
        <Icon name="help" />
      </button>
    </>
  )

  if (!save || today === null) {
    return (
      <div className="gp df-page">
        <IconSprite />
        <GameHeader actions={headerActions} />
        <main className="df-stage" />
      </div>
    )
  }

  const day = today
  const p = save.practice
  const activeMode: GameMode = mode === 'practice' && p ? 'practice' : 'daily'
  const isDaily = activeMode === 'daily'

  let b: Board
  let status: GameStatus | DailyStatus
  let turn: Player = 1
  let line: number[] | null = null
  let last = -1
  let pGravity = false
  let pShifts: [number, number, number] = [0, 0, 0]

  if (isDaily) {
    const pz = getDailyPuzzle(day)
    const dv = view ?? save.daily
    b = puzzleBoard(pz, dv.moves)
    status = dv.status
    line = dv.status === 'play' ? null : (four(b, dv.status === 'solved' ? 1 : 2) ?? null)
    last = dv.moves.length ? topIndex(b, dv.moves[dv.moves.length - 1]) : -1
  } else {
    const pr = p as PracticeState
    pGravity = pr.gravity
    const g = replay(pr.first, pr.gravity, pr.moves) as GameState
    b = g.b
    status = g.status
    turn = g.turn
    line = g.line
    last = g.last
    pShifts = g.shifts
  }
  shownWRef.current = b.w

  const yours = !busy && status === 'play' && turn === 1
  const name = isDaily ? 'The computer' : OPPONENTS[(p as PracticeState).opp].name

  let title: string
  let note: string
  if (isDaily) {
    const dv = view ?? save.daily
    const st = dv.status
    const left = 3 - Math.ceil(dv.moves.length / 2)
    title =
      st === 'solved'
        ? 'Solved'
        : st === 'failed'
          ? four(b, 2)
            ? 'The computer got four'
            : 'It slipped away'
          : busy
            ? 'Computer is replying'
            : `Your turn: win in ${left}`
    note =
      st === 'play'
        ? left
          ? `${left} ${left === 1 ? 'move' : 'moves'} left. Attempt ${attemptsUsed(save.daily)}.`
          : ''
        : st === 'failed'
          ? 'Press Try again.'
          : 'Come back tomorrow for a new one.'
  } else {
    const pr = p as PracticeState
    title =
      status === 'won'
        ? 'You win'
        : status === 'lost'
          ? `${name} wins`
          : status === 'draw'
            ? 'Draw'
            : turn === 1
              ? 'Your turn'
              : `${name} is thinking`
    note =
      status !== 'play'
        ? 'Start a new game when you’re ready.'
        : pr.gravity
          ? `Turns left: you ${pShifts[1]}, ${name} ${pShifts[2]}.`
          : pr.assisted
            ? 'Assisted game. No streak.'
            : ''
  }

  const lead = isDaily
    ? `Daily #${day + 1}. Force a win in three moves.`
    : `${OPPONENTS[(p as PracticeState).opp].note}.${pGravity ? ' Each side can turn the board once.' : ''}`
  const cpu = (status === 'play' && turn === 2) || status === 'lost' || (isDaily && busy)
  const mine = !isDaily && yours
  const undoDisabled = !(mine && p && p.moves.length >= (p.first === 2 ? 3 : 2))
  const turnDisabled = !(mine && pShifts[1] > 0)
  const newDisabled = isDaily && save.daily.status === 'play' && save.daily.moves.length === 0
  const newLabel = isDaily
    ? save.daily.status === 'failed'
      ? 'Try again'
      : save.daily.status === 'solved'
        ? 'Practice'
        : 'Restart'
    : 'New game'

  const endResult: EndResult | null = !endOpen
    ? null
    : isDaily && save.daily.status === 'solved'
      ? { kind: 'daily', daily: save.daily, stats: save.stats }
      : !isDaily && p && p.status !== 'play'
        ? { kind: 'practice', practice: p, stats: save.stats }
        : null

  const boardStyle = {
    '--w': b.w,
    '--h': b.h,
    ...(spin ? { transition: 'rotate .4s', rotate: spin === 'R' ? '90deg' : '-90deg' } : {}),
  } as CSSProperties

  return (
    <div className="gp df-page">
      <IconSprite />
      <GameHeader actions={headerActions} />
      <main className="df-stage">
        <div className="df-bw">
          <div className={`df-board${yours ? ' yours' : ''}`} style={boardStyle} role="group" aria-label="Drop Four board">
            {Array.from({ length: b.w }, (_, x) => {
              const top = rowOf(b, x)
              const own: string[] = []
              const cells = Array.from({ length: b.h }, (_, y) => {
                const i = y * b.w + x
                const v = b.c[i]
                if (v) own.push(v === 1 ? 'yours' : 'computer')
                const n = fall?.map.get(i)
                const cls =
                  'df-cell' +
                  (v ? ` p${v}` : '') +
                  (y === top ? ' land' : '') +
                  (i === last ? ' last' : '') +
                  (n !== undefined && fall ? ` fall f${fall.seq & 1}` : '') +
                  (line && line.includes(i) ? ' hit' : '')
                return (
                  <span
                    key={i}
                    className={cls}
                    style={n !== undefined ? ({ '--n': n } as CSSProperties) : undefined}
                  />
                )
              })
              return (
                <button
                  key={x}
                  type="button"
                  className={`df-col${tip === x ? ' tip' : ''}`}
                  data-x={x}
                  disabled={!yours || top < 0}
                  aria-label={`Column ${x + 1}, from the bottom: ${own.join(', ') || 'empty'}`}
                  onFocus={() => {
                    colFocusRef.current = x
                  }}
                  onClick={() => move(x)}
                >
                  {cells}
                </button>
              )
            })}
          </div>
        </div>

        <div className="df-panel">
          <h1>Drop Four</h1>
          <p className="df-lead">{lead}</p>
          <div className="df-bar">
            <div className="df-seg" role="group" aria-label="Game mode">
              <button type="button" aria-pressed={activeMode === 'daily'} onClick={() => switchMode('daily')}>
                Daily
              </button>
              <button type="button" aria-pressed={activeMode === 'practice'} onClick={() => switchMode('practice')}>
                Practice
              </button>
            </div>
          </div>
          <div className="df-opts" hidden={isDaily}>
            <div className="df-seg" role="group" aria-label="Opponent">
              {OPPONENT_KEYS.map((k) => (
                <button key={k} type="button" aria-pressed={k === save.opp} onClick={() => pickOpponent(k)}>
                  {OPPONENTS[k].name}
                </button>
              ))}
            </div>
            <div className="df-seg" role="group" aria-label="Rules">
              <button type="button" aria-pressed={!save.gravity} onClick={() => pickGravity(false)}>
                Classic
              </button>
              <button type="button" aria-pressed={save.gravity} onClick={() => pickGravity(true)}>
                Gravity Shift
              </button>
            </div>
          </div>
          <div className={`df-turn${isDaily ? ' daily' : ''}`}>
            <i className={`df-disc${cpu ? ' cpu' : ''}`} />
            <div>
              <b>{title}</b>
              <small>{note}</small>
            </div>
          </div>
          <div className="df-tools">
            <button type="button" className="df-tool" hidden={isDaily} disabled={undoDisabled} onClick={undoMove}>
              <Icon name="undo" />
              Undo
            </button>
            <button type="button" className="df-tool" disabled={!yours} onClick={doHint}>
              <Icon name="hint" />
              Hint
            </button>
            <button
              type="button"
              className="df-tool"
              hidden={isDaily || !pGravity}
              disabled={turnDisabled}
              onClick={() => move('L')}
            >
              <Icon name="left" />
              Turn left
            </button>
            <button
              type="button"
              className="df-tool"
              hidden={isDaily || !pGravity}
              disabled={turnDisabled}
              onClick={() => move('R')}
            >
              <Icon name="right" />
              Turn right
            </button>
            <button type="button" className="df-tool" disabled={newDisabled} onClick={newBtn}>
              <Icon name="plus" />
              <span>{newLabel}</span>
            </button>
          </div>
          <div className="df-legend" aria-hidden="true">
            <span>
              <i className="df-disc" />
              You
            </span>
            <span>
              <i className="df-disc cpu" />
              Computer
            </span>
          </div>
        </div>
      </main>

      <p className="sr" role="status" aria-live="polite">
        {msg}
      </p>
      <div className={`toast df-toast${toast ? ' on' : ''}`} aria-hidden="true">
        {toast ?? ''}
      </div>

      <StatsDialog open={panel === 'stats'} onClose={() => setPanel(null)} stats={save.stats} today={day} />
      <HelpDialog open={panel === 'help'} onClose={() => setPanel(null)} />
      <EndDialog
        open={endOpen && endResult !== null}
        onClose={closeEnd}
        result={endResult}
        share={shareState}
        onShare={() => share()}
        onPlayPractice={playPracticeFromEnd}
        onPlayAgain={playAgainFromEnd}
      />
      <ShareModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </div>
  )
}
