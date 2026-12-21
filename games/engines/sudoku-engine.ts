import { rand } from './random'

export const MAX_MISTAKES = 3
export const MAX_HINTS = 3

export const LEVEL_KEYS = ['easy', 'medium', 'hard', 'expert', 'master', 'extreme'] as const
export type Level = (typeof LEVEL_KEYS)[number]
export type GameMode = 'daily' | 'practice'
export type GameStatus = 'play' | 'won' | 'lost'

export interface LevelConfig {
  name: string
  clues: number
  m: number
}

export const LEVELS: Record<Level, LevelConfig> = {
  easy: { name: 'Easy', clues: 40, m: 1 },
  medium: { name: 'Medium', clues: 34, m: 2 },
  hard: { name: 'Hard', clues: 30, m: 3 },
  expert: { name: 'Expert', clues: 27, m: 4 },
  master: { name: 'Master', clues: 25, m: 5 },
  extreme: { name: 'Extreme', clues: 23, m: 6 },
}

// Indexed by Date.getDay(), Sunday first.
export const DAILY_LEVELS: readonly Level[] = ['master', 'easy', 'medium', 'medium', 'hard', 'hard', 'expert']

export const LEVEL_KEYS_ORDER: readonly Level[] = LEVEL_KEYS

const EPOCH_UTC = Date.UTC(2026, 0, 1)
const DAY_MS = 86_400_000

export const dayNum = (d: Date): number =>
  Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH_UTC) / DAY_MS)

export const dailyLevelFor = (d: Date): Level => DAILY_LEVELS[d.getDay()]

export const dailySeed = (day: number, level: Level): number =>
  ((day + 1) * 2654435761 + LEVEL_KEYS.indexOf(level) * 97) >>> 0

export const randomSeed = (rng: () => number = Math.random): number => (rng() * 4294967296) >>> 0

const IDX: number[] = Array.from({ length: 81 }, (_, i) => i)
const BOX: number[] = IDX.map((i) => 3 * ((i / 27) | 0) + (((i % 9) / 3) | 0))

export interface Unit {
  name: string
  cells: number[]
}

export const UNITS: Unit[] = Array.from({ length: 9 }, (_, k) => [
  { name: `row ${k + 1}`, cells: Array.from({ length: 9 }, (_, c) => k * 9 + c) },
  { name: `column ${k + 1}`, cells: Array.from({ length: 9 }, (_, r) => r * 9 + k) },
  { name: `box ${k + 1}`, cells: IDX.filter((i) => BOX[i] === k) },
]).flat()

export const PEERS: number[][] = IDX.map((i) =>
  IDX.filter(
    (j) =>
      j !== i &&
      (((j / 9) | 0) === ((i / 9) | 0) || j % 9 === i % 9 || BOX[j] === BOX[i]),
  ),
)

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

const bits = (m: number): number => {
  let n = 0
  while (m) {
    m &= m - 1
    n++
  }
  return n
}

const one = (x: number): boolean => x > 0 && !(x & (x - 1))
const dig = (x: number): number => 31 - Math.clz32(x)

export interface SolveResult {
  count: number
  sol: number[] | null
}

/** Counts solutions up to `limit` and returns the first one. */
export function solve(g: number[], limit = 1, rnd: (() => number) | null = null): SolveResult {
  const R: number[] = Array(9).fill(0)
  const C: number[] = Array(9).fill(0)
  const X: number[] = Array(9).fill(0)
  const a = g.slice()
  for (let i = 0; i < 81; i++) {
    if (a[i]) {
      const b = 1 << a[i]
      const r = (i / 9) | 0
      const c = i % 9
      if (R[r] & b || C[c] & b || X[BOX[i]] & b) return { count: 0, sol: null }
      R[r] |= b
      C[c] |= b
      X[BOX[i]] |= b
    }
  }
  let count = 0
  let sol: number[] | null = null
  const rec = () => {
    let best = -1
    let bm = 0
    let bn = 10
    for (let i = 0; i < 81; i++) {
      if (!a[i]) {
        const m = ~(R[(i / 9) | 0] | C[i % 9] | X[BOX[i]]) & 0x3fe
        const n = bits(m)
        if (n < bn) {
          bn = n
          best = i
          bm = m
          if (n <= 1) break
        }
      }
    }
    if (best < 0) {
      count++
      if (!sol) sol = a.slice()
      return
    }
    if (bn === 0) return
    const ds: number[] = []
    for (let d = 1; d <= 9; d++) if ((bm >> d) & 1) ds.push(d)
    if (rnd) shuffle(ds, rnd)
    const r = (best / 9) | 0
    const c = best % 9
    const x = BOX[best]
    for (const d of ds) {
      const b = 1 << d
      a[best] = d
      R[r] |= b
      C[c] |= b
      X[x] |= b
      rec()
      a[best] = 0
      R[r] &= ~b
      C[c] &= ~b
      X[x] &= ~b
      if (count >= limit) return
    }
  }
  rec()
  return { count, sol }
}

/** Which digits can still go in each empty cell. */
export function masks(a: number[]): number[] {
  const R: number[] = Array(9).fill(0)
  const C: number[] = Array(9).fill(0)
  const X: number[] = Array(9).fill(0)
  for (let i = 0; i < 81; i++) {
    if (a[i]) {
      const b = 1 << a[i]
      R[(i / 9) | 0] |= b
      C[i % 9] |= b
      X[BOX[i]] |= b
    }
  }
  return a.map((v, i) => (v ? 0 : ~(R[(i / 9) | 0] | C[i % 9] | X[BOX[i]]) & 0x3fe))
}

export type SingleMove =
  | { i: number; d: number; kind: 'naked' }
  | { i: number; d: number; kind: 'hidden'; unit: string }

/** The next move a person can find by simple logic. */
export function nextSingle(a: number[]): SingleMove | null {
  const m = masks(a)
  for (let i = 0; i < 81; i++) if (!a[i] && one(m[i])) return { i, d: dig(m[i]), kind: 'naked' }
  for (const u of UNITS) {
    for (let d = 1; d <= 9; d++) {
      if (u.cells.some((j) => a[j] === d)) continue
      const spots = u.cells.filter((j) => !a[j] && (m[j] >> d) & 1)
      if (spots.length === 1) return { i: spots[0], d, kind: 'hidden', unit: u.name }
    }
  }
  return null
}

export function singlesSolvable(g: number[]): boolean {
  const a = g.slice()
  let s: SingleMove | null
  while ((s = nextSingle(a))) a[s.i] = s.d
  return a.every(Boolean)
}

/** A short reason a cell has to be d, using only the correct numbers on the board. */
export function why(a: number[], i: number, d: number): string {
  const m = masks(a)
  if (one(m[i])) return `Every other number already appears in this cell\u2019s row, column or box, so only ${d} fits.`
  for (const u of UNITS) {
    if (
      u.cells.includes(i) &&
      !u.cells.some((j) => a[j] === d) &&
      u.cells.filter((j) => !a[j] && (m[j] >> d) & 1).length === 1
    ) {
      return `${d} can only go in this one cell of ${u.name}.`
    }
  }
  return `This one needs deeper logic, so the hint shows the answer: ${d}.`
}

/** Removes numbers one by one while the puzzle keeps exactly one solution. */
function carve(sol: number[], target: number, rnd: () => number): number[] {
  const g = sol.slice()
  let clues = 81
  for (const i of shuffle(IDX.slice(), rnd)) {
    if (clues <= target) break
    const v = g[i]
    g[i] = 0
    if (solve(g, 2).count === 1) clues--
    else g[i] = v
  }
  return g
}

export interface Puzzle {
  puzzle: number[]
  solution: number[]
}

export function makePuzzle(seed: number, level: Level): Puzzle {
  const rnd = mk(seed)
  const cfg = LEVELS[level]
  const solution = solve(Array<number>(81).fill(0), 1, rnd).sol
  if (!solution) throw new Error('Could not build a Sudoku solution')
  // Easy and Medium only need simple logic, Expert and above need more, Hard is left open.
  const need: boolean | null = cfg.m <= 2 ? true : cfg.m >= 4 ? false : null
  let puzzle = carve(solution, cfg.clues, rnd)
  if (need !== null && singlesSolvable(puzzle) !== need) {
    for (let t = 1; t < 40; t++) {
      const p = carve(solution, cfg.clues, rnd)
      if (singlesSolvable(p) === need) {
        puzzle = p
        break
      }
    }
  }
  return { puzzle, solution }
}

export interface HistEntry {
  v: number[]
  n: number[]
}

export interface Stats {
  played: number
  won: number
  streak: number
  best: number
  lastWin: number | null
  times: Partial<Record<Level, number>>
}

export interface Prefs {
  auto: boolean
  hl: boolean
  ask: boolean
}

export interface SudokuState {
  mode: GameMode
  day: number | null
  level: Level
  puzzle: number[]
  solution: number[]
  v: number[]
  n: number[]
  hist: HistEntry[]
  mistakes: number
  hints: number
  secs: number
  score: number
  status: GameStatus
  second: boolean
  last: number
  // Run bookkeeping. Kept with the game so a reload cannot bank or record it twice.
  ended?: boolean
  newBest?: boolean
  banked?: boolean
  bankedAmt?: number
  pre?: Stats
}

export interface SudokuSave {
  stats: Record<GameMode, Stats>
  total: number
  daily: SudokuState | null
  practice: SudokuState | null
  level: Level
  prefs: Prefs
  seen: boolean
}

export interface NewGameOptions {
  seed: number
  level: Level
  mode: GameMode
  day?: number | null
}

export const newGame = ({ seed, level, mode, day = null }: NewGameOptions): SudokuState => {
  const { puzzle, solution } = makePuzzle(seed, level)
  return {
    mode,
    day,
    level,
    puzzle,
    solution,
    v: [...puzzle],
    n: Array<number>(81).fill(0),
    hist: [],
    mistakes: 0,
    hints: 0,
    secs: 0,
    score: 0,
    status: 'play',
    second: false,
    last: -1,
  }
}

export const restart = (st: SudokuState): SudokuState => ({
  ...st,
  v: [...st.puzzle],
  n: Array<number>(81).fill(0),
  hist: [],
  mistakes: 0,
  hints: 0,
  secs: 0,
  score: 0,
  status: 'play',
  second: false,
  last: -1,
  ended: false,
  newBest: false,
  banked: false,
  bankedAmt: undefined,
  pre: undefined,
})

export const solved = (s: SudokuState): boolean => s.v.every((x, i) => x === s.solution[i])

export const progress = (s: SudokuState): number => s.v.filter((x, i) => x === s.solution[i]).length

export const digitDone = (s: SudokuState, d: number): boolean =>
  s.v.filter((x, i) => x === d && s.solution[i] === d).length === 9

export const doneUnits = (s: SudokuState): boolean[] =>
  UNITS.map((u) => u.cells.every((i) => s.v[i] === s.solution[i]))

/** The score is worked out from the board, so undoing a move can never be used to farm points. */
export function calc(s: SudokuState): number {
  const m = LEVELS[s.level].m
  const placed = s.v.filter((x, i) => x && x === s.solution[i] && !s.puzzle[i]).length
  const units = doneUnits(s).filter(Boolean).length
  let sc = placed * 10 * m + units * 30 * m - s.mistakes * 20 - s.hints * 30
  if (s.status === 'won') sc += 300 * m + Math.max(0, 150 + 150 * m - s.secs)
  return Math.max(0, sc)
}

const push = (s: SudokuState): HistEntry[] => [
  ...s.hist.slice(-99),
  { v: [...s.v], n: [...s.n] },
]

function settle(s: SudokuState): SudokuState {
  const status: GameStatus = solved(s) ? 'won' : s.mistakes >= MAX_MISTAKES ? 'lost' : s.status
  const next = { ...s, status }
  return { ...next, score: calc(next) }
}

export type EnterResult = 'ok' | 'wrong' | 'none'

export function enter(
  st: SudokuState,
  i: number,
  d: number,
  opts: { auto?: boolean } = {},
): { state: SudokuState; result: EnterResult } {
  const auto = opts.auto ?? true
  if (
    st.status !== 'play' ||
    !Number.isInteger(i) ||
    i < 0 ||
    i > 80 ||
    !Number.isInteger(d) ||
    d < 1 ||
    d > 9 ||
    st.puzzle[i] ||
    st.v[i] === d ||
    (st.v[i] && st.v[i] === st.solution[i])
  ) {
    return { state: st, result: 'none' }
  }
  const s: SudokuState = { ...st, hist: push(st), v: [...st.v], n: [...st.n] }
  const ok = st.solution[i] === d
  s.v[i] = d
  s.n[i] = 0
  if (ok) {
    if (auto) for (const j of PEERS[i]) s.n[j] &= ~(1 << d)
  } else {
    s.mistakes++
    s.last = i
  }
  return { state: settle(s), result: ok ? 'ok' : 'wrong' }
}

export function note(st: SudokuState, i: number, d: number): SudokuState {
  if (
    st.status !== 'play' ||
    !Number.isInteger(i) ||
    i < 0 ||
    i > 80 ||
    !Number.isInteger(d) ||
    d < 1 ||
    d > 9 ||
    st.v[i]
  ) {
    return st
  }
  const s: SudokuState = { ...st, hist: push(st), n: [...st.n] }
  s.n[i] ^= 1 << d
  return s
}

export function erase(st: SudokuState, i: number): SudokuState {
  if (
    st.status !== 'play' ||
    !Number.isInteger(i) ||
    i < 0 ||
    i > 80 ||
    st.puzzle[i] ||
    (st.v[i] && st.v[i] === st.solution[i]) ||
    (!st.v[i] && !st.n[i])
  ) {
    return st
  }
  const s: SudokuState = { ...st, hist: push(st), v: [...st.v], n: [...st.n] }
  s.v[i] = 0
  s.n[i] = 0
  return s
}

/** Mistakes already made stay counted. */
export function undo(st: SudokuState): SudokuState {
  if (st.status !== 'play' || !st.hist.length) return st
  const h = st.hist[st.hist.length - 1]
  const s: SudokuState = {
    ...st,
    v: [...h.v],
    n: [...h.n],
    hist: st.hist.slice(0, -1),
  }
  return { ...s, score: calc(s) }
}

export interface HintResult {
  state: SudokuState
  i: number
  d: number
  reason: string
}

export function hint(st: SudokuState, sel = -1): HintResult | null {
  if (st.status !== 'play' || st.hints >= MAX_HINTS) return null
  const known = st.v.map((x, i) => (x === st.solution[i] ? x : 0))
  let i = sel >= 0 && sel < 81 && !known[sel] ? sel : -1
  if (i < 0) {
    const s = nextSingle(known)
    i = s ? s.i : known.indexOf(0)
  }
  if (i < 0) return null
  const d = st.solution[i]
  const reason = why(known, i, d)
  const s: SudokuState = { ...st, hist: push(st), v: [...st.v], n: [...st.n], hints: st.hints + 1 }
  s.v[i] = d
  s.n[i] = 0
  for (const j of PEERS[i]) s.n[j] &= ~(1 << d)
  return { state: settle(s), i, d, reason }
}

/** One free retry per game: the last wrong number is removed and play continues. */
export function secondChance(st: SudokuState): SudokuState {
  if (st.status !== 'lost' || st.second) return st
  const s: SudokuState = {
    ...st,
    hist: push(st),
    v: [...st.v],
    n: [...st.n],
    status: 'play',
    second: true,
    mistakes: MAX_MISTAKES - 1,
  }
  if (s.last >= 0 && s.v[s.last] !== s.solution[s.last]) s.v[s.last] = 0
  return { ...s, score: calc(s) }
}

export const blankStats = (): Stats => ({
  played: 0,
  won: 0,
  streak: 0,
  best: 0,
  lastWin: null,
  times: {},
})

export interface RecordInput {
  won: boolean
  level: Level
  secs: number
  day: number | null
  daily: boolean
}

export function record(s: Stats, r: RecordInput): Stats {
  const n: Stats = { ...s, times: { ...s.times }, played: s.played + 1 }
  if (r.won) {
    n.won++
    n.streak = r.daily ? (r.day !== null && s.lastWin === r.day - 1 ? s.streak + 1 : 1) : s.streak + 1
    n.best = Math.max(s.best, n.streak)
    if (r.daily && r.day !== null) n.lastWin = r.day
    const prev = n.times[r.level]
    if (prev === undefined || r.secs < prev) n.times[r.level] = r.secs
  } else {
    n.streak = 0
  }
  return n
}

export const liveStreak = (s: Stats, day: number, daily: boolean): number =>
  daily && s.lastWin !== null && s.lastWin < day - 1 ? 0 : s.streak

export const fmt = (t: number): string =>
  `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`

export const levelLabel = (s: SudokuState): string =>
  s.mode === 'daily' ? `Daily #${(s.day ?? 0) + 1}, ${LEVELS[s.level].name}` : LEVELS[s.level].name

export function shareText(st: SudokuState): string {
  const label = st.mode === 'daily' ? `#${(st.day ?? 0) + 1}` : 'practice'
  return `VoidLab Sudoku ${label}, ${LEVELS[st.level].name}\nSolved in ${fmt(st.secs)} with ${st.mistakes} ${st.mistakes === 1 ? 'mistake' : 'mistakes'} and ${st.hints} ${st.hints === 1 ? 'hint' : 'hints'}.\nScore ${st.score}`
}

// --- persistence ---

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isCount = (v: unknown): v is number => isInt(v) && v >= 0
const isLevel = (v: unknown): v is Level => typeof v === 'string' && (LEVEL_KEYS as readonly string[]).includes(v)

const isNumArray = (v: unknown, len: number, min: number, max: number): v is number[] =>
  Array.isArray(v) && v.length === len && v.every((x) => isInt(x) && x >= min && x <= max)

function isSolution(a: unknown): a is number[] {
  if (!isNumArray(a, 81, 1, 9)) return false
  const R: number[] = Array(9).fill(0)
  const C: number[] = Array(9).fill(0)
  const X: number[] = Array(9).fill(0)
  for (let i = 0; i < 81; i++) {
    const b = 1 << a[i]
    const r = (i / 9) | 0
    const c = i % 9
    const x = BOX[i]
    if (R[r] & b || C[c] & b || X[x] & b) return false
    R[r] |= b
    C[c] |= b
    X[x] |= b
  }
  return true
}

const isStats = (v: unknown): v is Stats => {
  if (!isRecord(v)) return false
  if (!['played', 'won', 'streak', 'best'].every((k) => isCount(v[k]))) return false
  if (!(v.lastWin === null || isCount(v.lastWin))) return false
  if (!isRecord(v.times)) return false
  return Object.values(v.times).every((x) => isCount(x))
}

function normalizeStats(s: Stats): Stats {
  const times: Partial<Record<Level, number>> = {}
  for (const k of LEVEL_KEYS) {
    const t = s.times[k]
    if (isCount(t)) times[k] = t
  }
  return { played: s.played, won: s.won, streak: s.streak, best: s.best, lastWin: s.lastWin, times }
}

export function isState(v: unknown): v is SudokuState {
  if (!isRecord(v)) return false
  const { mode, day, level, puzzle, solution, hist, mistakes, hints, secs, score, status, second, last } = v
  const vals = v.v
  const notes = v.n
  if (mode !== 'daily' && mode !== 'practice') return false
  if (mode === 'daily' ? !isCount(day) : day !== null) return false
  if (!isLevel(level)) return false
  if (!isSolution(solution)) return false
  if (!isNumArray(puzzle, 81, 0, 9)) return false
  if (!isNumArray(vals, 81, 0, 9)) return false
  if (!isNumArray(notes, 81, 0, 1023)) return false
  if (!Array.isArray(hist) || hist.length > 100) return false
  if (!hist.every((h) => isRecord(h) && isNumArray(h.v, 81, 0, 9) && isNumArray(h.n, 81, 0, 1023))) return false
  if (!isCount(mistakes) || mistakes > MAX_MISTAKES) return false
  if (!isCount(hints) || hints > MAX_HINTS) return false
  if (!isCount(secs) || !isCount(score)) return false
  if (status !== 'play' && status !== 'won' && status !== 'lost') return false
  if (typeof second !== 'boolean') return false
  if (!isInt(last) || last < -1 || last > 80) return false
  for (let i = 0; i < 81; i++) {
    if (puzzle[i] && (puzzle[i] !== solution[i] || vals[i] !== puzzle[i])) return false
  }
  if (status === 'won' && !vals.every((x, i) => x === solution[i])) return false
  if (status === 'lost' && mistakes < MAX_MISTAKES) return false
  if (status === 'play' && mistakes >= MAX_MISTAKES) return false
  return true
}

function sanitizeState(s: SudokuState): SudokuState {
  const raw = s as unknown as Record<string, unknown>
  const out: SudokuState = {
    ...s,
    puzzle: [...s.puzzle],
    solution: [...s.solution],
    v: [...s.v],
    n: [...s.n],
    hist: s.hist.map((h) => ({ v: [...h.v], n: [...h.n] })),
    ended: raw.ended === true,
    newBest: raw.newBest === true,
    banked: false,
    bankedAmt: undefined,
    pre: undefined,
  }
  if (raw.banked === true && isCount(raw.bankedAmt)) {
    out.banked = true
    out.bankedAmt = raw.bankedAmt
  }
  if (isStats(raw.pre)) out.pre = normalizeStats(raw.pre)
  return out
}

export function loadSave(raw: string | null): SudokuSave {
  const save: SudokuSave = {
    stats: { daily: blankStats(), practice: blankStats() },
    total: 0,
    daily: null,
    practice: null,
    level: 'easy',
    prefs: { auto: true, hl: true, ask: true },
    seen: false,
  }
  try {
    const o: unknown = raw ? JSON.parse(raw) : null
    if (!isRecord(o)) return save
    if (isRecord(o.stats)) {
      if (isStats(o.stats.daily)) save.stats.daily = normalizeStats(o.stats.daily)
      if (isStats(o.stats.practice)) save.stats.practice = normalizeStats(o.stats.practice)
    }
    if (isState(o.daily) && o.daily.mode === 'daily') save.daily = sanitizeState(o.daily)
    if (isState(o.practice) && o.practice.mode === 'practice') save.practice = sanitizeState(o.practice)
    if (isCount(o.total)) save.total = o.total
    if (o.seen === true) save.seen = true
    if (isLevel(o.level)) save.level = o.level
    if (isRecord(o.prefs)) {
      if (typeof o.prefs.auto === 'boolean') save.prefs.auto = o.prefs.auto
      if (typeof o.prefs.hl === 'boolean') save.prefs.hl = o.prefs.hl
      if (typeof o.prefs.ask === 'boolean') save.prefs.ask = o.prefs.ask
    }
  } catch {}
  return save
}
