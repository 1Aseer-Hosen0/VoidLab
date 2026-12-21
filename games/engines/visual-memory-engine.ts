import { rand } from './random'

export const LIVES = 3
export const MISSES = 3
export const MAX_TILES = 24

export interface VisualState {
  seed: number
  level: number
  lives: number
  found: number[]
  wrong: number[]
  over: boolean
  hit: number
  miss: number
  n: number
  target: number[]
}

export type PickEvent = 'ignore' | 'hit' | 'miss' | 'clear' | 'life' | 'over'

export interface PickResult {
  state: VisualState
  event: PickEvent
  prev?: VisualState
}

export interface VisualSave {
  best: number
}

/** Level 1 flashes 3 squares, then one more per level, capped at 24. */
export const tilesFor = (level: number): number => Math.min(level + 2, MAX_TILES)

/** Smallest board where lit squares never exceed half the cells. */
export function sizeFor(tiles: number): number {
  for (let n = 3; n < 7; n++) if (tiles <= Math.floor((n * n) / 2)) return n
  return 7
}

/** How long the pattern stays lit, in milliseconds. */
export const flashMs = (tiles: number): number => Math.min(3000, 1200 + Math.max(0, tiles - 3) * 100)

export interface Pattern {
  n: number
  target: number[]
  seed: number
}

export function makePattern(seed: number, level: number): Pattern {
  const k = tilesFor(level)
  const n = sizeFor(k)
  const cells = Array.from({ length: n * n }, (_, i) => i)
  let s = seed
  let r: number
  for (let i = 0; i < k; i++) {
    ;[r, s] = rand(s)
    const j = i + ((r * (cells.length - i)) | 0)
    ;[cells[i], cells[j]] = [cells[j], cells[i]]
  }
  return { n, target: cells.slice(0, k).sort((a, b) => a - b), seed: s }
}

export const newRun = (seed = Date.now()): VisualState => ({
  level: 1,
  lives: LIVES,
  found: [],
  wrong: [],
  over: false,
  hit: 0,
  miss: 0,
  ...makePattern(seed, 1),
})

/** One tap on square i. */
export function pick(st: VisualState, i: number): PickResult {
  if (st.over || !Number.isInteger(i) || i < 0 || i >= st.n * st.n || st.found.includes(i) || st.wrong.includes(i)) {
    return { state: st, event: 'ignore' }
  }
  if (st.target.includes(i)) {
    const found = [...st.found, i]
    const hit = st.hit + 1
    if (found.length === st.target.length) {
      const level = st.level + 1
      return { state: { ...st, level, found: [], wrong: [], hit, ...makePattern(st.seed, level) }, event: 'clear', prev: st }
    }
    return { state: { ...st, found, hit }, event: 'hit', prev: st }
  }
  const wrong = [...st.wrong, i]
  const miss = st.miss + 1
  if (wrong.length < MISSES) return { state: { ...st, wrong, miss }, event: 'miss', prev: st }
  // Third wrong tap on this level costs a life; the level restarts with a new pattern.
  const lives = st.lives - 1
  if (lives <= 0) return { state: { ...st, wrong, miss, lives: 0, over: true }, event: 'over', prev: st }
  return { state: { ...st, lives, found: [], wrong: [], miss, ...makePattern(st.seed, st.level) }, event: 'life', prev: st }
}

/** Best level is the only stored value; anything malformed falls back to 0. */
export function loadSave(raw: string | null): VisualSave {
  const save: VisualSave = { best: 0 }
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const best = (parsed as Record<string, unknown>).best
      if (typeof best === 'number' && Number.isInteger(best) && best >= 0) save.best = best
    }
  } catch {}
  return save
}
