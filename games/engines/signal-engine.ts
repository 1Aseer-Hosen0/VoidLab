import { rand } from './random'

export const EMPTY = 0
export const MIRROR = 1
export const SPLIT = 2
export const NODE = 3
export const BLOCK = 4

export type Tile = 0 | 1 | 2 | 3 | 4

export const LEVEL_KEYS = ['easy', 'medium', 'hard'] as const
export type Level = (typeof LEVEL_KEYS)[number]
export type GameMode = 'daily' | 'practice'
export type GameStatus = 'play' | 'won'

export interface LevelConfig {
  name: string
  n: number
  turns: number
  nodes: number
  decoys: number
  blocks: number
  splits: number
  par: number
}

export const LEVELS: Record<Level, LevelConfig> = {
  easy: { name: 'Easy', n: 5, turns: 3, nodes: 3, decoys: 3, blocks: 1, splits: 0, par: 2 },
  medium: { name: 'Medium', n: 7, turns: 5, nodes: 4, decoys: 7, blocks: 3, splits: 1, par: 3 },
  hard: { name: 'Hard', n: 9, turns: 7, nodes: 6, decoys: 11, blocks: 5, splits: 2, par: 4 },
}

// Indexed by Date.getDay(), Sunday first.
export const DAILY_LEVELS: readonly Level[] = ['hard', 'easy', 'easy', 'medium', 'medium', 'medium', 'hard']

export const dayNum = (d: Date): number =>
  Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 0, 1)) / 86_400_000)

export const dailyLevelFor = (d: Date): Level => DAILY_LEVELS[d.getDay()]

export const dailySeed = (day: number, level: Level): number =>
  ((day + 1) * 2654435761 + LEVEL_KEYS.indexOf(level) * 97) >>> 0

export const randomSeed = (rng: () => number = Math.random): number => (rng() * 4294967296) >>> 0

/** Mulberry32 with the same sequence as the prototype, backed by the shared helper. */
const mk = (seed: number): (() => number) => {
  let s = seed | 0
  return () => {
    const [value, next] = rand(s)
    s = next
    return value
  }
}

const shuffle = <T,>(a: T[], r: () => number): T[] => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = (r() * (i + 1)) | 0
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Directions: up, right, down, left.
export const DX: readonly number[] = [0, 1, 0, -1]
export const DY: readonly number[] = [-1, 0, 1, 0]

// How "/" (0) and "\" (1) turn a beam.
const REFLECT: readonly (readonly number[])[] = [
  [1, 0, 3, 2],
  [3, 2, 1, 0],
]

const step = (i: number, d: number, n: number): number => {
  const x = (i % n) + DX[d]
  const y = ((i / n) | 0) + DY[d]
  return x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x
}

export const isTurn = (t: number): boolean => t === MIRROR || t === SPLIT

export type Point = [number, number]

export interface PuzzleCore {
  n: number
  t: Tile[]
  src: { i: number; d: number }
  nodes: number
}

export interface Puzzle extends PuzzleCore {
  start: number[]
  solution: number[]
  par: number
}

export interface TraceResult {
  lit: Set<number>
  paths: Point[][]
}

/** Follows the laser: which nodes are lit, and the lines to draw. */
export function trace(p: PuzzleCore, cur: number[]): TraceResult {
  const { n, t, src } = p
  const seen = new Set<number>()
  const lit = new Set<number>()
  const paths: Point[][] = []
  const mid = (i: number): Point => [(i % n) + 0.5, ((i / n) | 0) + 0.5]
  const off = (c: Point, d: number, k: number): Point => [c[0] + DX[d] * k, c[1] + DY[d] * k]
  const q: [number, number, Point][] = [[src.i, src.d, off(mid(src.i), src.d, -1)]]

  while (q.length) {
    const [startI, startD, from] = q.shift() as [number, number, Point]
    let i = startI
    let d = startD
    const pts: Point[] = [from]
    for (;;) {
      const c = mid(i)
      const key = i * 4 + d
      if (seen.has(key)) {
        pts.push(c)
        break
      }
      seen.add(key)
      if (t[i] === BLOCK) {
        pts.push(c)
        break
      }
      if (t[i] === NODE) lit.add(i)
      if (isTurn(t[i])) {
        pts.push(c)
        const nd = REFLECT[cur[i]][d]
        if (t[i] === SPLIT) {
          // A splitter sends the beam both ways.
          const j = step(i, nd, n)
          if (j >= 0) q.push([j, nd, c])
          else paths.push([c, off(c, nd, 0.6)])
        } else d = nd
      }
      const j = step(i, d, n)
      if (j < 0) {
        pts.push(off(c, d, 0.6))
        break
      }
      i = j
    }
    paths.push(pts)
  }
  return { lit, paths }
}

export const solved = (p: PuzzleCore, cur: number[]): boolean => trace(p, cur).lit.size === p.nodes

export interface SolveResult {
  cost: number
  solution: number[]
}

/** The fewest turns that light every node. */
export function minSolve(p: PuzzleCore, cur: number[], locked: number[] = [], limit = 99): SolveResult | null {
  const { n, t } = p
  const a = t.map((_, i) => (locked[i] ? cur[i] : -1))
  const state = { best: null as number[] | null, bc: limit, visits: 0 }

  const go = (beams: [number, number][], seen: Set<number>, lit: Set<number>, cost: number): void => {
    if (cost >= state.bc || state.visits++ > 60000) return
    while (beams.length) {
      const beam = beams.pop() as [number, number]
      let i = beam[0]
      let d = beam[1]
      while (i >= 0) {
        const key = i * 4 + d
        if (seen.has(key)) break
        if (isTurn(t[i]) && a[i] < 0) {
          // Decide this mirror only once the beam actually reaches it.
          const options = [cur[i], cur[i] ^ 1]
          for (const o of options) {
            a[i] = o
            go([...beams, [i, d]], new Set(seen), new Set(lit), cost + (o !== cur[i] ? 1 : 0))
            a[i] = -1
          }
          return
        }
        seen.add(key)
        if (t[i] === BLOCK) break
        if (t[i] === NODE) lit.add(i)
        if (t[i] === MIRROR) d = REFLECT[a[i]][d]
        else if (t[i] === SPLIT) {
          const nd = REFLECT[a[i]][d]
          const j = step(i, nd, n)
          if (j >= 0) beams.push([j, nd])
        }
        i = step(i, d, n)
      }
    }
    if (lit.size === p.nodes && cost < state.bc) {
      state.bc = cost
      state.best = a.map((o, i) => (o < 0 ? cur[i] : o))
    }
  }

  go([[p.src.i, p.src.d]], new Set(), new Set(), 0)
  const best = state.best
  return best ? { cost: state.bc, solution: best } : null
}

function tryGenerate(seed: number, level: Level): Puzzle | null {
  const L = LEVELS[level]
  const n = L.n
  const rnd = mk(seed)
  const ri = (k: number): number => (rnd() * k) | 0
  const all = [...Array(n * n).keys()]

  for (let tries = 0; tries < 1500; tries++) {
    // Draw a winning beam first, build the board around it, then scramble.
    const t: Tile[] = Array(n * n).fill(EMPTY)
    const o: number[] = Array(n * n).fill(0)
    const crossed: boolean[] = Array(n * n).fill(false)
    const side = ri(4)
    const k = ri(n)
    const src = [
      { i: k, d: 2 },
      { i: k * n + n - 1, d: 3 },
      { i: n * (n - 1) + k, d: 0 },
      { i: k * n, d: 1 },
    ][side]
    const q: [number, number][] = [[src.i, src.d]]
    const seen = new Set<number>()
    let splits = 0
    let made = 0

    while (q.length) {
      const [si, sd] = q.shift() as [number, number]
      let i = si
      let d = sd
      while (i >= 0 && !seen.has(i * 4 + d)) {
        seen.add(i * 4 + d)
        if (t[i] === EMPTY && !crossed[i] && made < L.turns + 4 && rnd() < 0.34) {
          if (splits < L.splits && made > 0 && rnd() < 0.45) {
            t[i] = SPLIT
            splits++
          } else t[i] = MIRROR
          o[i] = ri(2)
          made++
        }
        crossed[i] = true
        if (t[i] === MIRROR) d = REFLECT[o[i]][d]
        else if (t[i] === SPLIT) {
          const nd = REFLECT[o[i]][d]
          const j = step(i, nd, n)
          if (j >= 0) q.push([j, nd])
        }
        i = step(i, d, n)
      }
    }

    if (made < L.turns || splits < L.splits) continue
    const free = all.filter((i) => crossed[i] && t[i] === EMPTY)
    if (free.length < L.nodes) continue
    shuffle(free, rnd)
      .slice(0, L.nodes)
      .forEach((i) => {
        t[i] = NODE
      })

    const p: PuzzleCore = { n, t, src, nodes: L.nodes }
    // Mirrors that really matter: flipping one alone breaks the solution.
    const key = all.filter((i) => isTurn(t[i]) && !solved(p, o.map((v, j) => (j === i ? v ^ 1 : v))))
    if (key.length < L.turns) continue

    const unused = shuffle(
      all.filter((i) => !crossed[i]),
      rnd,
    )
    unused.slice(0, L.decoys).forEach((i) => {
      t[i] = MIRROR
      o[i] = ri(2)
    })
    unused.slice(L.decoys, L.decoys + L.blocks).forEach((i) => {
      t[i] = BLOCK
    })

    const start = o.slice()
    shuffle(key.slice(), rnd)
      .slice(0, Math.ceil(key.length * 0.65))
      .forEach((i) => {
        start[i] ^= 1
      })
    if (solved(p, start)) continue
    const s = minSolve(p, start, [], n * 2)
    if (!s || s.cost < L.par) continue
    return { ...p, start, solution: s.solution, par: s.cost }
  }
  return null
}

export function generate(seed: number, level: Level): Puzzle {
  // Same sequence as the prototype's recursive retry with the next seed.
  for (let s = seed; ; s++) {
    const p = tryGenerate(s, level)
    if (p) return p
  }
}

const PUZZLES = new Map<string, Puzzle>()

/** Memoised generator: puzzles are deterministic, so rebuilding a saved game is cheap. */
export function getPuzzle(seed: number, level: Level): Puzzle {
  const key = `${level}:${seed}`
  const hit = PUZZLES.get(key)
  if (hit) return hit
  const p = generate(seed, level)
  if (PUZZLES.size >= 48) {
    const first = PUZZLES.keys().next().value
    if (first !== undefined) PUZZLES.delete(first)
  }
  PUZZLES.set(key, p)
  return p
}

export interface GameState {
  seed: number
  level: Level
  mode: GameMode
  day: number | null
  cur: number[]
  locked: number[]
  hist: number[]
  moves: number
  hints: number
  secs: number
  status: GameStatus
  // Run bookkeeping. Kept with the game so a reload cannot record it twice.
  ended?: boolean
  newBest?: boolean
}

export interface NewGameOptions {
  seed: number
  level: Level
  mode: GameMode
  day?: number | null
}

export function newGame(p: Puzzle, { seed, level, mode, day = null }: NewGameOptions): GameState {
  return {
    seed,
    level,
    mode,
    day,
    cur: p.start.slice(),
    locked: Array<number>(p.n * p.n).fill(0),
    hist: [],
    moves: 0,
    hints: 0,
    secs: 0,
    status: 'play',
  }
}

const after = (p: Puzzle, s: GameState): GameState =>
  s.status === 'play' && solved(p, s.cur) ? { ...s, status: 'won' } : s

export function rotate(p: Puzzle, s: GameState, i: number): GameState {
  if (s.status !== 'play' || i < 0 || i >= p.t.length || !isTurn(p.t[i]) || s.locked[i]) return s
  const cur = s.cur.slice()
  cur[i] ^= 1
  return after(p, { ...s, cur, moves: s.moves + 1, hist: [...s.hist.slice(-199), i] })
}

/** Every turn stays counted, so par cannot be reached by trial and error. */
export function undo(p: Puzzle, s: GameState): GameState {
  if (s.status !== 'play' || !s.hist.length) return s
  const i = s.hist[s.hist.length - 1]
  const cur = s.cur.slice()
  if (!s.locked[i]) cur[i] ^= 1
  return after(p, { ...s, cur, hist: s.hist.slice(0, -1) })
}

export function reset(p: Puzzle, s: GameState): GameState {
  if (s.status !== 'play') return s
  return { ...s, cur: s.cur.map((v, i) => (s.locked[i] ? v : p.start[i])), hist: [] }
}

export interface HintResult {
  state: GameState
  i: number
}

/** Turns one tile the right way and locks it. */
export function hint(p: Puzzle, s: GameState): HintResult | null {
  if (s.status !== 'play') return null
  const m = minSolve(p, s.cur, s.locked) || minSolve(p, s.cur)
  if (!m) return null
  const i = m.solution.findIndex((o, j) => o !== s.cur[j])
  if (i < 0) return null
  const cur = s.cur.slice()
  const locked = s.locked.slice()
  cur[i] = m.solution[i]
  locked[i] = 1
  return { state: after(p, { ...s, cur, locked, hints: s.hints + 1 }), i }
}

export function stars(s: { moves: number; hints: number }, par: number): number {
  const n = s.moves <= par ? 3 : s.moves <= par * 2 ? 2 : 1
  return s.hints ? Math.min(n, 2) : n
}

export interface Stats {
  solved: number
  perfect: number
  streak: number
  best: number
  lastWin: number | null
  times: Partial<Record<Level, number>>
}

export const blankStats = (): Stats => ({ solved: 0, perfect: 0, streak: 0, best: 0, lastWin: null, times: {} })

export interface RecordInput {
  level: Level
  secs: number
  day: number | null
  daily: boolean
  rating: number
}

/** Daily streaks count days; practice streaks count three-star solves in a row. */
export function record(s: Stats, r: RecordInput): Stats {
  const n: Stats = { ...s, times: { ...s.times }, solved: s.solved + 1, perfect: s.perfect + (r.rating === 3 ? 1 : 0) }
  n.streak = r.daily ? (r.day !== null && s.lastWin === r.day - 1 ? s.streak + 1 : 1) : r.rating === 3 ? s.streak + 1 : 0
  n.best = Math.max(n.best, n.streak)
  n.lastWin = r.daily ? r.day : null
  const prev = n.times[r.level]
  if (prev === undefined || r.secs < prev) n.times[r.level] = r.secs
  return n
}

export const liveStreak = (s: Stats, day: number, daily: boolean): number =>
  daily && s.lastWin !== null && s.lastWin < day - 1 ? 0 : s.streak

export const fmt = (t: number): string =>
  `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`

export function levelLabel(s: Pick<GameState, 'mode' | 'day' | 'level'>): string {
  const name = LEVELS[s.level].name
  return s.mode === 'daily' ? `Daily #${(s.day ?? 0) + 1}, ${name}` : `Practice, ${name}`
}

export interface FinishResult {
  state: GameState
  stats: Stats
}

/** Records a finished game once and stamps the result details onto the state. */
export function finish(p: Puzzle, st: GameState, prev: Stats): FinishResult {
  if (st.status !== 'won' || st.ended) return { state: st, stats: prev }
  const rating = stars(st, p.par)
  const before = prev.times[st.level]
  const state: GameState = { ...st, ended: true, newBest: before === undefined || st.secs < before }
  const stats = record(prev, {
    level: st.level,
    secs: st.secs,
    day: st.day,
    daily: st.mode === 'daily',
    rating,
  })
  return { state, stats }
}

export function shareText(p: Puzzle, st: GameState): string {
  const label = st.mode === 'daily' ? `#${(st.day ?? 0) + 1}` : 'practice'
  const r = stars(st, p.par)
  const hints = st.hints ? ` and ${st.hints} ${st.hints === 1 ? 'hint' : 'hints'}` : ''
  return `VoidLab Signal ${label}, ${LEVELS[st.level].name}\n${r} of 3 stars: ${st.moves} ${st.moves === 1 ? 'turn' : 'turns'}${hints} (par ${p.par}), ${fmt(st.secs)}`
}

// --- persistence ---

export const SAVE_KEY = 'voidlab:signal'

export interface SignalSave {
  stats: Record<GameMode, Stats>
  daily: GameState | null
  practice: GameState | null
  level: Level
  seen: boolean
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isCount = (v: unknown): v is number => isInt(v) && v >= 0
const isBit = (v: unknown): v is number => v === 0 || v === 1
const isLevel = (v: unknown): v is Level => typeof v === 'string' && (LEVEL_KEYS as readonly string[]).includes(v)

function isStats(v: unknown): v is Stats {
  if (!isRecord(v)) return false
  if (!['solved', 'perfect', 'streak', 'best'].every((k) => isCount(v[k]))) return false
  if (!(v.lastWin === null || isCount(v.lastWin))) return false
  if (!isRecord(v.times)) return false
  return Object.entries(v.times).every(([k, x]) => isLevel(k) && isCount(x))
}

function normalizeStats(s: Stats): Stats {
  const out = blankStats()
  out.solved = s.solved
  out.perfect = s.perfect
  out.streak = s.streak
  out.best = s.best
  out.lastWin = s.lastWin
  for (const k of LEVEL_KEYS) {
    const t = s.times[k]
    if (isCount(t)) out.times[k] = t
  }
  return out
}

export function isState(v: unknown, mode?: GameMode): v is GameState {
  if (!isRecord(v)) return false
  const { level, seed, cur, locked, hist, moves, hints, secs, status, mode: m, day } = v
  if (!isLevel(level)) return false
  if (mode !== undefined && m !== mode) return false
  if (m !== 'daily' && m !== 'practice') return false
  if (m === 'daily' ? !isCount(day) : day !== null) return false
  if (!isCount(seed) || seed > 0xffffffff) return false
  const N = LEVELS[level].n ** 2
  if (!Array.isArray(cur) || cur.length !== N || !cur.every(isBit)) return false
  if (!Array.isArray(locked) || locked.length !== N || !locked.every(isBit)) return false
  if (!Array.isArray(hist) || hist.length > 200 || !hist.every((x) => isCount(x) && x < N)) return false
  if (!isCount(moves) || !isCount(hints) || !isCount(secs)) return false
  return status === 'play' || status === 'won'
}

function sanitizeState(s: GameState): GameState {
  const out: GameState = {
    seed: s.seed,
    level: s.level,
    mode: s.mode,
    day: s.day,
    cur: [...s.cur],
    locked: [...s.locked],
    hist: [...s.hist],
    moves: s.moves,
    hints: s.hints,
    secs: s.secs,
    status: s.status,
  }
  if (s.status === 'won' && s.ended === true) {
    out.ended = true
    if (s.newBest === true) out.newBest = true
  }
  return out
}

export function loadSave(raw: string | null): SignalSave {
  const save: SignalSave = {
    stats: { daily: blankStats(), practice: blankStats() },
    daily: null,
    practice: null,
    level: 'easy',
    seen: false,
  }
  try {
    const o: unknown = raw ? JSON.parse(raw) : null
    if (isRecord(o)) {
      if (isRecord(o.stats)) {
        if (isStats(o.stats.daily)) save.stats.daily = normalizeStats(o.stats.daily)
        if (isStats(o.stats.practice)) save.stats.practice = normalizeStats(o.stats.practice)
      }
      if (isState(o.daily, 'daily')) save.daily = sanitizeState(o.daily)
      if (isState(o.practice, 'practice')) save.practice = sanitizeState(o.practice)
      if (isLevel(o.level)) save.level = o.level
      save.seen = o.seen === true
    }
  } catch {}
  return save
}
