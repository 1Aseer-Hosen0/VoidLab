import { rand } from './random'

/* Drop Four: rules, computer players and the daily puzzle. Pure functions, no DOM. */

export type Player = 1 | 2
export type Shift = 'L' | 'R'
export type Move = number | Shift
export type GameStatus = 'play' | 'won' | 'lost' | 'draw'
export type DailyStatus = 'play' | 'solved' | 'failed'
export type GameMode = 'daily' | 'practice'

export const OPPONENTS = {
  rookie: { name: 'Pip', note: 'Plays fast and makes human mistakes' },
  warden: { name: 'Warden', note: 'Blocks everything it can see' },
  oracle: { name: 'Oracle', note: 'Plans many moves ahead' },
} as const

export type OpponentKey = keyof typeof OPPONENTS
export const OPPONENT_KEYS = ['rookie', 'warden', 'oracle'] as const

export interface Board {
  w: number
  h: number
  /** Row-major cells. Row 0 is the bottom row. 0 empty, 1 you, 2 computer. */
  c: number[]
}

export interface GameState {
  b: Board
  turn: Player
  /** Shifts left, indexed by player: shifts[1] and shifts[2]. */
  shifts: [number, number, number]
  status: GameStatus
  line: number[] | null
  last: number
  n: number
}

export interface Puzzle {
  b: Board
  answer: number
}

export const dayNum = (d: Date): number =>
  Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 0, 1)) / 86_400_000)

export const dailySeed = (day: number): number => ((day + 1) * 2654435761) >>> 0

/** Mulberry32 with the same sequence as the prototype, backed by the shared helper. */
export const mk = (seed: number): (() => number) => {
  let s = seed | 0
  return () => {
    const [value, next] = rand(s)
    s = next
    return value
  }
}

export interface LineSet {
  all: number[][]
  through: number[][][]
}

const LINES: Record<string, LineSet> = {}

/** Every run of four on a w by h board, and the runs through each cell. */
export function lines(w: number, h: number): LineSet {
  const k = `${w}x${h}`
  const hit = LINES[k]
  if (hit) return hit
  const all: number[][] = []
  const through: number[][][] = Array.from({ length: w * h }, () => [])
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [1, 1],
        [1, -1],
      ]) {
        const X = x + 3 * dx
        const Y = y + 3 * dy
        if (X < 0 || X >= w || Y < 0 || Y >= h) continue
        const l = [0, 1, 2, 3].map((n) => (y + n * dy) * w + x + n * dx)
        all.push(l)
        l.forEach((i) => through[i].push(l))
      }
    }
  }
  const out: LineSet = { all, through }
  LINES[k] = out
  return out
}

export const blank = (w = 7, h = 6): Board => ({ w, h, c: Array<number>(w * h).fill(0) })

export const rowOf = (b: Board, x: number): number => {
  for (let y = 0; y < b.h; y++) if (!b.c[y * b.w + x]) return y
  return -1
}

/** Open columns, nearest the middle first. */
export function cols(b: Board): number[] {
  const out: number[] = []
  const mid = (b.w - 1) / 2
  for (let x = 0; x < b.w; x++) if (!b.c[(b.h - 1) * b.w + x]) out.push(x)
  return out.sort((a, z) => Math.abs(a - mid) - Math.abs(z - mid))
}

export const topIndex = (b: Board, x: number): number => {
  const y = rowOf(b, x)
  return ((y < 0 ? b.h : y) - 1) * b.w + x
}

export function winAt(b: Board, i: number): number[] | undefined {
  const who = b.c[i]
  if (!who) return undefined
  return lines(b.w, b.h).through[i]?.find((l) => l.every((j) => b.c[j] === who))
}

export function four(b: Board, who: Player): number[] | undefined {
  return lines(b.w, b.h).all.find((l) => l.every((j) => b.c[j] === who))
}

/** Gravity Shift: a quarter turn ('R' clockwise, 'L' anticlockwise), then every disc falls. */
export function turnBoard(b: Board, dir: Shift): Board {
  const n = blank(b.h, b.w)
  const t = Array<number>(b.w * b.h).fill(0)
  for (let y = 0; y < b.h; y++) {
    for (let x = 0; x < b.w; x++) {
      const nx = dir === 'R' ? y : b.h - 1 - y
      const ny = dir === 'R' ? b.w - 1 - x : x
      t[ny * n.w + nx] = b.c[y * b.w + x]
    }
  }
  for (let x = 0; x < n.w; x++) {
    let k = 0
    for (let y = 0; y < n.h; y++) {
      const v = t[y * n.w + x]
      if (v) n.c[k++ * n.w + x] = v
    }
  }
  return n
}

export function newGame(first: Player = 1, gravity = false): GameState {
  return {
    b: blank(),
    turn: first,
    shifts: [0, gravity ? 1 : 0, gravity ? 1 : 0],
    status: 'play',
    line: null,
    last: -1,
    n: 0,
  }
}

/** Plays one move. Returns null if the move is not allowed. */
export function play(g: GameState | null | undefined, m: Move): GameState | null {
  if (!g || g.status !== 'play') return null
  let b: Board
  let last = -1
  const shifts: [number, number, number] = [g.shifts[0], g.shifts[1], g.shifts[2]]
  if (m === 'L' || m === 'R') {
    if (!shifts[g.turn]) return null
    shifts[g.turn]--
    b = turnBoard(g.b, m)
  } else {
    if (!Number.isInteger(m) || m < 0 || m >= g.b.w) return null
    const y = rowOf(g.b, m)
    if (y < 0) return null
    b = { ...g.b, c: g.b.c.slice() }
    last = y * b.w + m
    b.c[last] = g.turn
  }
  const a = four(b, 1)
  const z = four(b, 2)
  const status: GameStatus = a && z ? 'draw' : a ? 'won' : z ? 'lost' : cols(b).length ? 'play' : 'draw'
  return {
    b,
    shifts,
    last,
    turn: (3 - g.turn) as Player,
    status,
    line: status === 'won' ? (a as number[]) : status === 'lost' ? (z as number[]) : null,
    n: g.n + 1,
  }
}

export function replay(first: Player, gravity: boolean, moves: Move[]): GameState | null {
  let g: GameState | null = newGame(first, gravity)
  for (const m of moves) {
    g = play(g, m)
    if (!g) return null
  }
  return g
}

/** How good the board looks for the computer. */
export function evaluate(b: Board, bot: Player, def: number): number {
  let s = 0
  for (const l of lines(b.w, b.h).all) {
    let a = 0
    let o = 0
    for (const j of l) {
      const v = b.c[j]
      if (v === bot) a++
      else if (v) o++
    }
    if (a && o) continue
    if (a) s += a === 3 ? 50 : a === 2 ? 8 : 1
    else if (o) s -= (o === 3 ? 55 : o === 2 ? 8 : 1) * def
  }
  const mid = [(b.w - 1) >> 1, b.w >> 1]
  for (const x of mid) {
    for (let y = 0; y < b.h; y++) {
      const v = b.c[y * b.w + x]
      if (v) s += v === bot ? 3 : -3
    }
  }
  return s
}

export const STOP = {}

interface SearchContext {
  bot: Player
  def: number
  until: number
  nodes: number
}

export function negamax(
  b: Board,
  me: Player,
  shifts: number[],
  depth: number,
  alpha: number,
  beta: number,
  ctx: SearchContext,
): number {
  if (!depth) return (me === ctx.bot ? 1 : -1) * evaluate(b, ctx.bot, ctx.def)
  if ((++ctx.nodes & 511) === 0 && Date.now() > ctx.until) throw STOP
  const moves: Move[] = cols(b)
  if (shifts[me]) moves.push('L', 'R')
  if (!moves.length) return 0
  let best = -Infinity
  for (const m of moves) {
    let v: number
    const other = (3 - me) as Player
    if (typeof m === 'number') {
      const i = rowOf(b, m) * b.w + m
      b.c[i] = me
      v = winAt(b, i) ? 1e6 + depth : -negamax(b, other, shifts, depth - 1, -beta, -alpha, ctx)
      b.c[i] = 0
    } else {
      const nb = turnBoard(b, m)
      const a = four(nb, me)
      const o = four(nb, other)
      shifts[me]--
      v =
        a && o
          ? 0
          : a
            ? 1e6 + depth
            : o
              ? -1e6 - depth
              : -negamax(nb, other, shifts, depth - 1, -beta, -alpha, ctx)
      shifts[me]++
    }
    if (v > best) best = v
    if (v > alpha) alpha = v
    if (alpha >= beta) break
  }
  return best
}

export interface Ranked {
  m: Move
  v: number
}

/** A score for every legal move of the side to play. */
export function rank(g: GameState, depth: number, def: number, until: number): Ranked[] {
  const me = g.turn
  const moves: Move[] = cols(g.b)
  if (g.shifts[me]) moves.push('L', 'R')
  const ctx: SearchContext = { bot: me, def, until, nodes: 0 }
  return moves.map((m) => {
    const n = play(g, m)
    if (!n) return { m, v: -1e6 - depth }
    if (n.status !== 'play') {
      const v = n.status === 'draw' ? 0 : (n.status === 'won' ? 1 : 2) === me ? 1e6 + depth : -1e6 - depth
      return { m, v }
    }
    return {
      m,
      v:
        depth > 1
          ? -negamax({ ...n.b, c: n.b.c.slice() }, n.turn, n.shifts.slice(), depth - 1, -Infinity, Infinity, ctx)
          : evaluate(n.b, me, def),
    }
  })
}

export interface ThinkOptions {
  maxDepth: number
  ms: number
  def: number
}

/** Look one level deeper each pass until time or depth runs out. */
export function think(g: GameState, { maxDepth, ms, def }: ThinkOptions): Ranked[] {
  const until = Date.now() + ms
  let ranked = rank(g, 1, def, Infinity)
  for (let d = 2; d <= maxDepth; d++) {
    if (Date.now() > until) break
    try {
      ranked = rank(g, d, def, d <= 4 ? Infinity : until)
    } catch (e) {
      if (e !== STOP) throw e
      break
    }
    if (ranked.every((r) => Math.abs(r.v) > 9e5) || ranked.some((r) => r.v > 9e5)) break
  }
  return ranked
}

export function pickBest(ranked: Ranked[], rnd: () => number): Move {
  const top = Math.max(...ranked.map((r) => r.v))
  const set = ranked.filter((r) => r.v >= top - 1)
  return set[(rnd() * set.length) | 0].m
}

export function chooseMove(g: GameState, kind: OpponentKey, rnd: () => number = Math.random, ms = 650): Move {
  if (kind === 'warden') return pickBest(think(g, { maxDepth: 4, ms: 2000, def: 2.2 }), rnd)
  if (kind === 'oracle') return pickBest(think(g, { maxDepth: 14, ms, def: 1.15 }), rnd)
  const me = g.turn
  const cs = cols(g.b)
  const winsFor = (p: Player): number | undefined =>
    cs.find((c) => {
      const i = rowOf(g.b, c) * g.b.w + c
      g.b.c[i] = p
      const w = !!winAt(g.b, i)
      g.b.c[i] = 0
      return w
    })
  const win = winsFor(me)
  const block = winsFor((3 - me) as Player)
  if (win !== undefined && rnd() < 0.75) return win
  if (block !== undefined && rnd() < 0.55) return block
  if (g.shifts[me] && g.n > 8 && rnd() < 0.07) return rnd() < 0.5 ? 'L' : 'R'
  const mid = (g.b.w - 1) / 2
  const bag = cs.flatMap((c) => Array<number>(1 + Math.round(mid - Math.abs(c - mid))).fill(c))
  return bag[(rnd() * bag.length) | 0]
}

/* --- The daily challenge: force a win in three moves --- */

export const dropAt = (b: Board, x: number, who: Player): number => {
  const i = rowOf(b, x) * b.w + x
  b.c[i] = who
  return i
}

/** Does dropping in column c guarantee a win within n player moves? */
export function forces(b: Board, c: number, n: number): boolean {
  const i = dropAt(b, c, 1)
  let ok = !!winAt(b, i)
  if (!ok && n > 1) {
    const rs = cols(b)
    ok =
      rs.length > 0 &&
      rs.every((r) => {
        const j = dropAt(b, r, 2)
        const good = !winAt(b, j) && cols(b).some((c2) => forces(b, c2, n - 1))
        b.c[j] = 0
        return good
      })
  }
  b.c[i] = 0
  return ok
}

export const forced = (b: Board, n: number): number[] => cols(b).filter((c) => forces(b, c, n))

export const canWin = (b: Board, who: Player): boolean =>
  cols(b).some((c) => {
    const i = dropAt(b, c, who)
    const w = !!winAt(b, i)
    b.c[i] = 0
    return w
  })

export function makePuzzle(seed: number): Puzzle {
  for (let s = seed; ; s++) {
    const rnd = mk(s)
    for (let t = 0; t < 30000; t++) {
      const b = blank()
      const len = 10 + 2 * ((rnd() * 7) | 0)
      let ok = true
      for (let k = 0; k < len && ok; k++) {
        const who = ((k % 2) + 1) as Player
        const cs = cols(b)
        const threat = cs.find((c) => {
          const i = dropAt(b, c, (3 - who) as Player)
          const w = !!winAt(b, i)
          b.c[i] = 0
          return w
        })
        const i = dropAt(b, threat !== undefined ? threat : cs[(rnd() * cs.length) | 0], who)
        if (winAt(b, i)) ok = false
      }
      if (!ok || canWin(b, 1) || canWin(b, 2) || forced(b, 2).length) continue
      const f = forced(b, 3)
      if (f.length === 1) return { b, answer: f[0] }
    }
  }
}

const PUZZLES = new Map<number, Puzzle>()

/** Memoised generator: the daily puzzle is deterministic, so rebuilding a saved game is cheap. */
export function getPuzzle(seed: number): Puzzle {
  const hit = PUZZLES.get(seed)
  if (hit) return hit
  const p = makePuzzle(seed)
  if (PUZZLES.size >= 48) {
    const first = PUZZLES.keys().next().value
    if (first !== undefined) PUZZLES.delete(first)
  }
  PUZZLES.set(seed, p)
  return p
}

export const getDailyPuzzle = (day: number): Puzzle => getPuzzle(dailySeed(day))

/** The computer's toughest reply in the daily challenge. */
export function defend(b: Board, left: number): number | null {
  let best: number | null = null
  let score = -1
  for (const r of cols(b)) {
    const j = dropAt(b, r, 2)
    let s: number
    if (winAt(b, j)) s = 1000
    else {
      let need = 1
      while (need <= left && !forced(b, need).length) need++
      s = need * 100 - (need <= left ? forced(b, need).length : 0)
    }
    b.c[j] = 0
    if (s > score) {
      score = s
      best = r
    }
  }
  return best
}

export function puzzleBoard(pz: Puzzle, moves: number[]): Board {
  const b: Board = { ...pz.b, c: pz.b.c.slice() }
  moves.forEach((m, k) => dropAt(b, m, ((k % 2) + 1) as Player))
  return b
}

export interface PuzzleStep {
  moves: number[]
  status: DailyStatus
}

/** One player move and the computer's reply. */
export function puzzleMove(pz: Puzzle, moves: number[], col: number): PuzzleStep | null {
  if (!Number.isInteger(col) || col < 0) return null
  const b = puzzleBoard(pz, moves)
  if (col >= b.w || rowOf(b, col) < 0) return null
  const used = Math.ceil(moves.length / 2)
  const i = dropAt(b, col, 1)
  const out = [...moves, col]
  if (winAt(b, i)) return { moves: out, status: 'solved' }
  const left = 3 - used - 1
  const r = cols(b).length ? defend(b, left) : null
  if (r === null) return { moves: out, status: 'failed' }
  const j = dropAt(b, r, 2)
  out.push(r)
  return { moves: out, status: winAt(b, j) || left < 1 || !forced(b, left).length ? 'failed' : 'play' }
}

export const movesLeft = (d: Pick<DailyState, 'moves'>): number => 3 - Math.ceil(d.moves.length / 2)

/** A hint counts as one extra attempt: that is what gets recorded and what the interface shows. */
export const attemptsUsed = (d: Pick<DailyState, 'attempts' | 'hints'>): number => d.attempts + (d.hints > 0 ? 1 : 0)

/* --- Stats --- */

export type GameTally = [number, number, number]

export interface DailyStats {
  solved: number
  first: number
  streak: number
  best: number
  lastWin: number | null
}

export interface DropFourStats {
  games: Record<OpponentKey, GameTally>
  streak: number
  best: number
  daily: DailyStats
}

export const blankStats = (): DropFourStats => ({
  games: { rookie: [0, 0, 0], warden: [0, 0, 0], oracle: [0, 0, 0] },
  streak: 0,
  best: 0,
  daily: { solved: 0, first: 0, streak: 0, best: 0, lastWin: null },
})

export interface RecordGameInput {
  opp: OpponentKey
  status: 'won' | 'lost' | 'draw'
  assisted: boolean
}

/** [wins, losses, draws] per opponent; only unaided wins build the streak. */
export function recordGame(s: DropFourStats, { opp, status, assisted }: RecordGameInput): DropFourStats {
  const g: GameTally = [s.games[opp][0], s.games[opp][1], s.games[opp][2]]
  g[status === 'won' ? 0 : status === 'lost' ? 1 : 2]++
  const streak = status === 'won' ? (assisted ? s.streak : s.streak + 1) : 0
  return {
    ...s,
    games: { ...s.games, [opp]: g },
    streak,
    best: Math.max(s.best, streak),
  }
}

export function recordDaily(s: DropFourStats, day: number, attempts: number): DropFourStats {
  const d = s.daily
  const streak = d.lastWin === day - 1 ? d.streak + 1 : 1
  return {
    ...s,
    daily: { solved: d.solved + 1, first: d.first + (attempts === 1 ? 1 : 0), streak, best: Math.max(d.best, streak), lastWin: day },
  }
}

export const liveDailyStreak = (s: DropFourStats, day: number): number =>
  s.daily.lastWin !== null && s.daily.lastWin < day - 1 ? 0 : s.daily.streak

export function shareText(day: number, d: Pick<DailyState, 'attempts' | 'hints'>): string {
  return `VoidLab Drop Four #${day + 1}\nWon in three on attempt ${attemptsUsed(d)}${d.hints ? ` with ${d.hints} ${d.hints === 1 ? 'hint' : 'hints'}` : ''}.`
}

/* --- Persistence --- */

export const SAVE_KEY = 'voidlab:dropfour'

export interface DailyState {
  day: number
  moves: number[]
  status: DailyStatus
  attempts: number
  hints: number
  recorded: boolean
}

export interface PracticeState {
  opp: OpponentKey
  gravity: boolean
  first: Player
  moves: Move[]
  assisted: boolean
  recorded: boolean
  status: GameStatus
}

export interface DropFourSave {
  stats: DropFourStats
  opp: OpponentKey
  gravity: boolean
  next: Player
  daily: DailyState
  practice: PracticeState | null
  seen: boolean
}

export const freshDaily = (day: number): DailyState => ({
  day,
  moves: [],
  status: 'play',
  attempts: 1,
  hints: 0,
  recorded: false,
})

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isCount = (v: unknown): v is number => isInt(v) && v >= 0

export const isOpponent = (v: unknown): v is OpponentKey =>
  typeof v === 'string' && (OPPONENT_KEYS as readonly string[]).includes(v)

const isPlayer = (v: unknown): v is Player => v === 1 || v === 2

function okMoves(v: unknown): v is Move[] {
  return (
    Array.isArray(v) &&
    v.length <= 80 &&
    v.every((m) => m === 'L' || m === 'R' || (Number.isInteger(m) && (m as number) >= 0 && (m as number) < 7))
  )
}

const isTally = (v: unknown): v is GameTally => Array.isArray(v) && v.length === 3 && v.every(isCount)

export function isStats(v: unknown): v is DropFourStats {
  if (!isRecord(v)) return false
  const g = v.games
  if (!isRecord(g)) return false
  if (!OPPONENT_KEYS.every((k) => isTally(g[k]))) return false
  if (!isCount(v.streak) || !isCount(v.best)) return false
  const d = v.daily
  if (!isRecord(d)) return false
  return (
    isCount(d.solved) &&
    isCount(d.first) &&
    isCount(d.streak) &&
    isCount(d.best) &&
    (d.lastWin === null || isCount(d.lastWin))
  )
}

function cloneStats(s: DropFourStats): DropFourStats {
  return {
    games: {
      rookie: [s.games.rookie[0], s.games.rookie[1], s.games.rookie[2]],
      warden: [s.games.warden[0], s.games.warden[1], s.games.warden[2]],
      oracle: [s.games.oracle[0], s.games.oracle[1], s.games.oracle[2]],
    },
    streak: s.streak,
    best: s.best,
    daily: {
      solved: s.daily.solved,
      first: s.daily.first,
      streak: s.daily.streak,
      best: s.daily.best,
      lastWin: s.daily.lastWin,
    },
  }
}

/** Replays a saved daily from the start to make sure it is a real, reachable position. */
function validDaily(pz: Puzzle, d: Record<string, unknown>): boolean {
  const moves = d.moves
  const status = d.status
  if (!Array.isArray(moves) || moves.length > 6) return false
  if (!moves.every((m) => isInt(m) && m >= 0 && m < 7)) return false
  if (status !== 'play' && status !== 'solved' && status !== 'failed') return false
  if (!isCount(d.attempts) || d.attempts < 1 || !isCount(d.hints)) return false
  let cur: number[] = []
  let st: DailyStatus = 'play'
  while (cur.length < moves.length) {
    if (cur.length % 2) return false
    const n = cur.length
    const r = puzzleMove(pz, cur, moves[n] as number)
    if (!r || r.moves.length > moves.length) return false
    for (let j = n; j < r.moves.length; j++) if (r.moves[j] !== moves[j]) return false
    cur = r.moves
    st = r.status
    if (st !== 'play' && cur.length !== moves.length) return false
  }
  return st === status
}

function normalizeDaily(d: DailyState): DailyState {
  return {
    day: d.day,
    moves: [...d.moves],
    status: d.status,
    attempts: d.attempts,
    hints: d.hints,
    // A solved daily has already been counted in stats; failed or live ones never carry the flag.
    recorded: d.status === 'solved',
  }
}

export function loadSave(raw: string | null, day: number): DropFourSave {
  const save: DropFourSave = {
    stats: blankStats(),
    opp: 'warden',
    gravity: false,
    next: 1,
    daily: freshDaily(day),
    practice: null,
    seen: false,
  }
  try {
    const o: unknown = raw ? JSON.parse(raw) : null
    if (!isRecord(o)) return save

    if (isStats(o.stats)) save.stats = cloneStats(o.stats)
    if (isOpponent(o.opp)) save.opp = o.opp
    save.gravity = o.gravity === true
    save.next = o.next === 2 ? 2 : 1
    save.seen = o.seen === true

    const d = o.daily
    if (isRecord(d) && d.day === day) {
      const pz = getPuzzle(dailySeed(day))
      if (validDaily(pz, d)) save.daily = normalizeDaily(d as unknown as DailyState)
    }

    const p = o.practice
    if (isRecord(p) && isOpponent(p.opp) && isPlayer(p.first) && okMoves(p.moves)) {
      const gravity = p.gravity === true
      const g = replay(p.first, gravity, p.moves)
      if (g) {
        save.practice = {
          opp: p.opp,
          gravity,
          first: p.first,
          moves: [...p.moves],
          assisted: p.assisted === true,
          recorded: g.status !== 'play' && p.recorded === true,
          status: g.status,
        }
      }
    }
  } catch {}
  return save
}
