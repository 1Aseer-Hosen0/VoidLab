'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { GameHeader } from './game-header'
import { Icon, IconSprite } from '@/components/shared/icons'
import { HelpDialog, SettingsDialog, StatsDialog, StatsView } from './wordle-panels'
import { ShareModal } from '@/components/share/share-modal'
import type { SharePayload } from '@/components/share/share-card'
import { recordResult } from '@/lib/stats/service'
import {
  MAX_HINTS,
  TRIES,
  WORD_LENGTH,
  answerFor,
  blankStats,
  dayNum,
  evaluate,
  hint,
  keyStates,
  liveStreak,
  loadSave,
  newGame,
  randomAnswer,
  record,
  shareText,
  submit,
  type GameMode,
  type LetterState,
  type WordleSave,
  type WordleState,
} from '@/games/engines/wordle-engine'
import './game.css'
import './wordle.css'

const KEY = 'voidlab:wordle'
const WINS = ['Genius', 'Magnificent', 'Impressive', 'Splendid', 'Great', 'Phew'] as const
const NAMES: Record<LetterState, string> = {
  c: 'correct',
  p: 'in the word, wrong place',
  a: 'not in the word',
}
const KROWS = ['qwertyuiop', 'asdfghjkl', '|zxcvbnm<'] as const
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

type Dialog = 'help' | 'stats' | 'set' | null

const withGame = (save: WordleSave, mode: GameMode, state: WordleState): WordleSave =>
  mode === 'daily' ? { ...save, daily: state } : { ...save, practice: state }

export function WordleGame() {
  const [save, setSave] = useState<WordleSave | null>(null)
  const [mode, setMode] = useState<GameMode>('daily')
  const [cur, setCur] = useState('')
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [announce, setAnnounce] = useState('')
  const [statTab, setStatTab] = useState<GameMode>('daily')
  const [dialog, setDialog] = useState<Dialog>(null)
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null)
  const [today, setToday] = useState(0)
  const [popAt, setPopAt] = useState(-1)
  const [revealRow, setRevealRow] = useState(-1)
  const [winRow, setWinRow] = useState(-1)
  const [shake, setShake] = useState<{ row: number; id: number } | null>(null)

  const saveRef = useRef<WordleSave | null>(null)
  const modeRef = useRef<GameMode>('daily')
  const curRef = useRef('')
  const busyRef = useRef(false)
  const todayRef = useRef(0)
  const mounted = useRef(true)
  const dialogPointer = useRef(false)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const shakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const revealTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const commit = (next: WordleSave) => {
    saveRef.current = next
    setSave(next)
  }
  const persist = (next: WordleSave) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {}
  }
  const setBusyValue = (v: boolean) => {
    busyRef.current = v
    setBusy(v)
  }
  const setCurValue = (v: string) => {
    curRef.current = v
    setCur(v)
  }
  const showToast = (msg: string, ms = 1800) => {
    setToast(msg)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => {
      if (mounted.current) setToast('')
    }, ms)
  }

  useEffect(() => {
    mounted.current = true
    const day = dayNum(new Date())
    todayRef.current = day
    setToday(day)
    let raw: string | null = null
    try {
      raw = localStorage.getItem(KEY)
    } catch {}
    const loaded = loadSave(raw, day)
    if (!loaded.seen) {
      loaded.seen = true
      persist(loaded)
      setDialog('help')
    }
    commit(loaded)
    return () => {
      mounted.current = false
      if (toastTimer.current) clearTimeout(toastTimer.current)
      if (shakeTimer.current) clearTimeout(shakeTimer.current)
      if (revealTimer.current) clearTimeout(revealTimer.current)
    }
    // Load once on mount. Later actions persist explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const id = setInterval(() => {
      const now = dayNum(new Date())
      if (now === todayRef.current) return
      const s = saveRef.current
      if (!s || busyRef.current) return
      const d = s.daily
      if (!d || d.day === now || (d.status === 'play' && d.guesses.length > 0)) return
      todayRef.current = now
      setToday(now)
      const next: WordleSave = { ...s, daily: newGame(answerFor(now), 'daily', now) }
      persist(next)
      commit(next)
      if (modeRef.current === 'daily') {
        setCurValue('')
        setRevealRow(-1)
        setWinRow(-1)
        setShake(null)
        setPopAt(-1)
        setAnnounce('')
      }
    }, 30_000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const switchMode = (m: GameMode) => {
    if (busyRef.current || m === modeRef.current) return
    const s = saveRef.current
    if (!s) return
    if (m === 'practice' && !s.practice) {
      const next: WordleSave = { ...s, practice: newGame(randomAnswer(), 'practice') }
      persist(next)
      commit(next)
    }
    modeRef.current = m
    setMode(m)
    setStatTab(m)
    setCurValue('')
    setRevealRow(-1)
    setWinRow(-1)
    setShake(null)
    setPopAt(-1)
    setAnnounce('')
  }

  const shakeCurrentRow = (row: number) => {
    setShake(null)
    if (shakeTimer.current) clearTimeout(shakeTimer.current)
    window.requestAnimationFrame(() => {
      if (!mounted.current) return
      setShake({ row, id: Date.now() })
      shakeTimer.current = setTimeout(() => {
        if (mounted.current) setShake(null)
      }, 500)
    })
  }

  const typeLetter = (letter: string) => {
    const game = saveRef.current?.[modeRef.current]
    if (busyRef.current || !game || game.status !== 'play' || curRef.current.length >= WORD_LENGTH) return
    if (!/^[a-z]$/.test(letter)) return
    const next = curRef.current + letter
    setCurValue(next)
    setPopAt(next.length - 1)
  }

  const back = () => {
    const game = saveRef.current?.[modeRef.current]
    if (busyRef.current || !game || game.status !== 'play' || !curRef.current) return
    setCurValue(curRef.current.slice(0, -1))
    setPopAt(-1)
  }

  const finish = async (state: WordleState, row: number) => {
    const s = saveRef.current
    if (!s) return
    const m = state.mode
    const won = state.status === 'won'
    const tries = state.guesses.length
    const updated = record(s.stats[m], { won, tries, day: state.day, daily: m === 'daily' })
    const stats = m === 'daily' ? { ...s.stats, daily: updated } : { ...s.stats, practice: updated }
    const next: WordleSave = {
      ...s,
      stats,
      last: won ? { mode: m, tries } : null,
    }
    persist(next)
    commit(next)
    recordResult({
      gameId: 'wordle',
      mode: m,
      outcome: won ? 'win' : 'loss',
      details: { tries, ...(m === 'daily' ? { day: state.day } : {}) },
    })
    if (revealTimer.current) clearTimeout(revealTimer.current)
    setRevealRow(-1)
    if (won) {
      setWinRow(row)
      showToast(WINS[tries - 1], 2000)
      await sleep(reduced() ? 0 : 900)
    } else {
      showToast(state.answer.toUpperCase(), 4000)
    }
  }

  const enter = async () => {
    const s = saveRef.current
    const m = modeRef.current
    const game = s?.[m]
    if (busyRef.current || !s || !game || game.status !== 'play') return
    const guess = curRef.current
    const r = submit(game, guess, { hard: s.hard })
    if (r.error) {
      shakeCurrentRow(game.guesses.length)
      showToast(r.error)
      return
    }
    const next = withGame(s, m, r.state)
    persist(next)
    commit(next)
    setCurValue('')
    setPopAt(-1)
    const row = r.state.guesses.length - 1
    setBusyValue(true)
    setRevealRow(row)
    if (revealTimer.current) clearTimeout(revealTimer.current)
    revealTimer.current = setTimeout(() => {
      if (mounted.current) setRevealRow(-1)
    }, reduced() ? 0 : 1600)
    const ev = evaluate(guess, r.state.answer)
    const count = ev.reduce(
      (a, x) => {
        a[x] += 1
        return a
      },
      { c: 0, p: 0, a: 0 },
    )
    setAnnounce(
      `Guess ${row + 1}: ${guess.toUpperCase()}. ${count.c} correct, ${count.p} in the word, ${count.a} absent.`,
    )
    await sleep(reduced() ? 0 : 1600)
    if (!mounted.current) return
    if (r.state.status !== 'play') await finish(r.state, row)
    if (!mounted.current) return
    setBusyValue(false)
  }

  const doHint = () => {
    const s = saveRef.current
    const m = modeRef.current
    const game = s?.[m]
    if (busyRef.current || !s || !game || game.status !== 'play') return
    const nextGame = hint(game)
    if (nextGame === game) {
      showToast('No more hints for this word')
      return
    }
    const next = withGame(s, m, nextGame)
    persist(next)
    commit(next)
    const h = nextGame.hints[nextGame.hints.length - 1]
    showToast(h.t === 'has' ? `The word contains ${h.l.toUpperCase()}` : `Letter ${h.i + 1} is ${h.l.toUpperCase()}`)
  }

  const share = () => {
    const s = saveRef.current
    const m = modeRef.current
    const game = s?.[m]
    if (!s || !game) return
    const won = game.status === 'won'
    const streak = liveStreak(s.stats[m], todayRef.current, m === 'daily')
    const modeLabel = m === 'daily' ? `Daily #${(game.day ?? todayRef.current) + 1}` : 'Practice'
    setSharePayload({
      slug: 'wordle',
      gameName: 'Wordle',
      modeLabel: s.hard ? `${modeLabel} · Hard` : modeLabel,
      headline: won ? (WINS[game.guesses.length - 1] ?? 'Solved') : 'Out of tries',
      heroValue: won ? `${game.guesses.length}/6` : 'X/6',
      heroLabel: won ? (game.guesses.length === 1 ? 'Guess used' : 'Guesses used') : 'Six tries completed',
      badge: s.hard ? 'Hard mode' : streak >= 2 ? `${streak} day streak` : undefined,
      stats: [
        { label: 'Guesses', value: won ? `${game.guesses.length}/6` : 'X/6', accent: won },
        { label: 'Hints', value: String(game.hints.length) },
        { label: m === 'daily' ? 'Day streak' : 'Win streak', value: String(streak) },
      ],
      visual: { kind: 'wordle', rows: game.guesses.map((g) => evaluate(g, game.answer)) },
      text: shareText(game, s.hard),
    })
  }

  const playAgain = () => {
    const s = saveRef.current
    if (!s || busyRef.current) return
    const next: WordleSave = { ...s, practice: newGame(randomAnswer(), 'practice') }
    persist(next)
    commit(next)
    setCurValue('')
    setRevealRow(-1)
    setWinRow(-1)
    setShake(null)
    setPopAt(-1)
    setAnnounce('')
  }

  const toggleHard = () => {
    const s = saveRef.current
    if (!s || busyRef.current) return
    const game = s[modeRef.current]
    if (!s.hard && game && game.status === 'play' && game.guesses.length > 0) {
      showToast('Hard mode can only be turned on at the start of a game')
      return
    }
    const next: WordleSave = { ...s, hard: !s.hard }
    persist(next)
    commit(next)
  }

  const resetStats = () => {
    const s = saveRef.current
    if (!s) return
    const next: WordleSave = {
      ...s,
      stats: { daily: blankStats(), practice: blankStats() },
      last: null,
    }
    persist(next)
    commit(next)
    showToast('Statistics reset')
  }

  const openDialog = (d: Exclude<Dialog, null>, pointer: boolean) => {
    dialogPointer.current = pointer
    setDialog(d)
  }

  const openStats = (pointer = false) => {
    dialogPointer.current = pointer
    setStatTab(modeRef.current)
    setDialog('stats')
  }

  const handlers = useRef({ typeLetter, back, enter, share })
  handlers.current = { typeLetter, back, enter, share }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (document.querySelector('dialog[open]')) return
      const target = e.target
      if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) {
        return
      }
      const h = handlers.current
      if (e.key === 'Enter') {
        if (document.activeElement instanceof HTMLButtonElement) return
        e.preventDefault()
        void h.enter()
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        h.back()
      } else if (/^[a-z]$/i.test(e.key)) {
        h.typeLetter(e.key.toLowerCase())
      }
    }
    // Pointer clicks release focus so a later Enter submits a guess rather than re-clicking the last button.
    const onClick = (e: MouseEvent) => {
      if (!e.detail || !(e.target instanceof Element)) return
      const b = e.target.closest('button')
      if (b && !b.closest('dialog')) b.blur()
    }
    addEventListener('keydown', onKey)
    document.addEventListener('click', onClick)
    return () => {
      removeEventListener('keydown', onKey)
      document.removeEventListener('click', onClick)
    }
  }, [])

  const st = save ? save[mode] : null
  if (!save || !st) {
    return (
      <div className="gp wl-page">
        <IconSprite />
        <GameHeader />
        <main className="wl" />
      </div>
    )
  }

  const stats = save.stats[statTab]
  const over = st.status !== 'play'
  const left = MAX_HINTS - st.hints.length
  const keys = keyStates(revealRow >= 0 ? { ...st, guesses: st.guesses.slice(0, revealRow) } : st)
  const modalOpen = dialog !== null
  const sub =
    st.mode === 'daily'
      ? `Daily puzzle #${(st.day ?? today) + 1}. Streak ${liveStreak(save.stats.daily, today, true)}.`
      : `Practice. Streak ${save.stats.practice.streak}.`

  const rows = []
  for (let r = 0; r < TRIES; r++) {
    if (r < st.guesses.length) {
      const guess = st.guesses[r]
      const ev = evaluate(guess, st.answer)
      rows.push(
        <div key={r} className={`wl-row${shake?.row === r ? ' shake' : ''}`} role="group" aria-label={`Guess ${r + 1}`}>
          {ev.map((state, i) => (
            <div
              key={i}
              className={`wl-t ${state}${r === revealRow ? ' rev' : ''}${r === winRow ? ' win' : ''}`}
              style={{ '--d': `${i * 0.3}s` } as CSSProperties}
              role="img"
              aria-label={`${guess[i].toUpperCase()}, ${NAMES[state]}`}
            >
              {guess[i]}
            </div>
          ))}
        </div>,
      )
    } else if (r === st.guesses.length && st.status === 'play') {
      rows.push(
        <div key={r} className={`wl-row${shake?.row === r ? ' shake' : ''}`} role="group" aria-label={`Guess ${r + 1}`}>
          {Array.from({ length: WORD_LENGTH }, (_, i) => {
            const letter = cur[i]
            if (letter) {
              return (
                <div key={i} className={`wl-t f${i === popAt ? ' pop' : ''}`} role="img" aria-label={letter.toUpperCase()}>
                  {letter}
                </div>
              )
            }
            const ghost = st.hints.find((h) => h.t === 'pos' && h.i === i)
            if (ghost) {
              return (
                <div key={i} className="wl-t ghost" role="img" aria-label={`Hint: ${ghost.l.toUpperCase()}`}>
                  {ghost.l}
                </div>
              )
            }
            return <div key={i} className="wl-t" aria-hidden="true" />
          })}
        </div>,
      )
    } else {
      rows.push(
        <div key={r} className="wl-row" aria-hidden="true">
          {Array.from({ length: WORD_LENGTH }, (_, i) => (
            <div key={i} className="wl-t" />
          ))}
        </div>,
      )
    }
  }

  return (
    <div className={`gp wl-page${modalOpen ? ' wl-lock' : ''}`}>
      <IconSprite />
      <GameHeader />
      <main className="wl">
        <div className="wl-wrap">
          <section className="wl-play">
            <div className="wl-bar">
              <div>
                <h1>Wordle</h1>
                <p className="wl-sub">{sub}</p>
              </div>
              <div className="wl-tools">
                <div className="wl-seg" role="group" aria-label="Game mode">
                  <button
                    type="button"
                    aria-pressed={mode === 'daily'}
                    disabled={busy}
                    onClick={() => switchMode('daily')}
                  >
                    Daily
                  </button>
                  <button
                    type="button"
                    aria-pressed={mode === 'practice'}
                    disabled={busy}
                    onClick={() => switchMode('practice')}
                  >
                    Practice
                  </button>
                </div>
                <button
                  type="button"
                  className="wl-ic"
                  aria-label={`Hint, ${left} left`}
                  disabled={over || left <= 0 || busy}
                  onClick={doHint}
                >
                  <Icon name="hint" />
                  <b>{left}</b>
                </button>
                <button type="button" className="wl-ic" aria-label="Statistics" onClick={(e) => openStats(e.detail > 0)}>
                  <Icon name="chart" />
                </button>
                <button type="button" className="wl-ic" aria-label="How to play" onClick={(e) => openDialog('help', e.detail > 0)}>
                  <Icon name="help" />
                </button>
                <button type="button" className="wl-ic" aria-label="Settings" onClick={(e) => openDialog('set', e.detail > 0)}>
                  <Icon name="set" />
                </button>
              </div>
            </div>

            <div className="wl-board" role="group" aria-label="Guesses">
              {rows}
            </div>

            <div className="wl-hints">
              {st.hints.map((h, i) => (
                <span className="wl-hc" key={i}>
                  {h.t === 'has' ? (
                    <>
                      Contains <b>{h.l.toUpperCase()}</b>
                    </>
                  ) : (
                    <>
                      Letter {h.i + 1} is <b>{h.l.toUpperCase()}</b>
                    </>
                  )}
                </span>
              ))}
            </div>

            <div className="wl-kb" aria-label="Keyboard" role="group" hidden={over}>
              {KROWS.map((row, ri) => (
                <div className="wl-kr" key={ri}>
                  {[...row].map((k) => {
                    if (k === '|') {
                      return (
                        <button
                          key="enter"
                          type="button"
                          className="wl-k w"
                          onClick={() => void enter()}
                          disabled={busy}
                        >
                          Enter
                        </button>
                      )
                    }
                    if (k === '<') {
                      return (
                        <button
                          key="back"
                          type="button"
                          className="wl-k w"
                          aria-label="Backspace"
                          onClick={back}
                          disabled={busy}
                        >
                          <Icon name="back" />
                        </button>
                      )
                    }
                    const state = keys[k]
                    return (
                      <button
                        key={k}
                        type="button"
                        className={`wl-k${state ? ` ${state}` : ''}`}
                        aria-label={`${k.toUpperCase()}${state ? `, ${NAMES[state]}` : ''}`}
                        onClick={() => typeLetter(k)}
                        disabled={busy}
                      >
                        {k}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>

            {over && (
              <div className="cut wl-end">
                <div className="in">
                  <h2>{st.status === 'won' ? WINS[st.guesses.length - 1] : 'Out of tries'}</h2>
                  <p>
                    {st.status === 'won' ? (
                      <>
                        You solved it in {st.guesses.length} {st.guesses.length === 1 ? 'guess' : 'guesses'}
                        {st.hints.length
                          ? ` with ${st.hints.length} ${st.hints.length === 1 ? 'hint' : 'hints'}`
                          : ''}
                        .
                      </>
                    ) : (
                      <>
                        The word was <b>{st.answer.toUpperCase()}</b>.
                      </>
                    )}
                  </p>
                  <div className="wl-acts">
                    <button type="button" className="btn pri" onClick={() => void share()}>
                      Share result
                    </button>
                    {mode === 'practice' ? (
                      <button type="button" className="btn" onClick={playAgain} disabled={busy}>
                        Play again
                      </button>
                    ) : (
                      <NextPuzzle />
                    )}
                    <button type="button" className="btn" onClick={(e) => openStats(e.detail > 0)}>
                      Statistics
                    </button>
                  </div>
                </div>
              </div>
            )}

            <p className="sr" aria-live="polite" aria-atomic="true">
              {announce}
            </p>
          </section>

          <aside className="cut wl-panel" aria-label="Statistics">
            <div className="in">
              <h2 className="wl-h2">Statistics</h2>
              <StatsView stats={stats} tab={statTab} today={today} last={save.last} onTab={setStatTab} />
            </div>
          </aside>
        </div>
      </main>

      <div className={`wl-toast${toast ? ' on' : ''}`} role="status" aria-live="polite" aria-atomic="true">
        {toast}
      </div>

      <HelpDialog open={dialog === 'help'} onClose={() => setDialog(null)} blurOnClose={dialogPointer.current} />
      <StatsDialog
        open={dialog === 'stats'}
        onClose={() => setDialog(null)}
        blurOnClose={dialogPointer.current}
        stats={stats}
        tab={statTab}
        today={today}
        last={save.last}
        onTab={setStatTab}
      />
      <SettingsDialog
        open={dialog === 'set'}
        onClose={() => setDialog(null)}
        blurOnClose={dialogPointer.current}
        hard={save.hard}
        onToggleHard={toggleHard}
        onReset={resetStats}
      />
      <ShareModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </div>
  )
}

function NextPuzzle() {
  const [ms, setMs] = useState<number | null>(null)

  useEffect(() => {
    const tick = () => {
      const n = new Date()
      const next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1)
      setMs(Math.max(0, next.getTime() - n.getTime()))
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  const pad = (v: number) => String(v).padStart(2, '0')
  let text = '--:--:--'
  if (ms !== null) {
    const h = Math.floor(ms / 3_600_000)
    const m = Math.floor((ms % 3_600_000) / 60_000)
    const s = Math.floor((ms % 60_000) / 1000)
    text = `${pad(h)}:${pad(m)}:${pad(s)}`
  }
  return (
    <span className="wl-next">
      Next puzzle in <b>{text}</b>
    </span>
  )
}
