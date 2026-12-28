'use client'

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { GameHeader } from './game-header'
import { ShareModal } from '@/components/share/share-modal'
import type { SharePayload } from '@/components/share/share-card'
import { recordResult } from '@/lib/stats/service'
import { newRun, showMs, submit, type Cell, type NumberState } from '@/games/engines/number-memory-engine'
import './game.css'

const KEY = 'voidlab:number-memory'
type Mode = 'ready' | 'show' | 'input' | 'right' | 'over'

interface Outcome {
  expected: string
  cells?: Cell[]
  msg: string
}

const digitsVar = (n: string) => ({ '--n': n.length }) as CSSProperties

export function NumberMemoryGame() {
  const [mode, setMode] = useState<Mode>('ready')
  const [st, setSt] = useState<NumberState | null>(null)
  const [best, setBest] = useState(0)
  const [newBest, setNewBest] = useState(false)
  const [answer, setAnswer] = useState('')
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [flash, setFlash] = useState<'ok' | 'no' | null>(null)
  const [showKey, setShowKey] = useState(0)
  const [live, setLive] = useState('')
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const againRef = useRef<HTMLButtonElement>(null)
  const modeRef = useRef<Mode>('ready')
  const stRef = useRef<NumberState | null>(null)
  const bestRef = useRef(0)
  const startBestRef = useRef(0)
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    try {
      const b = +JSON.parse(localStorage.getItem(KEY) || '{}').best || 0
      bestRef.current = b
      setBest(b)
    } catch {}
    return () => clearTimeout(timerRef.current)
  }, [])

  useEffect(() => {
    if (!flash) return
    const t = setTimeout(() => setFlash(null), 400)
    return () => clearTimeout(t)
  }, [flash])

  useEffect(() => {
    if (mode === 'input') inputRef.current?.focus()
    else if (mode === 'right') nextRef.current?.focus()
    else if (mode === 'over') againRef.current?.focus()
  }, [mode])

  const go = (m: Mode) => {
    modeRef.current = m
    setMode(m)
  }

  const showNumber = (run: NumberState) => {
    const ms = showMs(run.level)
    go('show')
    setShowKey((k) => k + 1)
    setLive(`Level ${run.level}. Number: ${[...run.number].join(' ')}.`)
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      setAnswer('')
      go('input')
      setLive('Type the number.')
    }, ms)
  }

  const start = () => {
    const run = newRun()
    stRef.current = run
    setSt(run)
    startBestRef.current = bestRef.current
    setNewBest(false)
    showNumber(run)
  }

  const next = () => {
    if (stRef.current) showNumber(stRef.current)
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    const cur = stRef.current
    if (modeRef.current !== 'input' || !cur) return
    const r = submit(cur, answer)
    if (r.invalid) return
    stRef.current = r.state
    setSt(r.state)
    if (r.correct) {
      if (r.state.score > bestRef.current) {
        bestRef.current = r.state.score
        setBest(r.state.score)
        try {
          localStorage.setItem(KEY, JSON.stringify({ best: r.state.score }))
        } catch {}
      }
      setFlash('ok')
      setOutcome({
        expected: r.expected,
        msg: `Level ${r.state.score} cleared. Next number has ${r.state.level} digits.`,
      })
      go('right')
      setLive(`Correct. Level ${r.state.score} cleared.`)
    } else {
      const ok = r.cells.filter((c) => c.k === 'ok').length
      const cleared = r.state.score ? `You cleared level ${r.state.score}.` : 'No level cleared this time.'
      setFlash('no')
      setOutcome({
        expected: r.expected,
        cells: r.cells,
        msg: `${ok} of ${r.expected.length} digits matched. ${cleared}`,
      })
      setNewBest(r.state.score > startBestRef.current)
      go('over')
      recordResult({
        gameId: 'number-memory',
        mode: 'solo',
        outcome: 'score',
        score: r.state.score,
        details: { digits: r.state.score, level: r.state.level },
      })
      setLive(`Not quite. The number was ${[...r.expected].join(' ')}. ${r.state.score ? cleared : ''}`)
    }
  }

  const startRef = useRef(start)
  const nextFnRef = useRef(next)
  startRef.current = start
  nextFnRef.current = next

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return
      if (e.key === ' ' && modeRef.current === 'ready' && document.activeElement === document.body) {
        e.preventDefault()
        startRef.current()
      }
    }
    // if the tab is hidden while a number is showing, show it again in full when the player returns
    const onVis = () => {
      if (modeRef.current !== 'show') return
      if (document.hidden) clearTimeout(timerRef.current)
      else nextFnRef.current()
    }
    addEventListener('keydown', onKey)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  const openShare = () => {
    if (!st) return
    const matched = outcome?.cells ? outcome.cells.filter((c) => c.k === 'ok').length : 0
    const len = outcome?.expected.length ?? st.level
    setSharePayload({
      slug: 'number-memory',
      gameName: 'Number Memory',
      modeLabel: 'Run summary',
      headline: st.score > 0 ? `Level ${st.score} cleared` : 'Run over',
      heroValue: `${st.score} ${st.score === 1 ? 'digit' : 'digits'}`,
      heroLabel: 'Longest number recalled',
      badge: newBest ? 'New best' : undefined,
      stats: [
        { label: 'Best level', value: String(best), accent: newBest },
        { label: 'Final round', value: `${matched}/${len}` },
      ],
      text: `VoidLab Number Memory\nCleared ${st.score} ${st.score === 1 ? 'digit' : 'digits'} (best ${best}).`,
    })
  }

  const number = st?.number ?? ''

  return (
    <div className="gp">
      <GameHeader />
      <main className="vm nmg">
        <div className="col">
          <div>
            <h1>Number memory</h1>
            <p className="glead">Hold the digits, then type them back.</p>
          </div>

          <div className="hud">
            <div className="cut box">
              <span className="in">
                <small>Level</small>
                <b>{st?.level ?? 1}</b>
              </span>
            </div>
            <div className="cut box">
              <span className="in">
                <small>Best</small>
                <b>{best}</b>
              </span>
            </div>
          </div>

          <div className={`cut vcard${flash ? ` ${flash}` : ''}`}>
            <div className="in">
              {mode === 'ready' && (
                <div>
                  <h2>Ready when you are</h2>
                  <p className="intro">
                    A number appears for a few seconds, then disappears. Type it back exactly. Every right answer adds
                    one digit, and one mistake ends the run.
                  </p>
                  <button className="btn pri" onClick={start}>
                    Start <kbd>Space</kbd>
                  </button>
                </div>
              )}
              {mode === 'show' && st && (
                <div>
                  <p className="ask">Memorize the number</p>
                  <p className="num" style={digitsVar(number)} aria-hidden="true">
                    {number}
                  </p>
                  <div className="timer" aria-hidden="true">
                    <i
                      key={showKey}
                      className="drain"
                      style={{ '--t': `${showMs(st.level)}ms` } as CSSProperties}
                    />
                  </div>
                </div>
              )}
              {mode === 'input' && (
                <div>
                  <form onSubmit={onSubmit} autoComplete="off">
                    <label className="ask" htmlFor="nm-ans">
                      What was the number?
                    </label>
                    <input
                      ref={inputRef}
                      id="nm-ans"
                      className="nm-ans"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="off"
                      value={answer}
                      onChange={(e) => setAnswer(e.target.value.replace(/\D/g, ''))}
                    />
                    <button className="btn pri" type="submit">
                      Submit <kbd>Enter</kbd>
                    </button>
                  </form>
                </div>
              )}
              {mode === 'right' && outcome && (
                <div>
                  <h2 className="good">Correct</h2>
                  <p className="num sm" style={digitsVar(outcome.expected)}>
                    {outcome.expected}
                  </p>
                  <p>{outcome.msg}</p>
                  <button ref={nextRef} className="btn pri" onClick={next}>
                    Next level <kbd>Enter</kbd>
                  </button>
                </div>
              )}
              {mode === 'over' && outcome && (
                <div>
                  <h2>Not quite</h2>
                  {newBest && <p className="tag">New best</p>}
                  <dl className="nm-dl">
                    <div>
                      <dt>Number</dt>
                      <dd>{outcome.expected}</dd>
                    </div>
                    <div>
                      <dt>Your answer</dt>
                      <dd>
                        {outcome.cells?.map(({ c, k }, i) => (
                          <span key={i} className={k === 'ok' ? 'd' : `d bad ${k}`}>
                            {k === 'missing' ? '_' : c}
                          </span>
                        ))}
                      </dd>
                    </div>
                  </dl>
                  <p>{outcome.msg}</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                    <button ref={againRef} className="btn pri" onClick={start}>
                      Try again <kbd>Space</kbd>
                    </button>
                    <button type="button" className="btn" onClick={openShare}>
                      Share result
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
          <p className="how">Level 1 is one digit and every level adds one. Your score is the highest level you clear.</p>
        </div>
      </main>
      <p className="sr" role="status" aria-live="polite">
        {live}
      </p>
      <noscript>Number memory needs JavaScript to run.</noscript>
      <ShareModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </div>
  )
}
