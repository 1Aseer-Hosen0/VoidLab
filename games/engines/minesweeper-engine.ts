import { rand } from './random'

export const LEVEL_KEYS = ['easy', 'medium', 'hard'] as const
export type Level = (typeof LEVEL_KEYS)[number]
export type GameMode = 'daily' | 'practice'
export type GameStatus = 'play' | 'won' | 'lost'

export interface LevelConfig {
  name: string
  c: number
  r: number
  m: number
}

export const LEVELS: Record<Level, LevelConfig> = {
  easy: { name: 'Easy', c: 9, r: 9, m: 10 },
  medium: { name: 'Medium', c: 16, r: 16, m: 40 },
  hard: { name: 'Hard', c: 30, r: 16, m: 99 },
}

// Indexed by Date.getDay(), Sunday first.
export const DAILY_LEVELS: readonly Level[] = ['hard', 'easy', 'easy', 'medium', 'medium', 'medium', 'hard']

/** Seconds added to the clock for a hint that points at a certain move. */
export const HINT_COST = 10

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

const NB = new Map<string, number[][]>()

/** Neighbour indices (up to 8) for every square of a c by r board. */
export function nbs(c: number, r: number): number[][] {
  const key = `${c}x${r}`
  let out = NB.get(key)
  if (!out) {
    out = Array.from({ length: c * r }, (_, i) => {
      const x = i % c
      const y = (i / c) | 0
      const o: number[] = []
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx
          const Y = y + dy
          if ((dx || dy) && X >= 0 && X < c && Y >= 0 && Y < r) o.push(Y * c + X)
        }
      }
      return o
    })
    NB.set(key, out)
  }
  return out
}

const CN = new WeakMap<number[], number[]>()

/** How many mines touch each square (-1 for a mine). Cached per mine layout. */
export function counts(mine: number[], c: number, r: number): number[] {
  const hit = CN.get(mine)
  if (hit) return hit
  const N = nbs(c, r)
  const n = mine.map((x, i) => (x ? -1 : N[i].reduce((a, j) => a + mine[j], 0)))
  CN.set(mine, n)
  return n
}

function lay(c: number, r: number, m: number, rnd: () => number, safe: Set<number>): number[] {
  const cells = shuffle(
    [...Array(c * r).keys()].filter((i) => !safe.has(i)),
    rnd,
  )
  const mine = Array<number>(c * r).fill(0)
  cells.slice(0, m).forEach((i) => {
    mine[i] = 1
  })
  return mine
}

export interface GameState {
  mode: GameMode
  day: number | null
  level: Level
  c: number
  r: number
  m: number
  seed: number
  mine: number[] | null
  /** 0 hidden, 1 open, 2 flagged. */
  st: number[]
  secs: number
  started: boolean
  status: GameStatus
  boom: number
  hints: number
  moves: number
  // Run bookkeeping. Kept with the game so a reload cannot record it twice.
  ended?: boolean
  bv?: number
  rate?: number
  newBest?: boolean
}

/** Opens a square and spreads through empty squares. Flagged squares stay shut. */
function flood(c: number, r: number, mine: number[], start: number, st: number[]): void {
  const N = nbs(c, r)
  const num = counts(mine, c, r)
  const q = [start]
  while (q.length) {
    const i = q.pop() as number
    if (st[i] !== 0) continue
    st[i] = 1
    if (num[i] === 0) q.push(...N[i])
  }
}

export interface NewGameOptions {
  seed: number
  level: Level
  mode: GameMode
  day?: number | null
}

export function newGame({ seed, level, mode, day = null }: NewGameOptions): GameState {
  const { c, r, m } = LEVELS[level]
  const N = c * r
  const s: GameState = {
    mode,
    day,
    level,
    c,
    r,
    m,
    seed,
    mine: null,
    st: Array<number>(N).fill(0),
    secs: 0,
    started: false,
    status: 'play',
    boom: -1,
    hints: 0,
    moves: 0,
  }
  if (mode === 'daily') {
    // The daily board is fixed, and opens on an empty square near the middle so everyone starts the same way.
    const mine = lay(c, r, m, mk(seed), new Set())
    s.mine = mine
    const num = counts(mine, c, r)
    let best = -1
    let bd = Infinity
    for (let i = 0; i < N; i++) {
      if (num[i] === 0) {
        const d = ((i % c) - (c - 1) / 2) ** 2 + (((i / c) | 0) - (r - 1) / 2) ** 2
        if (d < bd) {
          bd = d
          best = i
        }
      }
    }
    if (best < 0) {
      const safe = num.filter((x) => x >= 0)
      best = num.indexOf(Math.min(...safe))
    }
    flood(c, r, mine, best, s.st)
  }
  return s
}

export const restart = (s: GameState): GameState => ({
  ...s,
  st: Array<number>(s.c * s.r).fill(0),
  secs: 0,
  started: false,
  status: 'play',
  boom: -1,
  hints: 0,
  moves: 0,
  ended: false,
  bv: undefined,
  rate: undefined,
  newBest: undefined,
})

function check(n: GameState, mine: number[]): GameState {
  if (n.status === 'play' && n.st.filter((x) => x === 1).length === n.c * n.r - n.m) {
    return { ...n, status: 'won', st: n.st.map((x, i) => (mine[i] ? 2 : x)) }
  }
  return n
}

/** The first click in a practice game is always safe, and so are its neighbours. */
export function reveal(s: GameState, i: number): GameState {
  if (s.status !== 'play' || s.st[i] !== 0) return s
  const n: GameState = { ...s, st: [...s.st], started: true, moves: s.moves + 1 }
  const mine = n.mine ?? lay(n.c, n.r, n.m, mk(n.seed), new Set([i, ...nbs(n.c, n.r)[i]]))
  n.mine = mine
  if (mine[i]) {
    n.st[i] = 1
    n.status = 'lost'
    n.boom = i
    return n
  }
  flood(n.c, n.r, mine, i, n.st)
  return check(n, mine)
}

export function flag(s: GameState, i: number): GameState {
  if (s.status !== 'play' || s.st[i] === 1) return s
  const n: GameState = { ...s, st: [...s.st] }
  n.st[i] = s.st[i] === 2 ? 0 : 2
  if (s.mine) n.started = true
  return n
}

/** On a number whose flags add up, open everything else around it. */
export function chord(s: GameState, i: number): GameState {
  const mine = s.mine
  if (s.status !== 'play' || s.st[i] !== 1 || !mine) return s
  const num = counts(mine, s.c, s.r)[i]
  const N = nbs(s.c, s.r)[i]
  if (num <= 0 || N.filter((j) => s.st[j] === 2).length !== num) return s
  const hidden = N.filter((j) => s.st[j] === 0)
  if (!hidden.length) return s
  const n: GameState = { ...s, st: [...s.st], started: true, moves: s.moves + 1 }
  for (const j of hidden) {
    if (mine[j]) {
      n.st[j] = 1
      n.status = 'lost'
      n.boom = j
    } else {
      flood(n.c, n.r, mine, j, n.st)
    }
  }
  return n.status === 'lost' ? n : check(n, mine)
}

export const flagsLeft = (s: GameState): number => s.m - s.st.filter((x) => x === 2).length

export const pos = (i: number, c: number): string => `row ${((i / c) | 0) + 1}, column ${(i % c) + 1}`

export interface Deduction {
  i: number
  safe: boolean
  why: string
}

/** A move that is certain from the numbers on the board, with the reason. */
export function deduce(s: GameState): Deduction | null {
  const { c, r } = s
  const mine = s.mine
  if (!mine) return null
  const N = nbs(c, r)
  const num = counts(mine, c, r)
  const out: Deduction[] = []
  for (let i = 0; i < c * r; i++) {
    if (s.st[i] === 2 && !mine[i]) {
      return { i, safe: true, why: `The flag at ${pos(i, c)} is in the wrong place. That square is safe.` }
    }
  }
  const cons: { i: number; U: number[]; v: number }[] = []
  for (let i = 0; i < c * r; i++) {
    if (s.st[i] !== 1 || num[i] <= 0) continue
    const U = N[i].filter((j) => s.st[j] !== 1)
    const known = U.filter((j) => s.st[j] === 2).length
    const U2 = U.filter((j) => s.st[j] !== 2)
    if (!U2.length) continue
    const v = num[i] - known
    cons.push({ i, U: U2, v })
    if (v === 0) {
      U2.forEach((j) =>
        out.push({
          i: j,
          safe: true,
          why: `The ${num[i]} at ${pos(i, c)} already has all ${num[i]} of its mines flagged, so the other squares around it are safe.`,
        }),
      )
    } else if (v === U2.length) {
      U2.forEach((j) =>
        out.push({
          i: j,
          safe: false,
          why: `The ${num[i]} at ${pos(i, c)} has exactly ${v} unopened ${v === 1 ? 'square' : 'squares'} left around it, so ${v === 1 ? 'it is a mine' : 'they are all mines'}.`,
        }),
      )
    }
  }
  for (const a of cons) {
    for (const b of cons) {
      if (a === b || a.U.length >= b.U.length || !a.U.every((j) => b.U.includes(j))) continue
      const diff = b.U.filter((j) => !a.U.includes(j))
      if (b.v === a.v) {
        diff.forEach((j) =>
          out.push({
            i: j,
            safe: true,
            why: `Compare the ${num[a.i]} at ${pos(a.i, c)} with the ${num[b.i]} at ${pos(b.i, c)}. The first covers part of the second and needs the same number of mines, so the extra squares are safe.`,
          }),
        )
      } else if (b.v - a.v === diff.length) {
        diff.forEach((j) =>
          out.push({
            i: j,
            safe: false,
            why: `Compare the ${num[a.i]} at ${pos(a.i, c)} with the ${num[b.i]} at ${pos(b.i, c)}. The second needs ${diff.length} more ${diff.length === 1 ? 'mine' : 'mines'} than the first, and only these ${diff.length === 1 ? 'square is' : 'squares are'} left, so ${diff.length === 1 ? 'it is a mine' : 'they are all mines'}.`,
          }),
        )
      }
    }
  }
  return out.find((d) => d.safe) || out.find((d) => !d.safe && s.st[d.i] === 0) || null
}

export interface HintResult {
  state: GameState
  /** Square index, or -1 when the hint is only advice. */
  i: number
  safe?: boolean
  why: string
}

export function hint(s: GameState): HintResult | null {
  if (s.status !== 'play') return null
  if (!s.mine) {
    return { state: s, i: -1, why: 'Open any square to start. Your first click is always safe.' }
  }
  const d = deduce(s)
  if (!d) {
    return {
      state: s,
      i: -1,
      why: 'There is no certain move from the numbers on the board. Try a square away from the numbers, or pick the one that looks safest.',
    }
  }
  return {
    state: { ...s, hints: s.hints + 1, secs: s.secs + HINT_COST, started: true },
    i: d.i,
    safe: d.safe,
    why: d.why,
  }
}

/** 3BV: the fewest clicks that could solve this board. */
export function bv(mine: number[], c: number, r: number): number {
  const N = nbs(c, r)
  const num = counts(mine, c, r)
  const seen = Array<number>(c * r).fill(0)
  let n = 0
  for (let i = 0; i < c * r; i++) {
    if (num[i] !== 0 || seen[i]) continue
    n++
    const q = [i]
    seen[i] = 1
    while (q.length) {
      const k = q.pop() as number
      for (const j of N[k]) {
        if (num[j] === 0 && !seen[j]) {
          seen[j] = 1
          q.push(j)
        }
      }
    }
  }
  for (let i = 0; i < c * r; i++) {
    if (num[i] > 0 && !N[i].some((j) => num[j] === 0)) n++
  }
  return n
}

// --- stats ---

export interface Stats {
  played: number
  won: number
  streak: number
  best: number
  lastWin: number | null
  times: Partial<Record<Level, number>>
  rates: Partial<Record<Level, number>>
}

export const blankStats = (): Stats => ({
  played: 0,
  won: 0,
  streak: 0,
  best: 0,
  lastWin: null,
  times: {},
  rates: {},
})

export interface RecordInput {
  won: boolean
  level: Level
  secs: number
  day: number | null
  daily: boolean
  rate?: number
}

export function record(s: Stats, r: RecordInput): Stats {
  const rate = r.rate ?? 0
  const n: Stats = { ...s, times: { ...s.times }, rates: { ...s.rates }, played: s.played + 1 }
  if (r.won) {
    n.won++
    n.streak = r.daily ? (r.day !== null && s.lastWin === r.day - 1 ? s.streak + 1 : 1) : s.streak + 1
    n.best = Math.max(n.best, n.streak)
    if (r.daily && r.day !== null) n.lastWin = r.day
    const prevTime = n.times[r.level]
    if (prevTime === undefined || r.secs < prevTime) n.times[r.level] = r.secs
    const prevRate = n.rates[r.level]
    if (prevRate === undefined || rate > prevRate) n.rates[r.level] = rate
  } else {
    n.streak = 0
  }
  return n
}

export const liveStreak = (s: Stats, day: number, daily: boolean): number =>
  daily && s.lastWin !== null && s.lastWin < day - 1 ? 0 : s.streak

export const fmt = (t: number): string =>
  `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`

export function levelLabel(s: GameState): string {
  const name = LEVELS[s.level].name
  return s.mode === 'daily' ? `Daily #${(s.day ?? 0) + 1}, ${name}` : name
}

export interface FinishResult {
  state: GameState
  stats: Stats
  won: boolean
}

/** Records a finished game once and stamps the result details onto the state. */
export function finish(st: GameState, mode: GameMode, prev: Stats): FinishResult {
  const won = st.status === 'won'
  const b = won && st.mine ? bv(st.mine, st.c, st.r) : 0
  const rate = won ? b / Math.max(1, st.secs) : 0
  const before = prev.times[st.level]
  const newBest = won && (before === undefined || st.secs < before)
  const state: GameState = { ...st, ended: true, bv: b, rate, newBest }
  const stats = record(prev, { won, level: st.level, secs: st.secs, day: st.day, daily: mode === 'daily', rate })
  return { state, stats, won }
}

export function shareText(st: GameState): string {
  const label = st.mode === 'daily' ? `#${(st.day ?? 0) + 1}` : 'practice'
  return `VoidLab Minesweeper ${label}, ${LEVELS[st.level].name}\nCleared in ${fmt(st.secs)} at ${(st.rate ?? 0).toFixed(2)} 3BV per second, with ${st.hints} ${st.hints === 1 ? 'hint' : 'hints'}.`
}

// --- persistence ---

export interface Prefs {
  chord: boolean
  ask: boolean
}

export interface MinesweeperSave {
  stats: Record<GameMode, Stats>
  daily: GameState | null
  practice: GameState | null
  level: Level
  prefs: Prefs
  seen: boolean
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isCount = (v: unknown): v is number => isInt(v) && v >= 0
const isLevel = (v: unknown): v is Level => typeof v === 'string' && (LEVEL_KEYS as readonly string[]).includes(v)

const isStats = (v: unknown): v is Stats => {
  if (!isRecord(v)) return false
  if (!['played', 'won', 'streak', 'best'].every((k) => isCount(v[k]))) return false
  if (!(v.lastWin === null || isCount(v.lastWin))) return false
  if (!isRecord(v.times) || !isRecord(v.rates)) return false
  const entries = (o: Record<string, unknown>) =>
    Object.entries(o).every(([k, x]) => isLevel(k) && typeof x === 'number' && Number.isFinite(x) && x >= 0)
  return entries(v.times) && entries(v.rates)
}

function normalizeStats(s: Stats): Stats {
  const out = blankStats()
  out.played = s.played
  out.won = s.won
  out.streak = s.streak
  out.best = s.best
  out.lastWin = s.lastWin
  for (const k of LEVEL_KEYS) {
    const t = s.times[k]
    if (isCount(t)) out.times[k] = t
    const r = s.rates[k]
    if (typeof r === 'number' && Number.isFinite(r) && r >= 0) out.rates[k] = r
  }
  return out
}

export function isState(v: unknown): v is GameState {
  if (!isRecord(v)) return false
  const { mode, day, level, c, r, m, seed, mine, st, secs, started, status, boom, hints, moves } = v
  if (mode !== 'daily' && mode !== 'practice') return false
  if (mode === 'daily' ? !isCount(day) : day !== null) return false
  if (!isLevel(level)) return false
  const cfg = LEVELS[level]
  if (c !== cfg.c || r !== cfg.r || m !== cfg.m) return false
  if (!isCount(seed)) return false
  const N = cfg.c * cfg.r
  if (!Array.isArray(st) || st.length !== N || !st.every((x) => x === 0 || x === 1 || x === 2)) return false
  if (mine !== null) {
    if (!Array.isArray(mine) || mine.length !== N || !mine.every((x) => x === 0 || x === 1)) return false
    if (mine.reduce((a: number, b: number) => a + b, 0) !== cfg.m) return false
  }
  if (!isCount(secs) || typeof started !== 'boolean') return false
  if (status !== 'play' && status !== 'won' && status !== 'lost') return false
  if (!isInt(boom) || boom < -1 || boom >= N) return false
  if (!isCount(hints) || !isCount(moves)) return false

  const opened = st.filter((x) => x === 1).length
  if (mine === null) {
    // No mines are laid until the first practice click, so nothing can be open or finished yet.
    if (opened > 0 || status !== 'play' || boom !== -1) return false
  } else {
    if (status === 'won') {
      if (opened !== N - cfg.m) return false
      if (!mine.every((x: number, i: number) => !x || st[i] === 2)) return false
    } else if (status === 'lost') {
      if (boom < 0 || mine[boom] !== 1 || st[boom] !== 1) return false
      if (opened >= N - cfg.m) return false
    } else {
      if (boom !== -1 || opened >= N - cfg.m) return false
    }
  }
  return true
}

function sanitizeState(s: GameState): GameState {
  const raw = s as unknown as Record<string, unknown>
  const finished = s.status !== 'play'
  return {
    ...s,
    mine: s.mine ? [...s.mine] : null,
    st: [...s.st],
    ended: finished ? raw.ended === true : false,
    bv: finished && isCount(raw.bv) ? raw.bv : undefined,
    rate: finished && typeof raw.rate === 'number' && Number.isFinite(raw.rate) && raw.rate >= 0 ? raw.rate : undefined,
    newBest: finished && raw.newBest === true,
  }
}

export function loadSave(raw: string | null): MinesweeperSave {
  const save: MinesweeperSave = {
    stats: { daily: blankStats(), practice: blankStats() },
    daily: null,
    practice: null,
    level: 'easy',
    prefs: { chord: true, ask: true },
    seen: false,
  }
  try {
    const o: unknown = raw ? JSON.parse(raw) : null
    if (isRecord(o)) {
      if (isRecord(o.stats)) {
        const daily = o.stats.daily
        const practice = o.stats.practice
        if (isStats(daily)) save.stats.daily = normalizeStats(daily)
        if (isStats(practice)) save.stats.practice = normalizeStats(practice)
      }
      if (isState(o.daily) && o.daily.mode === 'daily') save.daily = sanitizeState(o.daily)
      if (isState(o.practice) && o.practice.mode === 'practice') save.practice = sanitizeState(o.practice)
      if (isLevel(o.level)) save.level = o.level
      if (isRecord(o.prefs)) {
        if (typeof o.prefs.chord === 'boolean') save.prefs.chord = o.prefs.chord
        if (typeof o.prefs.ask === 'boolean') save.prefs.ask = o.prefs.ask
      }
      save.seen = o.seen === true
    }
  } catch {}
  return save
}
