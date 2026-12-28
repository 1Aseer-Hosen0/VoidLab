'use client'

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'
import { GameHeader } from './game-header'
import { IconSprite } from '@/components/shared/icons'
import { ShareModal } from '@/components/share/share-modal'
import type { SharePayload } from '@/components/share/share-card'
import { recordResult } from '@/lib/stats/service'
import {
  LIVES,
  MISSES,
  flashMs,
  loadSave,
  newRun,
  pick,
  type PickEvent,
  type VisualState,
} from '@/games/engines/visual-memory-engine'
import './game.css'
import './visual-memory.css'

const KEY = 'voidlab:visual-memory'

type Phase = 'ready' | 'watch' | 'recall' | 'between' | 'over'
type Mark = 'hit' | 'bad' | 'missed'

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const posLabel = (i: number, n: number) => `Row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}`

const markLabel: Record<Mark, string> = { hit: 'correct', bad: 'wrong', missed: 'missed' }

const recallMessage = (st: VisualState): ReactNode => {
  const left = st.target.length - st.found.length
  return (
    <>
      Tap the <b>{left}</b> {left === 1 ? 'square' : 'squares'} you saw. Mistakes <b>{st.wrong.length}</b> of {MISSES}.
    </>
  )
}

export function VisualMemoryGame() {
  const [phase, setPhase] = useState<Phase>('ready')
  const [st, setSt] = useState<VisualState | null>(null)
  const [best, setBest] = useState(0)
  const [newBest, setNewBest] = useState(false)
  const [lit, setLit] = useState<ReadonlySet<number>>(new Set())
  const [marks, setMarks] = useState<Partial<Record<number, Mark>>>({})
  const [msg, setMsg] = useState<ReactNode>('Press Start when you\u2019re ready.')
  const [gridKey, setGridKey] = useState(0)
  const [focusIdx, setFocusIdx] = useState(0)
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null)

  const gridRef = useRef<HTMLDivElement>(null)
  const againRef = useRef<HTMLButtonElement>(null)
  const phaseRef = useRef<Phase>('ready')
  const stRef = useRef<VisualState | null>(null)
  const bestRef = useRef(0)
  const startBestRef = useRef(0)
  const runRef = useRef(0)
  const waitRef = useRef<{ id: ReturnType<typeof setTimeout>; resolve: () => void } | null>(null)

  const cancelWait = () => {
    const wait = waitRef.current
    if (!wait) return
    clearTimeout(wait.id)
    waitRef.current = null
    wait.resolve()
  }

  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      const id = setTimeout(() => {
        waitRef.current = null
        resolve()
      }, ms)
      waitRef.current = { id, resolve }
    })

  const go = (p: Phase) => {
    phaseRef.current = p
    setPhase(p)
  }

  useEffect(() => {
    try {
      const save = loadSave(localStorage.getItem(KEY))
      bestRef.current = save.best
      setBest(save.best)
    } catch {}
    return () => {
      runRef.current++
      cancelWait()
    }
    // Load once on mount. Later actions persist explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (phase === 'over') againRef.current?.focus()
  }, [phase])

  const playLevel = async (run: VisualState) => {
    const token = ++runRef.current
    cancelWait()
    stRef.current = run
    setSt(run)
    go('watch')
    setLit(new Set())
    setMarks({})
    setGridKey((k) => k + 1)
    setFocusIdx(0)
    setMsg(
      <>
        Level <b>{run.level}</b>. Watch the squares.
      </>,
    )
    if (run.level > bestRef.current) {
      bestRef.current = run.level
      setBest(run.level)
      try {
        localStorage.setItem(KEY, JSON.stringify({ best: run.level }))
      } catch {}
    }
    await sleep(reduced() ? 300 : 900)
    if (token !== runRef.current) return
    setLit(new Set(run.target))
    await sleep(flashMs(run.target.length))
    if (token !== runRef.current) return
    setLit(new Set())
    go('recall')
    setMsg(recallMessage(run))
  }

  const advance = async (ms: number) => {
    const token = runRef.current
    await sleep(ms)
    if (token !== runRef.current) return
    const cur = stRef.current
    if (cur) void playLevel(cur)
  }

  const finish = (final: VisualState) => {
    go('over')
    setNewBest(final.level > startBestRef.current)
    recordResult({
      gameId: 'visual-memory',
      mode: 'solo',
      outcome: 'score',
      score: final.level,
      details: { level: final.level, found: final.hit },
    })
    setMsg(
      <>
        Run over at level <b>{final.level}</b>.
      </>,
    )
  }

  const start = () => {
    cancelWait()
    const run = newRun()
    stRef.current = run
    setSt(run)
    startBestRef.current = bestRef.current
    setNewBest(false)
    setLit(new Set())
    setMarks({})
    void playLevel(run)
  }

  const tap = (i: number) => {
    if (phaseRef.current !== 'recall') return
    const cur = stRef.current
    if (!cur) return
    const r = pick(cur, i)
    if (r.event === 'ignore' || !r.prev) return
    const prev = r.prev
    const event: PickEvent = r.event
    stRef.current = r.state
    // On a clear, keep the finished level on screen until the next one starts, so the
    // board does not grow or re-level while the "cleared" message is showing.
    if (event !== 'clear') setSt(r.state)
    const markCells = (base: Mark) => {
      setMarks((m) => {
        const next: Partial<Record<number, Mark>> = { ...m, [i]: base }
        if (event === 'life' || event === 'over') {
          for (const t of prev.target) if (!prev.found.includes(t)) next[t] = 'missed'
        }
        return next
      })
    }
    if (event === 'hit') {
      markCells('hit')
      setMsg(recallMessage(r.state))
    } else if (event === 'miss') {
      markCells('bad')
      setMsg(recallMessage(r.state))
    } else if (event === 'clear') {
      go('between')
      markCells('hit')
      setMsg(
        <>
          Level <b>{prev.level}</b> cleared.
        </>,
      )
      void advance(reduced() ? 300 : 800)
    } else if (event === 'life') {
      go('between')
      markCells('bad')
      setMsg(
        <>
          Life lost. Same level, new pattern. <b>{r.state.lives}</b> {r.state.lives === 1 ? 'life' : 'lives'} left.
        </>,
      )
      void advance(reduced() ? 600 : 1800)
    } else if (event === 'over') {
      markCells('bad')
      finish(r.state)
    }
  }

  const startRef = useRef(start)
  const playRef = useRef(playLevel)
  startRef.current = start
  playRef.current = playLevel

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return
      const p = phaseRef.current
      if (e.key === ' ' && (p === 'ready' || p === 'over') && document.activeElement === document.body) {
        e.preventDefault()
        if (!e.repeat) startRef.current()
      }
    }
    // If the tab is hidden while the pattern is showing, show it again in full when the player returns.
    const onVis = () => {
      const p = phaseRef.current
      const cur = stRef.current
      if (!cur || (p !== 'watch' && p !== 'between')) return
      if (document.hidden) {
        runRef.current++
        cancelWait()
      } else {
        void playRef.current(cur)
      }
    }
    addEventListener('keydown', onKey)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', onVis)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onGridKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const cur = stRef.current
    if (!cur) return
    const n = cur.n
    const key = e.key
    const step = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: n, ArrowUp: -n } as Record<string, number>)[key]
    if (!step) return
    const cell = (e.target as HTMLElement).closest<HTMLElement>('.sq')
    const attr = cell?.dataset.i
    if (attr === undefined) return
    const i = +attr
    if (Number.isNaN(i)) return
    e.preventDefault()
    const x = (i % n) + (key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0)
    const j = i + step
    if (x < 0 || x >= n || j < 0 || j >= n * n) return
    setFocusIdx(j)
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-i="${j}"]`)?.focus()
  }

  const n = st?.n ?? 3
  const lives = st ? st.lives : LIVES
  const total = st ? st.hit + st.miss : 0
  const accuracy = st && total ? `${Math.round((100 * st.hit) / total)}%` : '0%'

  const openShare = () => {
    if (!st) return
    setSharePayload({
      slug: 'visual-memory',
      gameName: 'Visual Memory',
      modeLabel: 'Run summary',
      headline: `Level ${st.level} reached`,
      heroValue: `Lv ${st.level}`,
      heroLabel: 'Highest level reached',
      badge: newBest ? 'New best' : undefined,
      stats: [
        { label: 'Best level', value: String(best), accent: newBest },
        { label: 'Found', value: String(st.hit) },
        { label: 'Accuracy', value: accuracy },
      ],
      text: `VoidLab Visual Memory\nLevel ${st.level} (best ${best}) · ${st.hit} squares found · ${accuracy} accuracy`,
    })
  }

  return (
    <div className="gp">
      <IconSprite />
      <GameHeader />
      <main className="vm vmg">
        <div className="col">
          <div>
            <h1>Visual memory</h1>
            <p className="glead">Squares flash. Tap them once the board goes dark.</p>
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
                <small>Lives</small>
                <b role="img" aria-label={`${lives} ${lives === 1 ? 'life' : 'lives'} left`}>
                  {Array.from({ length: LIVES }, (_, i) => (
                    <i key={i} className={`pip${i < lives ? '' : ' off'}`} />
                  ))}
                </b>
              </span>
            </div>
            <div className="cut box">
              <span className="in">
                <small>Best level</small>
                <b>{best}</b>
              </span>
            </div>
          </div>

          <p className="msg" role="status" aria-live="polite">
            {msg}
          </p>

          <div className="cut card">
            <div className="in">
              <div
                key={gridKey}
                ref={gridRef}
                className={`grid${phase === 'recall' ? ' go' : ''}`}
                data-n={n}
                style={{ '--n': n } as CSSProperties}
                role="grid"
                aria-label="Memory grid"
                onKeyDown={onGridKeyDown}
              >
                {Array.from({ length: n * n }, (_, i) => {
                  const mark = marks[i]
                  const pos = posLabel(i, n)
                  const label = mark ? `${pos}, ${markLabel[mark]}` : pos
                  return (
                    <button
                      key={i}
                      type="button"
                      className={`cut sq${lit.has(i) ? ' lit' : ''}${mark ? ` ${mark} done` : ''}`}
                      data-i={i}
                      role="gridcell"
                      tabIndex={st && i === focusIdx ? 0 : -1}
                      aria-label={label}
                      onClick={() => tap(i)}
                    >
                      <span className="in">
                        {mark === 'hit' && (
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <use href="#i-ok" />
                          </svg>
                        )}
                        {mark === 'bad' && (
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <use href="#i-no" />
                          </svg>
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>

              {phase === 'ready' && (
                <div className="ov">
                  <h2>Ready when you are</h2>
                  <p>
                    Some squares flash white. Remember them, then tap them after the board goes dark. Tap three wrong
                    squares on a level and you lose a life. You have three lives, and every level adds one more square.
                  </p>
                  <button className="btn pri" onClick={start}>
                    Start <kbd>Space</kbd>
                  </button>
                </div>
              )}
            </div>
          </div>

          {phase === 'over' && st && (
            <div className="cut end">
              <div className="in">
                <h2>Run over</h2>
                {newBest && <p className="tag">New best</p>}
                <div className="stats">
                  <div>
                    <b>{st.level}</b>
                    <small>Level reached</small>
                  </div>
                  <div>
                    <b>{st.hit}</b>
                    <small>Squares found</small>
                  </div>
                  <div>
                    <b>{accuracy}</b>
                    <small>Accuracy</small>
                  </div>
                </div>
                <p className="how">The squares you missed are marked on the board.</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                  <button ref={againRef} className="btn pri" onClick={start}>
                    Try again <kbd>Space</kbd>
                  </button>
                  <button type="button" className="btn" onClick={openShare}>
                    Share result
                  </button>
                </div>
              </div>
            </div>
          )}

          <p className="how">
            Use the mouse or touch. With a keyboard, move with the arrow keys and tap with Space or Enter.
          </p>
        </div>
      </main>
      <noscript>Visual memory needs JavaScript to run.</noscript>
      <ShareModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </div>
  )
}
