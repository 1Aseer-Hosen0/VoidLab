'use client'

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { GameHeader } from './game-header'
import { Icon, IconSprite } from '@/components/shared/icons'
import { EndDialog, HelpDialog, LevelsDialog, StatsDialog, type EndResult, type ShareState } from './echo-panels'
import { ShareModal } from '@/components/share/share-modal'
import type { SharePayload } from '@/components/share/share-card'
import { recordResult } from '@/lib/stats/service'
import {
  ARROW,
  CAMPAIGN_COUNT,
  MAX_LEVEL_INDEX,
  MAX_LEVEL_NUMBER,
  MAX_TICKS,
  SAVE_KEY,
  dayNum,
  describe,
  echoCountLabel,
  formatNumber,
  freshDaily,
  freshRun,
  getDailyPuzzle,
  getPuzzle,
  loadSave,
  openDoors,
  recordDailyWin,
  shareText,
  simulate,
  stars,
  won,
  type DailyRun,
  type EchoSave,
  type GameMode,
  type Key,
  type Puzzle,
  type Run,
} from '@/games/engines/echo-engine'
import './game.css'
import './echo.css'

interface HintRow {
  keys: string
  who: string
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

const arrowOf = (k: string | undefined): string => (k ? (ARROW[k as Key] ?? '·') : '·')

const PAD_LABEL: Record<Key, string> = {
  U: 'Move up',
  D: 'Move down',
  L: 'Move left',
  R: 'Move right',
  W: 'Wait one step',
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** Returns a copy of the save with one run replaced, keeping daily runs tied to their day. */
function withRun(s: EchoSave, m: GameMode, run: Run): EchoSave {
  if (m !== 'daily') return { ...s, cur: run }
  return { ...s, daily: { ...s.daily, ...run, day: s.daily.day } }
}

export function EchoGame() {
  const [save, setSave] = useState<EchoSave | null>(null)
  const [mode, setMode] = useState<GameMode>('levels')
  const [today, setToday] = useState<number | null>(null)
  const [hintRow, setHintRow] = useState<HintRow | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const [panel, setPanel] = useState<'stats' | 'help' | 'levels' | null>(null)
  const [endOpen, setEndOpen] = useState(false)
  const [shareState, setShareState] = useState<ShareState>('idle')
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null)

  const saveRef = useRef<EchoSave | null>(null)
  const modeRef = useRef<GameMode>('levels')
  const todayRef = useRef(0)
  const mountedRef = useRef(true)
  const pointerFrom = useRef<[number, number] | null>(null)
  const tlRef = useRef<HTMLDivElement>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const shareTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const handlers = useRef({
    press: (_k: Key) => {},
    record: () => {},
    undo: () => {},
    restart: () => {},
    clearAll: () => {},
    hint: () => {},
  })

  const store = (next: EchoSave) => {
    saveRef.current = next
    setSave(next)
  }

  const persist = (next: EchoSave) => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(next))
    } catch {}
  }

  const commit = (next: EchoSave) => {
    store(next)
    persist(next)
  }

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
  const say = (text: string, show = false, ms = 3200) => {
    setMsg(text)
    if (!show) return
    setToast(text)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => {
      toastTimer.current = null
      if (mountedRef.current) setToast(null)
    }, ms)
  }

  function puzzleFor(m: GameMode, s: EchoSave): Puzzle {
    return m === 'daily' ? getDailyPuzzle(todayRef.current) : getPuzzle(s.level)
  }

  function runFor(m: GameMode, s: EchoSave): Run {
    return m === 'daily' ? s.daily : s.cur
  }

  function finish() {
    const s = saveRef.current
    if (!s) return
    const m = modeRef.current
    const L = puzzleFor(m, s)
    const run = runFor(m, s)
    if (run.done) return
    const n = stars(L, run.live.length, run.hinted > 0)
    let next: EchoSave
    let doneRun: Run
    if (m === 'daily') {
      const day = todayRef.current
      const daily: DailyRun = { ...s.daily, day, done: true, stars: n }
      doneRun = daily
      next = { ...s, daily, stats: recordDailyWin(s.stats, day) }
    } else {
      const cur: Run = { ...s.cur, done: true }
      doneRun = cur
      next = { ...s, cur, stars: { ...s.stars, [String(s.level)]: Math.max(s.stars[String(s.level)] ?? 0, n) } }
    }
    commit(next)
    if (m === 'daily') {
      recordResult({
        gameId: 'echo',
        mode: 'daily',
        outcome: 'win',
        details: { day: todayRef.current, stars: n },
      })
    } else {
      const levelIndex = s.level
      recordResult({
        gameId: 'echo',
        mode: levelIndex < CAMPAIGN_COUNT ? 'campaign' : 'endless',
        outcome: 'win',
        details: { level: levelIndex + 1, stars: n },
      })
    }
    say(`Exit reached. ${n} of 3 stars.`)

    // The dialog waits a beat so the final move is visible. It only opens if this same run is still on screen.
    const tokenMode = m
    const levelId = next.level
    clearEndTimer()
    endTimer.current = setTimeout(
      () => {
        endTimer.current = null
        if (!mountedRef.current) return
        const now = saveRef.current
        if (!now || modeRef.current !== tokenMode) return
        const nowRun = tokenMode === 'daily' ? now.daily : now.cur
        if (nowRun !== doneRun) return
        if (tokenMode === 'levels' && now.level !== levelId) return
        if (tokenMode === 'daily' && now.daily.day !== todayRef.current) return
        resetShare()
        setEndOpen(true)
      },
      reduced() ? 0 : 700,
    )
  }

  function press(k: Key) {
    const s = saveRef.current
    if (!s) return
    const m = modeRef.current
    const L = puzzleFor(m, s)
    const run = runFor(m, s)
    if (run.done) return
    if (run.live.length >= MAX_TICKS) {
      say('Out of steps. Record an echo or restart.', true)
      return
    }
    const live = run.live + k
    const nextRun: Run = { ...run, live }
    commit(withRun(s, m, nextRun))
    if (won(L, run.echoes, live)) {
      finish()
      return
    }
    const pos = simulate(L, run.echoes, live)
    say(describe(L, run.echoes.length, pos, openDoors(L, pos)))
  }

  function record() {
    const s = saveRef.current
    if (!s) return
    const m = modeRef.current
    const L = puzzleFor(m, s)
    const run = runFor(m, s)
    if (run.done) return
    if (!run.live) {
      say('Walk somewhere first, then record.', true)
      return
    }
    if (run.echoes.length >= L.k) {
      say('Every echo is used. Clear echoes to try a new plan.', true)
      return
    }
    const nextRun: Run = { ...run, echoes: [...run.echoes, run.live], live: '' }
    commit(withRun(s, m, nextRun))
    setHintRow(null)
    say(`Echo ${nextRun.echoes.length} recorded. Time rewound.`, true, 1800)
  }

  function undo() {
    const s = saveRef.current
    if (!s) return
    const m = modeRef.current
    const run = runFor(m, s)
    if (run.done) return
    let nextRun: Run
    if (run.live) {
      nextRun = { ...run, live: run.live.slice(0, -1) }
    } else if (run.echoes.length) {
      nextRun = {
        ...run,
        echoes: run.echoes.slice(0, -1),
        live: run.echoes[run.echoes.length - 1],
      }
    } else {
      return
    }
    commit(withRun(s, m, nextRun))
  }

  function restart() {
    const s = saveRef.current
    if (!s) return
    const m = modeRef.current
    const run = runFor(m, s)
    commit(withRun(s, m, { ...run, live: '', done: false }))
  }

  function clearAll() {
    const s = saveRef.current
    if (!s) return
    const m = modeRef.current
    const run = runFor(m, s)
    commit(withRun(s, m, { ...run, echoes: [], live: '', done: false }))
    setHintRow(null)
  }

  function hint() {
    const s = saveRef.current
    if (!s) return
    const m = modeRef.current
    const L = puzzleFor(m, s)
    const run = runFor(m, s)
    if (run.done || run.hinted > L.k) return
    const i = Math.min(run.echoes.length, L.k)
    const keys = L.sol[i]
    const who = i < L.k ? `Echo ${i + 1}` : 'You'
    commit(withRun(s, m, { ...run, hinted: run.hinted + 1 }))
    setHintRow({ keys, who })
    const arrows = [...keys].map((k) => arrowOf(k)).join(' ')
    say(`${who} can press: ${arrows}${i < L.k ? '. Then record.' : ''}`, true, 7000)
  }

  function goLevel(index: number) {
    const s = saveRef.current
    if (!s || !Number.isFinite(index)) return
    const i = Math.max(0, Math.min(MAX_LEVEL_INDEX, Math.trunc(index)))
    clearEndTimer()
    resetShare()
    setEndOpen(false)
    setHintRow(null)
    let next: EchoSave = { ...s, mode: 'levels' }
    if (i !== s.level) next = { ...next, level: i, cur: freshRun() }
    modeRef.current = 'levels'
    setMode('levels')
    commit(next)
  }

  function switchMode(m: GameMode) {
    if (m === modeRef.current) return
    const s = saveRef.current
    if (!s) return
    clearEndTimer()
    resetShare()
    setEndOpen(false)
    setHintRow(null)
    modeRef.current = m
    setMode(m)
    let next: EchoSave = { ...s, mode: m }
    if (m === 'daily' && s.daily.day !== todayRef.current) next = { ...next, daily: freshDaily(todayRef.current) }
    commit(next)
  }

  function share() {
    const s = saveRef.current
    if (!s) return
    const day = todayRef.current
    if (modeRef.current === 'daily') {
      const par = getDailyPuzzle(day).par
      const earned = s.daily.stars ?? stars(getDailyPuzzle(day), s.daily.live.length, s.daily.hinted > 0)
      const streak = s.stats.streak
      setSharePayload({
        slug: 'echo',
        gameName: 'Echo',
        modeLabel: `Daily #${day + 1}`,
        headline: 'Daily solved',
        heroValue: `${s.daily.live.length} steps`,
        heroLabel: `Par ${par} · ${s.daily.echoes.length} ${s.daily.echoes.length === 1 ? 'echo' : 'echoes'}`,
        badge: earned === 3 ? '3 of 3 stars' : streak >= 2 ? `${streak} day streak` : undefined,
        stats: [
          { label: 'Steps', value: String(s.daily.live.length), accent: s.daily.live.length <= par },
          { label: 'Par', value: String(par) },
          { label: 'Echoes', value: String(s.daily.echoes.length) },
          { label: 'Day streak', value: String(streak) },
        ],
        visual: { kind: 'stars', count: earned, total: 3 },
        text: shareText(day, s.daily, par),
      })
      return
    }
    const lv = s.level
    const puzzle = getPuzzle(lv)
    const earned = stars(puzzle, s.cur.live.length, s.cur.hinted > 0)
    const text = `VoidLab Echo Level ${formatNumber(lv + 1)}\n${earned} of 3 stars: ${s.cur.live.length} steps (par ${puzzle.par}), ${s.cur.echoes.length} ${s.cur.echoes.length === 1 ? 'echo' : 'echoes'}`
    setSharePayload({
      slug: 'echo',
      gameName: 'Echo',
      modeLabel: `Level ${formatNumber(lv + 1)}`,
      headline: 'Level cleared',
      heroValue: `${s.cur.live.length} steps`,
      heroLabel: `Par ${puzzle.par}`,
      badge: earned === 3 ? '3 of 3 stars' : undefined,
      stats: [
        { label: 'Steps', value: String(s.cur.live.length), accent: s.cur.live.length <= puzzle.par },
        { label: 'Par', value: String(puzzle.par) },
        { label: 'Echoes', value: String(s.cur.echoes.length) },
      ],
      visual: { kind: 'stars', count: earned, total: 3 },
      text,
    })
  }

  function closeEnd() {
    setEndOpen(false)
    resetShare()
  }

  function playLevelsFromEnd() {
    setEndOpen(false)
    resetShare()
    switchMode('levels')
  }

  function nextLevel() {
    const s = saveRef.current
    if (!s) return
    setEndOpen(false)
    resetShare()
    goLevel(s.level + 1)
  }

  handlers.current = { press, record, undo, restart, clearAll, hint }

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
    // Store the cleaned save right away so a stale daily run or bad fields never linger in storage.
    persist(s)
    modeRef.current = s.mode
    setMode(s.mode)
    if (!s.seen) {
      commit({ ...s, seen: true })
      setPanel('help')
    }
    return () => {
      mountedRef.current = false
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
      const dir: Record<string, Key> = {
        ArrowUp: 'U',
        w: 'U',
        ArrowDown: 'D',
        s: 'D',
        ArrowLeft: 'L',
        a: 'L',
        ArrowRight: 'R',
        d: 'R',
      }
      if (k === ' ' && document.activeElement?.tagName === 'BUTTON') return
      if (dir[k] || k === ' ') {
        e.preventDefault()
        handlers.current.press(dir[k] || 'W')
      } else if (k === 'e') {
        handlers.current.record()
      } else if (k === 'z' || k === 'Backspace') {
        handlers.current.undo()
      } else if (k === 'r') {
        handlers.current.restart()
      } else if (k === 'c') {
        handlers.current.clearAll()
      } else if (k === 'h') {
        handlers.current.hint()
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  // Pointer clicks should not leave focus on a button, otherwise Space would press it again instead of waiting.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const pb = e.target instanceof Element ? e.target.closest('button') : null
      if (pb && e.detail) setTimeout(() => pb.blur(), 0)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  // Many echoes can make the timeline taller than the space beside the board; keep the newest row in view.
  useEffect(() => {
    const el = tlRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [save, hintRow])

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
      <div className="gp ec-page">
        <IconSprite />
        <GameHeader actions={headerActions} />
        <main className="ec-stage" />
      </div>
    )
  }

  const isDaily = mode === 'daily'
  const L = isDaily ? getDailyPuzzle(today) : getPuzzle(save.level)
  const run: Run = isDaily ? save.daily : save.cur
  const pos = simulate(L, run.echoes, run.live)
  const open = openDoors(L, pos)
  const now = run.live.length
  const off = run.done
  const actorPos = Array.from({ length: L.k + 1 }, (_, i) =>
    i < run.echoes.length ? pos[i] : i === L.k ? pos[run.echoes.length] : L.start,
  )
  const boardLabel = describe(L, run.echoes.length, pos, open)

  const recDisabled = off || !run.live || run.echoes.length >= L.k
  const undoDisabled = off || (!run.live && run.echoes.length === 0)
  const restartDisabled = !run.live && !off
  const clearDisabled = run.echoes.length === 0 && !off
  const hintDisabled = off || run.hinted > L.k

  const leadLabel = echoCountLabel(L.k)
  const lead = isDaily ? `Daily #${today + 1}. ${leadLabel}.` : `${leadLabel} available.`

  const timelineRow = (label: string, keys: string) => {
    const from = Math.max(0, now - 10)
    const len = Math.max(keys.length, now + 1)
    const count = Math.min(18, len - from)
    return (
      <div key={label} className="ec-tr">
        <b>{label}</b>
        {Array.from({ length: count }, (_, n) => {
          const k = from + n
          const cls = k === now ? 'now' : k < now ? 'done' : ''
          return (
            <i key={k} className={cls}>
              {arrowOf(keys[k])}
            </i>
          )
        })}
      </div>
    )
  }

  const boardStyle = { '--w': L.w, '--h': L.h } as CSSProperties

  const onBoardDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    pointerFrom.current = [e.clientX, e.clientY]
  }

  const onBoardUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const from = pointerFrom.current
    if (!from) return
    pointerFrom.current = null
    const dx = e.clientX - from[0]
    const dy = e.clientY - from[1]
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 20) {
      if (Math.abs(dx) > Math.abs(dy)) press(dx > 0 ? 'R' : 'L')
      else press(dy > 0 ? 'D' : 'U')
      return
    }
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>('.t') : null
    if (!target) return
    const i = Number(target.dataset.i)
    if (!Number.isInteger(i)) return
    const s = saveRef.current
    if (!s) return
    const m = modeRef.current
    const P = puzzleFor(m, s)
    const r = runFor(m, s)
    const me = simulate(P, r.echoes, r.live)[r.echoes.length]
    const d = i - me
    if (!d) press('W')
    else if (d === -P.w) press('U')
    else if (d === P.w) press('D')
    else if (d === -1 && me % P.w) press('L')
    else if (d === 1 && i % P.w) press('R')
  }

  const earnedNow = run.done ? stars(L, run.live.length, run.hinted > 0) : 0
  const endResult: EndResult | null =
    !endOpen || !run.done
      ? null
      : isDaily
        ? { kind: 'daily', daily: save.daily, par: L.par, earned: save.daily.stars ?? earnedNow }
        : { kind: 'levels', level: save.level, run: save.cur, par: L.par, earned: earnedNow }

  return (
    <div className="gp ec-page">
      <IconSprite />
      <GameHeader actions={headerActions} />
      <main className="ec-stage">
        <div className="ec-bw">
          <div
            className="ec-board"
            style={boardStyle}
            role="img"
            aria-label={boardLabel}
            onPointerDown={onBoardDown}
            onPointerUp={onBoardUp}
            onPointerCancel={() => {
              pointerFrom.current = null
            }}
          >
            {L.c.map((ch, i) => {
              const isPlate = ch >= 'a' && ch <= 'd'
              const isDoor = ch >= 'A' && ch <= 'D'
              const cls =
                't' +
                (ch === '#'
                  ? ' wall'
                  : isPlate
                    ? ` plate${pos.includes(i) ? ' held' : ''}`
                    : isDoor
                      ? ` door${open.includes(ch) ? ' open' : ''}`
                      : '') +
                (i === L.exit ? ' exit' : '')
              return (
                <span
                  key={`t${i}`}
                  className={cls}
                  data-i={i}
                  data-l={isDoor ? ch : undefined}
                  data-g={isPlate || isDoor ? ch.toLowerCase() : undefined}
                >
                  {isPlate ? ch.toUpperCase() : ''}
                </span>
              )
            })}
            {actorPos.map((p, i) => {
              const echo = i < L.k
              const hidden = echo && i >= run.echoes.length
              const x = ((p % L.w) * 100) / L.w
              const y = (Math.floor(p / L.w) * 100) / L.h
              const style: CSSProperties = {
                left: `${x}%`,
                top: `${y}%`,
                translate: echo ? `${(i ? 1 : -1) * 10}% -10%` : '0',
              }
              return (
                <span key={`a${i}`} className={`a ${echo ? 'ec' : 'you'}`} data-a={i} hidden={hidden} style={style}>
                  <i>{echo ? i + 1 : ''}</i>
                </span>
              )
            })}
          </div>
        </div>

        <div className="ec-panel">
          <h1>Echo</h1>
          <p className="ec-lead">{lead}</p>

          <div className="ec-bar">
            <div className="ec-seg" role="group" aria-label="Game mode">
              <button type="button" aria-pressed={isDaily} onClick={() => switchMode('daily')}>
                Daily
              </button>
              <button type="button" aria-pressed={!isDaily} onClick={() => switchMode('levels')}>
                Levels
              </button>
            </div>
          </div>

          <div className="ec-lv" hidden={isDaily}>
            <button
              type="button"
              aria-label="Previous level"
              disabled={save.level <= 0}
              onClick={() => goLevel(save.level - 1)}
            >
              ‹
            </button>
            <button type="button" className="ec-all" aria-haspopup="dialog" onClick={() => setPanel('levels')}>
              Level {formatNumber(save.level + 1)} of {formatNumber(MAX_LEVEL_NUMBER)}
            </button>
            <button
              type="button"
              aria-label="Next level"
              disabled={save.level >= MAX_LEVEL_INDEX}
              onClick={() => goLevel(save.level + 1)}
            >
              ›
            </button>
          </div>

          <div className="ec-stats">
            <div className="ec-st">
              <small>Steps</small>
              <b>{run.live.length}</b>
            </div>
            <div className="ec-st">
              <small>Par</small>
              <b>{L.par}</b>
            </div>
            <div className="ec-st">
              <small>Echoes</small>
              <b>
                {run.echoes.length}/{L.k}
              </b>
            </div>
          </div>

          <div className="ec-tl" ref={tlRef} aria-label="Recorded presses">
            {run.echoes.map((keys, i) => timelineRow(`Echo ${i + 1}`, keys))}
            {timelineRow('You', run.live)}
            {hintRow && (
              <div className="ec-tr hint">
                <b>Try</b>
                {[...hintRow.keys].slice(0, 18).map((k, i) => (
                  <i key={i}>{arrowOf(k)}</i>
                ))}
              </div>
            )}
          </div>

          <div className="ec-ctl">
            <div className="ec-dpad" role="group" aria-label="Move">
              <span />
              <button type="button" data-k="U" aria-label={PAD_LABEL.U} disabled={off} onClick={() => press('U')}>
                ↑
              </button>
              <span />
              <button type="button" data-k="L" aria-label={PAD_LABEL.L} disabled={off} onClick={() => press('L')}>
                ←
              </button>
              <button type="button" data-k="W" aria-label={PAD_LABEL.W} disabled={off} onClick={() => press('W')}>
                •
              </button>
              <button type="button" data-k="R" aria-label={PAD_LABEL.R} disabled={off} onClick={() => press('R')}>
                →
              </button>
              <span />
              <button type="button" data-k="D" aria-label={PAD_LABEL.D} disabled={off} onClick={() => press('D')}>
                ↓
              </button>
              <span />
            </div>
            <div className="ec-acts2">
              <button type="button" className="btn pri" disabled={recDisabled} onClick={record}>
                Record echo
              </button>
              <button type="button" className="btn" disabled={undoDisabled} onClick={undo}>
                Undo
              </button>
              <button type="button" className="btn" disabled={restartDisabled} onClick={restart}>
                Restart
              </button>
              <button type="button" className="btn" disabled={clearDisabled} onClick={clearAll}>
                Clear echoes
              </button>
              <button type="button" className="btn" disabled={hintDisabled} onClick={hint}>
                Hint
              </button>
            </div>
          </div>
        </div>
      </main>

      <p className="sr" role="status" aria-live="polite">
        {msg}
      </p>
      <div className={`toast ec-toast${toast ? ' on' : ''}`} aria-hidden="true">
        {toast ?? ''}
      </div>

      <StatsDialog
        open={panel === 'stats'}
        onClose={() => setPanel(null)}
        stats={save.stats}
        stars={save.stars}
        today={today}
      />
      <HelpDialog open={panel === 'help'} onClose={() => setPanel(null)} />
      <LevelsDialog
        open={panel === 'levels'}
        level={save.level}
        stars={save.stars}
        onClose={() => setPanel(null)}
        onPick={(i) => {
          setPanel(null)
          goLevel(i)
        }}
      />
      <EndDialog
        open={endOpen && endResult !== null}
        onClose={closeEnd}
        result={endResult}
        share={shareState}
        onShare={() => share()}
        onNextLevel={nextLevel}
        onPlayLevels={playLevelsFromEnd}
      />
      <ShareModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </div>
  )
}
