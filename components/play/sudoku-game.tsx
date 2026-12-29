'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { GameHeader } from './game-header'
import { Icon, IconSprite } from '@/components/shared/icons'
import { EndDialog, HelpDialog, NewGameDialog, SettingsDialog, StatsDialog } from './sudoku-panels'
import { ShareModal } from '@/components/share/share-modal'
import type { SharePayload } from '@/components/share/share-card'
import { recordResult } from '@/lib/stats/service'
import {
  DAILY_LEVELS,
  LEVELS,
  LEVEL_KEYS,
  MAX_HINTS,
  MAX_MISTAKES,
  PEERS,
  UNITS,
  dailySeed,
  dayNum,
  digitDone,
  doneUnits,
  enter,
  erase,
  fmt,
  hint,
  levelLabel,
  liveStreak,
  loadSave,
  newGame,
  note,
  progress,
  randomSeed,
  record,
  restart,
  secondChance,
  shareText,
  undo,
  type GameMode,
  type Level,
  type Prefs,
  type SudokuSave,
  type SudokuState,
} from '@/games/engines/sudoku-engine'
import './game.css'
import './sudoku.css'

const KEY = 'voidlab:sudoku'
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const
type Panel = 'stats' | 'help' | 'set' | null

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
const inProgress = (g: SudokuState | null | undefined): boolean => !!g && g.status === 'play' && g.hist.length > 0
const withGame = (save: SudokuSave, mode: GameMode, state: SudokuState): SudokuSave =>
  mode === 'daily' ? { ...save, daily: state } : { ...save, practice: state }

export function SudokuGame() {
  const [save, setSave] = useState<SudokuSave | null>(null)
  const [mode, setMode] = useState<GameMode>('daily')
  const [sel, setSel] = useState(-1)
  const [noteMode, setNoteMode] = useState(false)
  const [paused, setPaused] = useState(false)
  const [busy, setBusy] = useState(false)
  const [today, setToday] = useState(0)
  const [msg, setMsg] = useState('')
  const [toast, setToast] = useState('')
  const [panel, setPanel] = useState<Panel>(null)
  const [statTab, setStatTab] = useState<GameMode>('daily')
  const [endOpen, setEndOpen] = useState(false)
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null)
  const [newOpen, setNewOpen] = useState(false)
  const [pendingLevel, setPendingLevel] = useState<Level | null>(null)
  const [dontAsk, setDontAsk] = useState(false)
  const [shake, setShake] = useState<{ i: number; id: number } | null>(null)
  const [winWave, setWinWave] = useState(false)

  const saveRef = useRef<SudokuSave | null>(null)
  const modeRef = useRef<GameMode>('daily')
  const selRef = useRef(-1)
  const noteRef = useRef(false)
  const pausedRef = useRef(false)
  const busyRef = useRef(false)
  const kbRef = useRef(false)
  const todayRef = useRef(0)
  const dailyLevelRef = useRef<Level>('master')
  const mounted = useRef(true)
  const boardRef = useRef<HTMLDivElement>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const shakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const commit = (next: SudokuSave) => {
    saveRef.current = next
    setSave(next)
  }

  const persist = (next: SudokuSave) => {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({
          ...next,
          daily: next.daily ? { ...next.daily, hist: next.daily.hist.slice(-30) } : null,
          practice: next.practice ? { ...next.practice, hist: next.practice.hist.slice(-30) } : null,
        }),
      )
    } catch {}
  }

  const setBusyValue = (v: boolean) => {
    busyRef.current = v
    setBusy(v)
  }
  const setPausedValue = (v: boolean) => {
    pausedRef.current = v
    setPaused(v)
  }
  const setNoteValue = (v: boolean) => {
    noteRef.current = v
    setNoteMode(v)
  }
  const setSelValue = (v: number) => {
    selRef.current = v
    setSel(v)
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

  // Banks the outgoing game in this slot (if it still has an unbanked score), then builds the new puzzle.
  const createGame = async (s0: SudokuSave, m: GameMode, level: Level, day: number | null): Promise<SudokuSave> => {
    const old = s0[m]
    const base: SudokuSave = old && !old.banked && old.score > 0 ? { ...s0, total: s0.total + old.score } : s0
    setBusyValue(true)
    await sleep(30)
    if (!mounted.current) return base
    const seed = m === 'daily' ? dailySeed(day ?? 0, level) : randomSeed()
    const game = newGame({ seed, level, mode: m, day: m === 'daily' ? day : null })
    let next: SudokuSave = { ...base, ...(m === 'practice' ? { level } : {}) }
    next = withGame(next, m, game)
    setBusyValue(false)
    persist(next)
    return next
  }

  const finishIfOver = (s: SudokuSave, m: GameMode) => {
    const st = s[m]
    if (!st || st.status === 'play' || st.ended) return
    const won = st.status === 'won'
    const prev = s.stats[m].times[st.level]
    const newBest = won && (prev === undefined || st.secs < prev)
    const pre = s.stats[m]
    const updated = record(pre, { won, level: st.level, secs: st.secs, day: st.day, daily: m === 'daily' })
    const bank = !st.banked && st.score > 0
    const base: SudokuSave = {
      ...s,
      total: s.total + (bank ? st.score : 0),
      stats: { ...s.stats, [m]: updated },
    }
    const next = withGame(base, m, {
      ...st,
      ended: true,
      newBest,
      pre,
      banked: bank ? true : st.banked,
      bankedAmt: bank ? st.score : st.bankedAmt,
    })
    commit(next)
    persist(next)
    recordResult({
      gameId: 'sudoku',
      mode: m,
      outcome: won ? 'win' : 'loss',
      score: bank ? st.score : 0,
      durationMs: Math.round(st.secs * 1000),
      details: {
        level: st.level,
        secs: st.secs,
        points: bank ? st.score : 0,
        ...(m === 'daily' && st.day !== null ? { day: st.day } : {}),
      },
    })
    if (won) setWinWave(true)
    if (endTimer.current) clearTimeout(endTimer.current)
    endTimer.current = setTimeout(
      () => {
        if (mounted.current) setEndOpen(true)
      },
      won ? (reduced() ? 0 : 1100) : reduced() ? 0 : 350,
    )
  }

  const open = async (m: GameMode) => {
    if (busyRef.current) return
    const s0 = saveRef.current
    if (!s0) return
    let s = s0
    if (!s[m] || (m === 'daily' && s.daily && s.daily.day !== todayRef.current)) {
      s = await createGame(
        s,
        m,
        m === 'daily' ? dailyLevelRef.current : s.level,
        m === 'daily' ? todayRef.current : null,
      )
      if (!mounted.current) return
    }
    commit(s)
    modeRef.current = m
    setMode(m)
    setStatTab(m)
    setPausedValue(false)
    setNoteValue(false)
    setSelValue(-1)
    setWinWave(false)
    setShake(null)
    if (endTimer.current) clearTimeout(endTimer.current)
    setEndOpen(false)
    const game = s[m] as SudokuState
    setMsg(
      game.status === 'play'
        ? 'Select a cell, then tap a number.'
        : m === 'daily'
          ? 'Today’s puzzle is done. Come back tomorrow, or try Practice.'
          : 'This game is over. Start a new one.',
    )
  }

  const startNew = async (level: Level) => {
    if (busyRef.current) return
    const s0 = saveRef.current
    if (!s0) return
    if (endTimer.current) clearTimeout(endTimer.current)
    const s = await createGame(s0, 'practice', level, null)
    if (!mounted.current) return
    commit(s)
    modeRef.current = 'practice'
    setMode('practice')
    setSelValue(-1)
    setPausedValue(false)
    setWinWave(false)
    setShake(null)
    setEndOpen(false)
    say('New game. Select a cell, then tap a number.', true)
  }

  const requestNew = (level: Level) => {
    const s = saveRef.current
    const m = modeRef.current
    const st = s?.[m]
    if (!s || !st || busyRef.current) return
    if (m === 'practice' && inProgress(st) && s.prefs.ask) {
      setPendingLevel(level)
      setDontAsk(false)
      setNewOpen(true)
    } else {
      void startNew(level)
    }
  }

  const confirmNew = () => {
    const s = saveRef.current
    const lvl = pendingLevel ?? s?.[modeRef.current]?.level ?? 'easy'
    setNewOpen(false)
    if (!s) return
    if (dontAsk) {
      const next: SudokuSave = { ...s, prefs: { ...s.prefs, ask: false } }
      commit(next)
      persist(next)
    }
    void startNew(lvl)
  }

  const confirmRestart = () => {
    const s = saveRef.current
    const st = s?.practice
    setNewOpen(false)
    if (!s || !st) return
    let base: SudokuSave = s
    if (dontAsk) base = { ...base, prefs: { ...base.prefs, ask: false } }
    if (!st.banked && st.score > 0) base = { ...base, total: base.total + st.score }
    const next: SudokuSave = { ...base, practice: restart(st) }
    commit(next)
    persist(next)
    modeRef.current = 'practice'
    setMode('practice')
    setSelValue(-1)
    setPausedValue(false)
    setWinWave(false)
    setShake(null)
    if (endTimer.current) clearTimeout(endTimer.current)
    setEndOpen(false)
    say('Puzzle restarted.', true, 1500)
  }

  const shakeCell = (i: number) => {
    setShake(null)
    if (shakeTimer.current) clearTimeout(shakeTimer.current)
    window.requestAnimationFrame(() => {
      if (!mounted.current) return
      setShake({ i, id: Date.now() })
      shakeTimer.current = setTimeout(() => {
        if (mounted.current) setShake(null)
      }, 400)
    })
  }

  const input = (d: number) => {
    const s = saveRef.current
    const m = modeRef.current
    const st = s?.[m]
    if (!s || !st || pausedRef.current || busyRef.current || st.status !== 'play') return
    if (selRef.current < 0) {
      say('Select a cell first, then tap a number.', true)
      return
    }
    const i = selRef.current
    if (noteRef.current) {
      const n = note(st, i, d)
      if (n !== st) {
        const next = withGame(s, m, n)
        commit(next)
        persist(next)
      }
      return
    }
    const before = doneUnits(st)
    const r = enter(st, i, d, { auto: s.prefs.auto })
    if (r.result === 'none') return
    const next = withGame(s, m, r.state)
    commit(next)
    persist(next)
    if (r.result === 'wrong') {
      say(`Not ${d}. Mistake ${r.state.mistakes} of ${MAX_MISTAKES}.`, true)
    } else {
      const done = doneUnits(r.state)
        .map((x, k) => (x && !before[k] ? cap(UNITS[k].name) : null))
        .filter((x): x is string => x !== null)
      if (done.length) say(`${done[0]} complete.`, true, 1800)
      else say('')
    }
    if (r.state.status !== 'play') finishIfOver(next, m)
    if (r.result === 'wrong') shakeCell(i)
  }

  const doErase = () => {
    const s = saveRef.current
    const m = modeRef.current
    const st = s?.[m]
    if (!s || !st || pausedRef.current || busyRef.current || selRef.current < 0) return
    const n = erase(st, selRef.current)
    if (n === st) return
    const next = withGame(s, m, n)
    commit(next)
    persist(next)
  }

  const doUndo = () => {
    const s = saveRef.current
    const m = modeRef.current
    const st = s?.[m]
    if (!s || !st || pausedRef.current || busyRef.current) return
    const n = undo(st)
    if (n === st) return
    const next = withGame(s, m, n)
    commit(next)
    persist(next)
  }

  const doHint = () => {
    const s = saveRef.current
    const m = modeRef.current
    const st = s?.[m]
    if (!s || !st || pausedRef.current || busyRef.current || st.status !== 'play') return
    const r = hint(st, selRef.current)
    if (!r) {
      say('No hints left for this game.', true)
      return
    }
    const next = withGame(s, m, r.state)
    commit(next)
    persist(next)
    setSelValue(r.i)
    if (r.state.status !== 'play') finishIfOver(next, m)
    say(`Hint: row ${((r.i / 9) | 0) + 1}, column ${(r.i % 9) + 1} is ${r.d}. ${r.reason}`, true, 6500)
  }

  const toggleNote = () => {
    const st = saveRef.current?.[modeRef.current]
    if (!st || st.status !== 'play') return
    const v = !noteRef.current
    setNoteValue(v)
    say(v ? 'Notes on. Tap numbers to pencil them in.' : 'Notes off.', true, 1500)
  }

  const togglePause = () => {
    const st = saveRef.current?.[modeRef.current]
    if (!st || st.status !== 'play' || busyRef.current) return
    setPausedValue(!pausedRef.current)
  }

  const togglePref = (key: keyof Prefs) => {
    const s = saveRef.current
    if (!s) return
    const next: SudokuSave = { ...s, prefs: { ...s.prefs, [key]: !s.prefs[key] } }
    commit(next)
    persist(next)
  }

  const useSecondChance = () => {
    const s = saveRef.current
    const m = modeRef.current
    const st = s?.[m]
    setEndOpen(false)
    if (!s || !st) return
    let next = s
    if (st.banked && st.bankedAmt !== undefined) next = { ...next, total: next.total - st.bankedAmt }
    if (st.pre) next = { ...next, stats: { ...next.stats, [m]: st.pre } }
    const resumed: SudokuState = { ...secondChance(st), ended: false, banked: false, bankedAmt: undefined, pre: undefined }
    next = withGame(next, m, resumed)
    commit(next)
    persist(next)
    setWinWave(false)
    setShake(null)
    if (endTimer.current) clearTimeout(endTimer.current)
    say('Second chance. One mistake left.', true)
  }

  const share = () => {
    const s = saveRef.current
    const m = modeRef.current
    const st = s?.[m]
    if (!s || !st) return
    const streak = liveStreak(s.stats[m], todayRef.current, m === 'daily')
    const modeLabel =
      m === 'daily' ? `Daily #${(st.day ?? todayRef.current) + 1} · ${LEVELS[st.level].name}` : `Practice · ${LEVELS[st.level].name}`
    setSharePayload({
      slug: 'sudoku',
      gameName: 'Sudoku',
      modeLabel,
      headline: 'Puzzle solved',
      heroValue: fmt(st.secs),
      heroLabel: 'Completion time',
      badge: st.newBest ? 'New best time' : streak >= 2 ? `${streak} streak` : undefined,
      stats: [
        { label: 'Score', value: st.score.toLocaleString('en-US'), accent: true },
        { label: 'Mistakes', value: String(st.mistakes) },
        { label: 'Hints', value: String(st.hints) },
        { label: m === 'daily' ? 'Day streak' : 'Streak', value: String(streak) },
      ],
      text: shareText(st),
    })
  }

  const nextFromEnd = () => {
    const s = saveRef.current
    const m = modeRef.current
    const st = s?.[m]
    setEndOpen(false)
    if (!st) return
    if (m === 'daily') void open('practice')
    else void startNew(st.level)
  }

  const openStats = () => {
    setStatTab(modeRef.current)
    setPanel('stats')
  }

  const newGameButton = () => {
    const s = saveRef.current
    const m = modeRef.current
    const st = s?.[m]
    if (!st || busyRef.current) return
    if (m === 'daily') void open('practice')
    else requestNew(st.level)
  }

  const switchMode = (m: GameMode) => {
    if (m === modeRef.current || busyRef.current) return
    void open(m)
  }

  const selectLevel = (level: Level) => {
    const s = saveRef.current
    const st = s?.[modeRef.current]
    if (!st || modeRef.current !== 'practice' || level === st.level || busyRef.current) return
    requestNew(level)
  }

  const clickCell = (i: number) => {
    if (pausedRef.current) return
    setSelValue(i)
  }

  const tick = () => {
    const s = saveRef.current
    const m = modeRef.current
    const st = s?.[m]
    if (!s || !st || st.status !== 'play' || pausedRef.current || busyRef.current || document.hidden) return
    const nextGame: SudokuState = { ...st, secs: st.secs + 1 }
    const next = withGame(s, m, nextGame)
    commit(next)
    if (nextGame.secs % 5 === 0) persist(next)
  }

  const handlers = useRef({ input, erase: doErase, undo: doUndo, hint: doHint, toggleNote, pause: togglePause, tick })
  handlers.current = { input, erase: doErase, undo: doUndo, hint: doHint, toggleNote, pause: togglePause, tick }

  useEffect(() => {
    mounted.current = true
    const now = new Date()
    const day = dayNum(now)
    todayRef.current = day
    dailyLevelRef.current = DAILY_LEVELS[now.getDay()]
    setToday(day)
    let raw: string | null = null
    try {
      raw = localStorage.getItem(KEY)
    } catch {}
    const loaded = loadSave(raw)
    saveRef.current = loaded
    setSave(loaded)
    void (async () => {
      let s = loaded
      if (!s.daily || s.daily.day !== day) {
        s = await createGame(s, 'daily', dailyLevelRef.current, day)
        if (!mounted.current) return
      }
      commit(s)
      modeRef.current = 'daily'
      setMode('daily')
      setStatTab('daily')
      const game = s.daily as SudokuState
      setMsg(
        game.status === 'play'
          ? 'Select a cell, then tap a number.'
          : 'Today’s puzzle is done. Come back tomorrow, or try Practice.',
      )
      if (!s.seen) {
        const next: SudokuSave = { ...s, seen: true }
        commit(next)
        persist(next)
        setPanel('help')
      }
    })()
    return () => {
      mounted.current = false
      if (toastTimer.current) clearTimeout(toastTimer.current)
      if (shakeTimer.current) clearTimeout(shakeTimer.current)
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
      const h = handlers.current
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        h.undo()
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const k = e.key.length > 1 ? e.key : e.key.toLowerCase()
      kbRef.current = true
      if (/^[1-9]$/.test(k)) h.input(+k)
      else if (k === 'Backspace' || k === 'Delete' || k === '0') {
        e.preventDefault()
        h.erase()
      } else if (k === 'n') h.toggleNote()
      else if (k === 'h') h.hint()
      else if (k === 'u') h.undo()
      else if (k === 'p') h.pause()
      else if (k.startsWith('Arrow')) {
        e.preventDefault()
        if (pausedRef.current) return
        const cur = selRef.current
        if (cur < 0) {
          setSelValue(40)
          return
        }
        const r = (cur / 9) | 0
        const c = cur % 9
        const n =
          k === 'ArrowUp'
            ? r
              ? cur - 9
              : cur
            : k === 'ArrowDown'
              ? r < 8
                ? cur + 9
                : cur
              : k === 'ArrowLeft'
                ? c
                  ? cur - 1
                  : cur
                : c < 8
                  ? cur + 1
                  : cur
        setSelValue(n)
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Keep the keyboard selection visible when moving with arrows, hints or programmatic selection.
  useEffect(() => {
    if (!kbRef.current || sel < 0) return
    boardRef.current?.querySelector<HTMLButtonElement>(`.c[data-i="${sel}"]`)?.focus({ preventScroll: true })
  }, [sel])

  const headerActions = (
    <>
      <button type="button" className="ic sd-new" aria-label="New game" onClick={newGameButton}>
        <Icon name="plus" />
      </button>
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
      <div className="gp sd-page">
        <IconSprite />
        <GameHeader actions={headerActions} />
        <main className="stage" />
      </div>
    )
  }

  const off = st.status !== 'play'
  const hl = save.prefs.hl
  const sv = sel >= 0 ? st.v[sel] : 0
  const peers = sel >= 0 ? PEERS[sel] : null
  const left = MAX_HINTS - st.hints
  const allTime = save.total + (st.banked ? 0 : st.score)
  const overlay = busy ? 'preparing' : paused && st.status === 'play' ? 'paused' : null
  const modalOpen = panel !== null || endOpen || newOpen

  const cells = []
  for (let i = 0; i < 81; i++) {
    const v = st.v[i]
    const given = st.puzzle[i] > 0
    const ok = !!v && v === st.solution[i]
    const bad = !!v && !ok
    const r = (i / 9) | 0
    const c = i % 9
    let k = 'c' + (given ? ' g' : ok ? ' u' : '') + (bad ? ' x' : '')
    if (c % 3 === 2 && c < 8) k += ' br'
    if (r % 3 === 2 && r < 8) k += ' bb'
    if (i === sel) k += ' s'
    else if (hl && sel >= 0) {
      if (sv && v === sv) k += ' m'
      else if (peers?.includes(i)) k += ' p'
    }
    if (shake?.i === i) k += ' sh'
    if (winWave) k += ' w'
    const bits = st.n[i]
    const noteDigits = !v && bits ? DIGITS.filter((d) => (bits >> d) & 1) : []
    const notesLabel = noteDigits.length ? `, notes ${noteDigits.join(' ')}` : ''
    cells.push(
      <button
        key={i}
        type="button"
        className={k}
        data-i={i}
        role="gridcell"
        tabIndex={i === (sel >= 0 ? sel : 40) ? 0 : -1}
        aria-label={`Row ${r + 1}, column ${c + 1}, ${given ? 'given ' : ''}${v ? v : 'empty'}${bad ? ', incorrect' : ''}${notesLabel}`}
        style={winWave ? ({ '--d': `${(r + c) * 45}ms` } as CSSProperties) : undefined}
        onClick={() => clickCell(i)}
      >
        {v ? (
          v
        ) : bits ? (
          <span className="nt" aria-hidden="true">
            {DIGITS.map((d) => (
              <i key={d}>{(bits >> d) & 1 ? d : ''}</i>
            ))}
          </span>
        ) : null}
      </button>,
    )
  }

  return (
    <div className={`gp sd-page${modalOpen ? ' sd-lock' : ''}`}>
      <IconSprite />
      <GameHeader actions={headerActions} />
      <main className="stage">
        <div className="toprow">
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

        <div className="hud">
          <div className="st">
            <small>Score</small>
            <b>{st.score}</b>
          </div>
          <div className="st">
            <small>All time</small>
            <b>
              <Icon name="cup" />
              <span>{allTime.toLocaleString('en-US')}</span>
            </b>
          </div>
          <div className="st">
            <small>Streak</small>
            <b>
              <Icon name="flame" />
              <span>{liveStreak(save.stats[mode], today, mode === 'daily')}</span>
            </b>
          </div>
          <div className="st">
            <small>Progress</small>
            <b>{`${progress(st)}/81`}</b>
          </div>
          <div className={`st${st.mistakes >= 2 ? ' bad' : ''}`}>
            <small>Mistakes</small>
            <b>{`${st.mistakes}/${MAX_MISTAKES}`}</b>
          </div>
          <div className="st">
            <small>Time</small>
            <b data-vl-time>{fmt(st.secs)}</b>
            <button
              type="button"
              className="pz"
              aria-label={paused ? 'Resume' : 'Pause'}
              disabled={st.status !== 'play'}
              onClick={togglePause}
            >
              <Icon name={paused ? 'play' : 'pause'} />
            </button>
          </div>
        </div>

        <p className="msg" role="status" aria-live="polite">
          {msg}
        </p>

        <div className="cut boardf">
          <div
            className="in board"
            ref={boardRef}
            role="grid"
            aria-label="Sudoku board"
            onPointerDown={() => {
              kbRef.current = false
            }}
          >
            {cells}
          </div>
          {overlay === 'preparing' && (
            <div className="ov">
              <h2>Preparing puzzle</h2>
            </div>
          )}
          {overlay === 'paused' && (
            <div className="ov">
              <h2>Paused</h2>
              <p>{`${levelLabel(st)}, ${fmt(st.secs)}`}</p>
              <button type="button" className="btn pri" onClick={togglePause}>
                Resume
              </button>
            </div>
          )}
        </div>

        <div className="tools">
          <button type="button" className="tool" disabled={off || !st.hist.length} onClick={doUndo}>
            <Icon name="undo" />
            Undo
          </button>
          <button type="button" className="tool" disabled={off} onClick={doErase}>
            <Icon name="erase" />
            Erase
          </button>
          <button type="button" className="tool" aria-pressed={noteMode} disabled={off} onClick={toggleNote}>
            <Icon name="pen" />
            Notes<b>{noteMode ? 'On' : 'Off'}</b>
          </button>
          <button
            type="button"
            className="tool hn"
            aria-label={`Hint, ${left} left`}
            disabled={off || left <= 0}
            onClick={doHint}
          >
            <Icon name="hint" />
            Hint<b>{left}</b>
          </button>
        </div>

        <div className="pad" role="group" aria-label="Number pad">
          {DIGITS.map((d) => {
            const done = digitDone(st, d)
            return (
              <button
                key={d}
                type="button"
                className="cut nb"
                disabled={done || off}
                aria-label={done ? `${d}, all placed` : `${d}`}
                onClick={() => input(d)}
              >
                <span className="in">{done ? <Icon name="ok" /> : d}</span>
              </button>
            )
          })}
        </div>

        <button type="button" className="btn pri ng" onClick={newGameButton}>
          {mode === 'daily' ? 'Play practice' : 'New game'}
        </button>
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
        allTime={allTime}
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
        restartVisible={pendingLevel === st.level}
        dontAsk={dontAsk}
        onDontAsk={setDontAsk}
        onConfirm={confirmNew}
        onRestart={confirmRestart}
      />
      <EndDialog
        open={endOpen}
        onClose={() => setEndOpen(false)}
        st={st}
        today={today}
        stats={save.stats[mode]}
        onShare={() => share()}
        onNext={nextFromEnd}
        onSecondChance={useSecondChance}
      />
      <ShareModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </div>
  )
}
