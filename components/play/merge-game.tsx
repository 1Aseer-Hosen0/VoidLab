'use client'

import { useEffect, useRef, useState } from 'react'
import { GameHeader } from './game-header'
import { ShareModal } from '@/components/share/share-modal'
import type { SharePayload } from '@/components/share/share-card'
import { recordResult } from '@/lib/stats/service'
import { newUuid } from '@/lib/stats/store'
import { isUuid } from '@/lib/stats/validators'
import {
  DIRECTION_NAMES,
  canMove,
  isValidState,
  move,
  newGame,
  type Direction,
  type GoneTile,
  type MergeState,
  type Tile,
} from '@/games/engines/merge-engine'
import './game.css'

const KEY = 'voidlab:2048'
const KEYMAP: Record<string, Direction> = {
  ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3,
  w: 0, d: 1, s: 2, a: 3,
  k: 0, l: 1, j: 2, h: 3,
}

interface Snapshot {
  st: MergeState
  runId: string
  endId: string
}

interface Game {
  st: MergeState
  hist: Snapshot[]
  best: number
  gone: GoneTile[]
  animate: boolean
  flashes: { id: number; gain: number }[]
  msg: string
  /** Stable ids so a finished run is recorded exactly once, even across reloads. */
  runId: string
  endId: string
}

let flashId = 0

function loadGame(): Game {
  let best = 0
  let st: MergeState | null = null
  let hist: Snapshot[] = []
  let runId: string | null = null
  let endId: string | null = null
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (o) {
      best = +o.best || 0
      if (isValidState(o.st)) {
        st = { ...o.st, won: !!o.st.won, keep: !!o.st.keep, over: !canMove(o.st.tiles) }
        runId = isUuid(o.runId) ? o.runId : newUuid()
        endId = isUuid(o.endId) ? o.endId : newUuid()
        hist = Array.isArray(o.hist)
          ? o.hist.flatMap((item: unknown): Snapshot[] => {
              if (item && typeof item === 'object' && isValidState((item as Snapshot).st)) {
                const snap = item as Snapshot
                return [
                  {
                    st: snap.st,
                    runId: isUuid(snap.runId) ? snap.runId : newUuid(),
                    endId: isUuid(snap.endId) ? snap.endId : newUuid(),
                  },
                ]
              }
              if (isValidState(item)) return [{ st: item, runId: newUuid(), endId: newUuid() }]
              return []
            })
          : []
      }
    }
  } catch {}
  return {
    st: st ?? newGame(),
    hist,
    best,
    gone: [],
    animate: false,
    flashes: [],
    msg: '',
    runId: runId ?? newUuid(),
    endId: endId ?? newUuid(),
  }
}

const pushHist = (hist: Snapshot[], g: Game) =>
  [...hist, { st: g.st, runId: g.runId, endId: g.endId }].slice(-100)

function play(g: Game, d: Direction): Game {
  if (g.st.over || (g.st.won && !g.st.keep)) return g
  const r = move(g.st, d)
  if (!r.moved) return g
  return {
    ...g,
    st: r.state,
    hist: pushHist(g.hist, g),
    best: Math.max(g.best, r.state.score),
    gone: [...g.gone, ...r.gone],
    animate: true,
    flashes: r.gain ? [...g.flashes, { id: ++flashId, gain: r.gain }] : g.flashes,
    msg: `Moved ${DIRECTION_NAMES[d]}. Score ${r.state.score}.`,
  }
}

function undo(g: Game): Game {
  if (!g.hist.length) return g
  const snap = g.hist[g.hist.length - 1]
  return {
    ...g,
    st: snap.st,
    hist: g.hist.slice(0, -1),
    runId: snap.runId,
    endId: snap.endId,
    gone: [],
    animate: false,
    msg: `Undone. Score ${snap.st.score}.`,
  }
}

// a new game can be undone, so a stray key press never costs a run
function restart(g: Game): Game {
  const hist = g.st.over || !g.st.score ? [] : pushHist(g.hist, g)
  return {
    ...g,
    st: newGame(),
    hist,
    gone: [],
    animate: false,
    msg: 'New game started.',
    runId: newUuid(),
    endId: newUuid(),
  }
}

function tileClass(t: Pick<Tile, 'v'>, extra = '') {
  const digits = t.v >= 10000 ? ' d5' : t.v >= 1000 ? ' d4' : t.v >= 100 ? ' d3' : ''
  return `mtile v${Math.min(t.v, 2048)}${digits}${extra ? ` ${extra}` : ''}`
}

const pos = (t: { x: number; y: number }) => ({ '--x': t.x, '--y': t.y }) as React.CSSProperties

export function MergeGame() {
  const [game, setGame] = useState<Game | null>(null)
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null)
  const keepRef = useRef<HTMLButtonElement>(null)
  const againRef = useRef<HTMLButtonElement>(null)
  const pointerStart = useRef<[number, number] | null>(null)

  useEffect(() => {
    setGame(loadGame())
  }, [])

  useEffect(() => {
    if (!game) return
    const { st, hist, best, runId, endId } = game
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({
          best,
          runId,
          endId,
          st: st.over ? null : st,
          hist: st.over ? [] : hist.slice(-30),
        }),
      )
    } catch {}
  }, [game])

  const goneKey = game?.gone.map((t) => t.id).join(',')
  useEffect(() => {
    if (!goneKey) return
    const ids = new Set(goneKey.split(',').map(Number))
    const timer = setTimeout(() => setGame((g) => g && { ...g, gone: g.gone.filter((t) => !ids.has(t.id)) }), 130)
    return () => clearTimeout(timer)
  }, [goneKey])

  const lastFlash = game?.flashes.at(-1)?.id
  useEffect(() => {
    if (!lastFlash) return
    const timer = setTimeout(() => setGame((g) => g && { ...g, flashes: g.flashes.filter((f) => f.id !== lastFlash) }), 700)
    return () => clearTimeout(timer)
  }, [lastFlash])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        setGame((g) => g && undo(g))
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
      const k = e.key.length > 1 ? e.key : e.key.toLowerCase()
      if (k in KEYMAP) {
        e.preventDefault()
        setGame((g) => g && play(g, KEYMAP[k]))
      } else if (k === 'r') setGame((g) => g && restart(g))
      else if (k === 'u') setGame((g) => g && undo(g))
    }
    const onUp = (e: PointerEvent) => {
      const p0 = pointerStart.current
      if (!p0) return
      pointerStart.current = null
      const dx = e.clientX - p0[0]
      const dy = e.clientY - p0[1]
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return
      const d: Direction = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0
      setGame((g) => g && play(g, d))
    }
    const onCancel = () => {
      pointerStart.current = null
    }
    addEventListener('keydown', onKey)
    addEventListener('pointerup', onUp)
    addEventListener('pointercancel', onCancel)
    return () => {
      removeEventListener('keydown', onKey)
      removeEventListener('pointerup', onUp)
      removeEventListener('pointercancel', onCancel)
    }
  }, [])

  const st = game?.st
  const win = !!st && st.won && !st.keep
  const overlay = !!st && (win || st.over)

  useEffect(() => {
    if (!overlay) return
    ;(win ? keepRef.current : againRef.current)?.focus()
  }, [overlay, win])

  // Record each finished run once. Reaching 2048 is its own milestone; a later
  // game over after "Keep going" is recorded as a continuation.
  useEffect(() => {
    if (!game || !st || !overlay) return
    const maxTile = Math.max(...st.tiles.map((t) => t.v))
    if (win) {
      recordResult({
        gameId: '2048',
        mode: 'free',
        outcome: 'win',
        score: st.score,
        details: { maxTile },
        clientId: game.runId,
      })
    } else if (st.over) {
      recordResult({
        gameId: '2048',
        mode: 'free',
        outcome: 'complete',
        score: st.score,
        details: { maxTile, ...(st.won && st.keep ? { continued: true } : {}) },
        clientId: game.endId,
      })
    }
  }, [game, st, overlay, win])

  const top = st ? Math.max(...st.tiles.map((t) => t.v)) : 2
  const canUndo = !!game?.hist.length

  const openShare = () => {
    if (!game || !st) return
    const board = Array<number>(16).fill(0)
    for (const t of st.tiles) board[t.y * 4 + t.x] = t.v
    const isBest = st.score > 0 && st.score >= game.best
    const wonRun = st.won
    const headline = win ? '2048 reached' : wonRun ? 'Endless run over' : 'Game over'
    const text = `VoidLab 2048\nScore ${st.score.toLocaleString('en-US')} (best ${game.best.toLocaleString('en-US')}) · Highest tile ${top}`
    setSharePayload({
      slug: '2048',
      gameName: '2048',
      modeLabel: wonRun ? '2048 Reached' : 'Classic 4×4',
      headline,
      heroValue: st.score.toLocaleString('en-US'),
      heroLabel: 'Final score',
      badge: isBest ? 'Best score' : wonRun ? '2048 tile' : undefined,
      stats: [
        { label: 'Best', value: game.best.toLocaleString('en-US'), accent: isBest },
        { label: 'Max tile', value: String(top) },
      ],
      visual: { kind: 'merge', board },
      text,
    })
  }

  return (
    <div className="gp">
      <GameHeader />
      <main className="m2048">
        <section className="info">
          <h1>2048</h1>
          <p className="glead">Join the tiles and reach 2048.</p>
          <div className="scores">
            <div className="cut sc">
              <span className="in">
                <small>Score</small>
                <b>{st?.score ?? 0}</b>
                {game?.flashes.map((f) => (
                  <span key={f.id} className="add">{`+${f.gain}`}</span>
                ))}
              </span>
            </div>
            <div className="cut sc">
              <span className="in">
                <small>Best</small>
                <b>{game?.best ?? 0}</b>
              </span>
            </div>
          </div>
          <div className="acts">
            <button className="btn pri" onClick={() => setGame((g) => g && restart(g))}>
              New game <kbd>R</kbd>
            </button>
            <button className="btn" disabled={!canUndo} onClick={() => setGame((g) => g && undo(g))}>
              Undo <kbd>U</kbd>
            </button>
          </div>
          <div className="goal">
            <div className="segs" aria-hidden="true">
              {Array.from({ length: 11 }, (_, i) => (
                <i key={i} className={top >= 2 ** (i + 1) ? 'on' : undefined} />
              ))}
            </div>
            <small>{`Highest tile ${top}`}</small>
          </div>
        </section>

        <div
          className="cut mboard"
          role="group"
          aria-label="2048 board"
          onPointerDown={(e) => {
            pointerStart.current = [e.clientX, e.clientY]
          }}
        >
          <div className="in">
            <div className="cells" aria-hidden="true">
              {Array.from({ length: 16 }, (_, i) => (
                <i key={i} className="cell" />
              ))}
            </div>
            <div className="tiles" aria-hidden="true">
              {game?.gone.map((t) => (
                <div key={t.id} className={tileClass(t)} style={pos(t)}>
                  {t.v}
                </div>
              ))}
              {st?.tiles.map((t) => (
                <div
                  key={t.id}
                  className={tileClass(t, game?.animate ? (t.merged ? 'pop' : t.id === st.nid - 1 ? 'new' : '') : '')}
                  style={pos(t)}
                >
                  {t.v}
                </div>
              ))}
            </div>
            {overlay && (
              <div className={`ov${win ? ' win' : ''}`} role="dialog" aria-modal="true" aria-labelledby="ovt">
                <h2 id="ovt">{win ? 'You win' : 'Game over'}</h2>
                {win ? (
                  <>
                    <button
                      ref={keepRef}
                      className="btn pri"
                      onClick={() => setGame((g) => g && { ...g, st: { ...g.st, keep: true }, msg: 'Keep going.' })}
                    >
                      Keep going
                    </button>
                    <button className="btn" onClick={openShare}>
                      Share result
                    </button>
                  </>
                ) : (
                  <>
                    <button ref={againRef} className="btn pri" onClick={() => setGame((g) => g && restart(g))}>
                      Try again
                    </button>
                    <button className="btn" onClick={openShare}>
                      Share result
                    </button>
                    {canUndo && (
                      <button className="btn" onClick={() => setGame((g) => g && undo(g))}>
                        Undo last move
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <p className="how">
          <b>How to play</b>
          Use the arrow keys, WASD or swipe to slide every tile. Tiles with the same number merge into one when they
          touch. Reach 2048, then keep going if you like. Press R for a new game and U to undo.
        </p>
      </main>
      <p className="sr" role="status" aria-live="polite">
        {game?.msg}
      </p>
      <noscript>2048 needs JavaScript to run.</noscript>
      <ShareModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </div>
  )
}
