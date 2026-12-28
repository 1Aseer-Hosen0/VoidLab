import { dailyGames, formatDay, readDailyStatuses, type DailyStatus } from '@/components/day-up/daily'
import { games, gamesBySlug } from '@/games/registry/game-registry'
import type { GameGenre } from '@/games/registry/game-types'
import { getActiveUserId } from '@/lib/stats/service'
import { readAccountCache, readFrozenBaseline, readImportState, readLocalSessions } from '@/lib/stats/store'

// Lightweight read-only view of every game's localStorage save (keys and shapes mirror the engines).
// Kept engine-free so platform pages never pull word lists or game logic into their bundle.

const EPOCH_UTC = Date.UTC(2026, 0, 1)
const DAY_MS = 86_400_000
export const dayNumber = (d: Date): number =>
  Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH_UTC) / DAY_MS)

export const STORAGE_KEYS = {
  '2048': 'voidlab:2048',
  'verbal-memory': 'voidlab:verbal-memory',
  'number-memory': 'voidlab:number-memory',
  blackjack: 'voidlab:blackjack',
  wordle: 'voidlab:wordle',
  'visual-memory': 'voidlab:visual-memory',
  sudoku: 'voidlab:sudoku',
  minesweeper: 'voidlab:minesweeper',
  signal: 'voidlab:signal',
  dropfour: 'voidlab:dropfour',
  echo: 'voidlab:echo',
} as const

export const BLACKJACK_START_BANK = 1000
export const ECHO_CAMPAIGN_COUNT = 15

export const SUDOKU_LEVELS = ['easy', 'medium', 'hard', 'expert', 'master', 'extreme'] as const
export type SudokuLevel = (typeof SUDOKU_LEVELS)[number]
export const SUDOKU_LEVEL_LABELS: Record<SudokuLevel, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  expert: 'Expert',
  master: 'Master',
  extreme: 'Extreme',
}

export const BOARD_LEVELS = ['easy', 'medium', 'hard'] as const
export type BoardLevel = (typeof BOARD_LEVELS)[number]
export const BOARD_LEVEL_LABELS: Record<BoardLevel, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
}

export const DROPFOUR_OPPONENTS = ['rookie', 'warden', 'oracle'] as const
export type DropFourOpponent = (typeof DROPFOUR_OPPONENTS)[number]
export const DROPFOUR_OPPONENT_LABELS: Record<DropFourOpponent, string> = {
  rookie: 'Pip',
  warden: 'Warden',
  oracle: 'Oracle',
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isCount = (v: unknown): v is number => isInt(v) && v >= 0
const isFiniteNonNeg = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0

function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function parseSave(raw: string | null): Record<string, unknown> | null {
  try {
    const value: unknown = raw ? JSON.parse(raw) : null
    return isRecord(value) ? value : null
  } catch {
    return null
  }
}

function liveDailyStreak(streak: number, lastWin: number | null, day: number, daily: boolean): number {
  return daily && lastWin !== null && lastWin < day - 1 ? 0 : streak
}

// --- Per-game stat shapes ---

export interface ActiveRun {
  slug: string
  gameName: string
  modeLabel: string
  detail: string
}

export interface WordleModeStats {
  played: number
  won: number
  streak: number
  liveStreak: number
  best: number
  total: number
  avgGuesses: number | null
  lastWin: number | null
  dist: [number, number, number, number, number, number]
}

export interface WordleStats {
  hasData: boolean
  hard: boolean
  daily: WordleModeStats
  practice: WordleModeStats
  last: { mode: 'daily' | 'practice'; tries: number } | null
  activeRuns: ActiveRun[]
}

export interface SudokuModeStats {
  played: number
  won: number
  streak: number
  liveStreak: number
  best: number
  lastWin: number | null
  times: Partial<Record<SudokuLevel, number>>
}

export interface SudokuStats {
  hasData: boolean
  allTimeScore: number
  daily: SudokuModeStats
  practice: SudokuModeStats
  activeRuns: ActiveRun[]
}

export interface MinesweeperModeStats {
  played: number
  won: number
  streak: number
  liveStreak: number
  best: number
  lastWin: number | null
  times: Partial<Record<BoardLevel, number>>
  rates: Partial<Record<BoardLevel, number>>
}

export interface MinesweeperStats {
  hasData: boolean
  daily: MinesweeperModeStats
  practice: MinesweeperModeStats
  activeRuns: ActiveRun[]
}

export interface SignalModeStats {
  solved: number
  perfect: number
  streak: number
  liveStreak: number
  best: number
  lastWin: number | null
  times: Partial<Record<BoardLevel, number>>
}

export interface SignalStats {
  hasData: boolean
  daily: SignalModeStats
  practice: SignalModeStats
  activeRuns: ActiveRun[]
}

export interface DropFourTally {
  won: number
  lost: number
  draw: number
  played: number
}

export interface DropFourStats {
  hasData: boolean
  daily: {
    solved: number
    first: number
    streak: number
    liveStreak: number
    best: number
    lastWin: number | null
  }
  practice: {
    opponents: Record<DropFourOpponent, DropFourTally>
    won: number
    lost: number
    draw: number
    played: number
    streak: number
    best: number
  }
  activeRuns: ActiveRun[]
}

export interface EchoStats {
  hasData: boolean
  daily: {
    solved: number
    streak: number
    liveStreak: number
    best: number
    lastWin: number | null
  }
  currentLevel: number
  cleared: number
  totalStars: number
  perfect: number
  starDist: [number, number, number] // 1-star, 2-star, 3-star counts
  campaignStars: (0 | 1 | 2 | 3)[] // indices 0..14 (levels 1..15)
  campaignCleared: number
  endlessCleared: number
  activeRuns: ActiveRun[]
}

export interface MergeStats {
  hasData: boolean
  best: number
  activeScore: number
  maxTile: number
  histLen: number
  wonActive: boolean
  activeRuns: ActiveRun[]
}

export interface BlackjackStats {
  hasData: boolean
  bank: number
  peak: number
  lastBet: number
  net: number
}

export interface BestScoreStats {
  hasData: boolean
  best: number
}

export interface DailyOverviewRow {
  slug: string
  name: string
  status: DailyStatus
  totalSolved: number
  /** Extra mode-specific highlight for the Daily Hub table (e.g. "67% win rate", "4 first-try"). */
  highlight: string
}

export interface StreakRow {
  id: string
  label: string
  slug: string
  kind: 'Daily' | 'Practice'
  current: number
  best: number
  note: string
}

export interface WinRateRow {
  id: string
  label: string
  slug: string
  kind: 'Daily' | 'Practice'
  won: number
  lost: number
  draw: number
  played: number
  rate: number
}

export interface GenreRow {
  genre: GameGenre
  totalGames: number
  activeGames: number
  trackedRounds: number
  trackedWins: number
}

export interface ModeCompareTotals {
  dailyRounds: number
  dailyWins: number
  practiceRounds: number
  practiceWins: number
}

export interface PlatformStats {
  dateLabel: string
  day: number
  updatedAt: number
  rawCount: number
  totalGames: number
  activeGames: number
  totalTrackedRounds: number
  totalTrackedWins: number
  winLossPlayed: number
  winLossWon: number
  winLossRate: number | null
  dailySolvedToday: number
  dailyInProgressToday: number
  dailyMissedToday: number
  dailyTotalGames: number
  topLiveDailyStreak: { streak: number; names: string[] }
  topBestDailyStreak: { streak: number; names: string[] }
  dailyStatuses: DailyStatus[]
  dailyRows: DailyOverviewRow[]
  streakRows: StreakRow[]
  winRateRows: WinRateRow[]
  genreRows: GenreRow[]
  modeCompare: ModeCompareTotals
  activeRuns: ActiveRun[]
  games: {
    wordle: WordleStats
    sudoku: SudokuStats
    minesweeper: MinesweeperStats
    signal: SignalStats
    dropfour: DropFourStats
    echo: EchoStats
    merge: MergeStats
    blackjack: BlackjackStats
    verbal: BestScoreStats
    number: BestScoreStats
    visual: BestScoreStats
  }
  activeBySlug: Record<string, boolean>
}

// --- Readers ---

function blankWordleMode(): WordleModeStats {
  return {
    played: 0,
    won: 0,
    streak: 0,
    liveStreak: 0,
    best: 0,
    total: 0,
    avgGuesses: null,
    lastWin: null,
    dist: [0, 0, 0, 0, 0, 0],
  }
}

function readWordleMode(raw: unknown, day: number, daily: boolean): WordleModeStats {
  if (!isRecord(raw)) return blankWordleMode()
  const played = isCount(raw.played) ? raw.played : 0
  const won = isCount(raw.won) ? raw.won : 0
  const streak = isCount(raw.streak) ? raw.streak : 0
  const best = isCount(raw.best) ? raw.best : 0
  const total = isCount(raw.total) ? raw.total : 0
  const lastWin = raw.lastWin === null || isCount(raw.lastWin) ? raw.lastWin : null
  const dist: [number, number, number, number, number, number] =
    Array.isArray(raw.dist) && raw.dist.length === 6 && raw.dist.every(isCount)
      ? [raw.dist[0], raw.dist[1], raw.dist[2], raw.dist[3], raw.dist[4], raw.dist[5]]
      : [0, 0, 0, 0, 0, 0]
  return {
    played,
    won,
    streak,
    liveStreak: liveDailyStreak(streak, lastWin, day, daily),
    best,
    total,
    avgGuesses: won > 0 ? total / won : null,
    lastWin,
    dist,
  }
}

function readWordleStats(save: Record<string, unknown> | null, day: number): WordleStats {
  const stats = isRecord(save?.stats) ? save.stats : null
  const daily = readWordleMode(stats?.daily, day, true)
  const practice = readWordleMode(stats?.practice, day, false)
  const hard = save?.hard === true
  const lastRaw = save?.last
  const last: WordleStats['last'] =
    isRecord(lastRaw) && (lastRaw.mode === 'daily' || lastRaw.mode === 'practice') && isCount(lastRaw.tries)
      ? { mode: lastRaw.mode, tries: lastRaw.tries }
      : null

  const activeRuns: ActiveRun[] = []
  const dRun = save?.daily
  if (isRecord(dRun) && dRun.mode === 'daily' && dRun.day === day && dRun.status === 'play') {
    const guesses = Array.isArray(dRun.guesses)
      ? dRun.guesses.filter((g) => typeof g === 'string' && /^[a-z]{5}$/.test(g)).length
      : 0
    if (guesses > 0) {
      activeRuns.push({
        slug: 'wordle',
        gameName: 'Wordle',
        modeLabel: `Daily #${day + 1}`,
        detail: `${Math.min(guesses, 6)}/6 guesses used`,
      })
    }
  }
  const pRun = save?.practice
  if (isRecord(pRun) && pRun.mode === 'practice' && pRun.status === 'play') {
    const guesses = Array.isArray(pRun.guesses)
      ? pRun.guesses.filter((g) => typeof g === 'string' && /^[a-z]{5}$/.test(g)).length
      : 0
    if (guesses > 0) {
      activeRuns.push({
        slug: 'wordle',
        gameName: 'Wordle',
        modeLabel: 'Practice',
        detail: `${Math.min(guesses, 6)}/6 guesses used`,
      })
    }
  }

  const hasData =
    daily.played > 0 ||
    practice.played > 0 ||
    daily.won > 0 ||
    practice.won > 0 ||
    activeRuns.length > 0 ||
    (isRecord(dRun) && dRun.day === day && dRun.status !== 'play')

  return { hasData, hard, daily, practice, last, activeRuns }
}

function readSudokuTimes(raw: unknown): Partial<Record<SudokuLevel, number>> {
  const out: Partial<Record<SudokuLevel, number>> = {}
  if (!isRecord(raw)) return out
  for (const k of SUDOKU_LEVELS) {
    if (isCount(raw[k])) out[k] = raw[k] as number
  }
  return out
}

function readSudokuMode(raw: unknown, day: number, daily: boolean): SudokuModeStats {
  if (!isRecord(raw)) {
    return { played: 0, won: 0, streak: 0, liveStreak: 0, best: 0, lastWin: null, times: {} }
  }
  const played = isCount(raw.played) ? raw.played : 0
  const won = isCount(raw.won) ? raw.won : 0
  const streak = isCount(raw.streak) ? raw.streak : 0
  const best = isCount(raw.best) ? raw.best : 0
  const lastWin = raw.lastWin === null || isCount(raw.lastWin) ? raw.lastWin : null
  return {
    played,
    won,
    streak,
    liveStreak: liveDailyStreak(streak, lastWin, day, daily),
    best,
    lastWin,
    times: readSudokuTimes(raw.times),
  }
}

function sudokuFilled(run: Record<string, unknown>): number | null {
  const { v, solution } = run
  if (!Array.isArray(v) || !Array.isArray(solution) || v.length !== 81 || solution.length !== 81) return null
  return v.reduce<number>((n, x, i) => (x === solution[i] ? n + 1 : n), 0)
}

function readSudokuStats(save: Record<string, unknown> | null, day: number): SudokuStats {
  const stats = isRecord(save?.stats) ? save.stats : null
  const daily = readSudokuMode(stats?.daily, day, true)
  const practice = readSudokuMode(stats?.practice, day, false)
  const allTimeScore = isCount(save?.total) ? save.total : 0

  const activeRuns: ActiveRun[] = []
  const dRun = save?.daily
  if (
    isRecord(dRun) &&
    dRun.mode === 'daily' &&
    dRun.day === day &&
    (dRun.status === 'play' || (dRun.status === 'lost' && dRun.second !== true))
  ) {
    const filled = sudokuFilled(dRun)
    const lvl = typeof dRun.level === 'string' && dRun.level in SUDOKU_LEVEL_LABELS ? SUDOKU_LEVEL_LABELS[dRun.level as SudokuLevel] : ''
    activeRuns.push({
      slug: 'sudoku',
      gameName: 'Sudoku',
      modeLabel: `Daily #${day + 1}${lvl ? ` · ${lvl}` : ''}`,
      detail: dRun.status === 'lost' ? 'Second chance left' : filled !== null ? `${filled}/81 filled` : 'In progress',
    })
  }
  const pRun = save?.practice
  if (
    isRecord(pRun) &&
    pRun.mode === 'practice' &&
    (pRun.status === 'play' || (pRun.status === 'lost' && pRun.second !== true))
  ) {
    const filled = sudokuFilled(pRun)
    const lvl = typeof pRun.level === 'string' && pRun.level in SUDOKU_LEVEL_LABELS ? SUDOKU_LEVEL_LABELS[pRun.level as SudokuLevel] : ''
    activeRuns.push({
      slug: 'sudoku',
      gameName: 'Sudoku',
      modeLabel: `Practice${lvl ? ` · ${lvl}` : ''}`,
      detail: pRun.status === 'lost' ? 'Second chance left' : filled !== null ? `${filled}/81 filled` : 'In progress',
    })
  }

  const hasData =
    allTimeScore > 0 ||
    daily.played > 0 ||
    practice.played > 0 ||
    daily.won > 0 ||
    practice.won > 0 ||
    activeRuns.length > 0

  return { hasData, allTimeScore, daily, practice, activeRuns }
}

function readBoardTimes(raw: unknown): Partial<Record<BoardLevel, number>> {
  const out: Partial<Record<BoardLevel, number>> = {}
  if (!isRecord(raw)) return out
  for (const k of BOARD_LEVELS) {
    if (isCount(raw[k])) out[k] = raw[k] as number
  }
  return out
}

function readBoardRates(raw: unknown): Partial<Record<BoardLevel, number>> {
  const out: Partial<Record<BoardLevel, number>> = {}
  if (!isRecord(raw)) return out
  for (const k of BOARD_LEVELS) {
    if (isFiniteNonNeg(raw[k])) out[k] = raw[k] as number
  }
  return out
}

function readMinesweeperMode(raw: unknown, day: number, daily: boolean): MinesweeperModeStats {
  if (!isRecord(raw)) {
    return { played: 0, won: 0, streak: 0, liveStreak: 0, best: 0, lastWin: null, times: {}, rates: {} }
  }
  const played = isCount(raw.played) ? raw.played : 0
  const won = isCount(raw.won) ? raw.won : 0
  const streak = isCount(raw.streak) ? raw.streak : 0
  const best = isCount(raw.best) ? raw.best : 0
  const lastWin = raw.lastWin === null || isCount(raw.lastWin) ? raw.lastWin : null
  return {
    played,
    won,
    streak,
    liveStreak: liveDailyStreak(streak, lastWin, day, daily),
    best,
    lastWin,
    times: readBoardTimes(raw.times),
    rates: readBoardRates(raw.rates),
  }
}

const MS_CONFIG: Record<BoardLevel, { cells: number; mines: number }> = {
  easy: { cells: 81, mines: 10 },
  medium: { cells: 256, mines: 40 },
  hard: { cells: 480, mines: 99 },
}

function readMinesweeperStats(save: Record<string, unknown> | null, day: number): MinesweeperStats {
  const stats = isRecord(save?.stats) ? save.stats : null
  const daily = readMinesweeperMode(stats?.daily, day, true)
  const practice = readMinesweeperMode(stats?.practice, day, false)

  const activeRuns: ActiveRun[] = []
  const checkRun = (run: unknown, isDaily: boolean) => {
    if (!isRecord(run) || run.status !== 'play' || run.started !== true) return
    if (isDaily && (run.mode !== 'daily' || run.day !== day)) return
    if (!isDaily && run.mode !== 'practice') return
    const lvl = typeof run.level === 'string' && run.level in MS_CONFIG ? (run.level as BoardLevel) : null
    if (!lvl) return
    const cfg = MS_CONFIG[lvl]
    const opened = Array.isArray(run.st) && run.st.length === cfg.cells ? run.st.filter((x) => x === 1).length : null
    activeRuns.push({
      slug: 'minesweeper',
      gameName: 'Minesweeper',
      modeLabel: `${isDaily ? `Daily #${day + 1}` : 'Practice'} · ${BOARD_LEVEL_LABELS[lvl]}`,
      detail: opened !== null ? `${opened}/${cfg.cells - cfg.mines} safe open` : 'In progress',
    })
  }
  checkRun(save?.daily, true)
  checkRun(save?.practice, false)

  const hasData =
    daily.played > 0 || practice.played > 0 || daily.won > 0 || practice.won > 0 || activeRuns.length > 0

  return { hasData, daily, practice, activeRuns }
}

function readSignalMode(raw: unknown, day: number, daily: boolean): SignalModeStats {
  if (!isRecord(raw)) {
    return { solved: 0, perfect: 0, streak: 0, liveStreak: 0, best: 0, lastWin: null, times: {} }
  }
  const solved = isCount(raw.solved) ? raw.solved : 0
  const perfect = isCount(raw.perfect) ? raw.perfect : 0
  const streak = isCount(raw.streak) ? raw.streak : 0
  const best = isCount(raw.best) ? raw.best : 0
  const lastWin = raw.lastWin === null || isCount(raw.lastWin) ? raw.lastWin : null
  return {
    solved,
    perfect,
    streak,
    liveStreak: liveDailyStreak(streak, lastWin, day, daily),
    best,
    lastWin,
    times: readBoardTimes(raw.times),
  }
}

function readSignalStats(save: Record<string, unknown> | null, day: number): SignalStats {
  const stats = isRecord(save?.stats) ? save.stats : null
  const daily = readSignalMode(stats?.daily, day, true)
  const practice = readSignalMode(stats?.practice, day, false)

  const activeRuns: ActiveRun[] = []
  const checkRun = (run: unknown, isDaily: boolean) => {
    if (!isRecord(run) || run.status !== 'play') return
    if (isDaily && (run.mode !== 'daily' || run.day !== day)) return
    if (!isDaily && run.mode !== 'practice') return
    const moves = isCount(run.moves) ? run.moves : 0
    if (moves <= 0) return
    const lvl = typeof run.level === 'string' && run.level in BOARD_LEVEL_LABELS ? (run.level as BoardLevel) : null
    activeRuns.push({
      slug: 'signal',
      gameName: 'Signal',
      modeLabel: `${isDaily ? `Daily #${day + 1}` : 'Practice'}${lvl ? ` · ${BOARD_LEVEL_LABELS[lvl]}` : ''}`,
      detail: `${moves} ${moves === 1 ? 'turn' : 'turns'} so far`,
    })
  }
  checkRun(save?.daily, true)
  checkRun(save?.practice, false)

  const hasData = daily.solved > 0 || practice.solved > 0 || activeRuns.length > 0
  return { hasData, daily, practice, activeRuns }
}

function readTally(raw: unknown): DropFourTally {
  if (!Array.isArray(raw) || raw.length !== 3 || !raw.every(isCount)) {
    return { won: 0, lost: 0, draw: 0, played: 0 }
  }
  const [won, lost, draw] = raw as [number, number, number]
  return { won, lost, draw, played: won + lost + draw }
}

function readDropFourStats(save: Record<string, unknown> | null, day: number): DropFourStats {
  const stats = isRecord(save?.stats) ? save.stats : null
  const dRaw = isRecord(stats?.daily) ? stats.daily : null
  const dSolved = dRaw && isCount(dRaw.solved) ? dRaw.solved : 0
  const dFirst = dRaw && isCount(dRaw.first) ? dRaw.first : 0
  const dStreak = dRaw && isCount(dRaw.streak) ? dRaw.streak : 0
  const dBest = dRaw && isCount(dRaw.best) ? dRaw.best : 0
  const dLastWin = dRaw && (dRaw.lastWin === null || isCount(dRaw.lastWin)) ? dRaw.lastWin : null

  const gRaw = isRecord(stats?.games) ? stats.games : null
  const opponents: Record<DropFourOpponent, DropFourTally> = {
    rookie: readTally(gRaw?.rookie),
    warden: readTally(gRaw?.warden),
    oracle: readTally(gRaw?.oracle),
  }
  const won = opponents.rookie.won + opponents.warden.won + opponents.oracle.won
  const lost = opponents.rookie.lost + opponents.warden.lost + opponents.oracle.lost
  const draw = opponents.rookie.draw + opponents.warden.draw + opponents.oracle.draw
  const played = won + lost + draw
  const pStreak = stats && isCount(stats.streak) ? stats.streak : 0
  const pBest = stats && isCount(stats.best) ? stats.best : 0

  const activeRuns: ActiveRun[] = []
  const dRun = save?.daily
  if (isRecord(dRun) && dRun.day === day && dRun.status === 'play') {
    const moves = Array.isArray(dRun.moves) ? dRun.moves.length : 0
    const attempts = isCount(dRun.attempts) && dRun.attempts > 0 ? dRun.attempts : 1
    const hints = isCount(dRun.hints) ? dRun.hints : 0
    if (moves > 0 || attempts + (hints > 0 ? 1 : 0) > 1) {
      const turns = Math.ceil(Math.min(moves, 6) / 2)
      activeRuns.push({
        slug: 'dropfour',
        gameName: 'Drop Four',
        modeLabel: `Daily #${day + 1}`,
        detail: turns > 0 ? `${turns} of 3 moves` : `Attempt ${attempts + (hints > 0 ? 1 : 0)}`,
      })
    }
  }
  const pRun = save?.practice
  if (isRecord(pRun) && pRun.status === 'play' && Array.isArray(pRun.moves) && pRun.moves.length > 0) {
    const opp =
      typeof pRun.opp === 'string' && pRun.opp in DROPFOUR_OPPONENT_LABELS
        ? DROPFOUR_OPPONENT_LABELS[pRun.opp as DropFourOpponent]
        : 'CPU'
    activeRuns.push({
      slug: 'dropfour',
      gameName: 'Drop Four',
      modeLabel: `Practice vs ${opp}`,
      detail: `${pRun.moves.length} ${pRun.moves.length === 1 ? 'move' : 'moves'} played`,
    })
  }

  const hasData = dSolved > 0 || played > 0 || activeRuns.length > 0
  return {
    hasData,
    daily: {
      solved: dSolved,
      first: dFirst,
      streak: dStreak,
      liveStreak: liveDailyStreak(dStreak, dLastWin, day, true),
      best: dBest,
      lastWin: dLastWin,
    },
    practice: { opponents, won, lost, draw, played, streak: pStreak, best: pBest },
    activeRuns,
  }
}

function readEchoStats(save: Record<string, unknown> | null, day: number): EchoStats {
  const stRaw = isRecord(save?.stats) ? save.stats : null
  const solved = stRaw && isCount(stRaw.solved) ? stRaw.solved : 0
  const streak = stRaw && isCount(stRaw.streak) ? stRaw.streak : 0
  const best = stRaw && isCount(stRaw.best) ? stRaw.best : 0
  const lastWin = stRaw && (stRaw.lastWin === null || isCount(stRaw.lastWin)) ? stRaw.lastWin : null
  const currentLevel = isCount(save?.level) && save.level <= 999_999 ? save.level : 0

  const campaignStars: (0 | 1 | 2 | 3)[] = Array.from({ length: ECHO_CAMPAIGN_COUNT }, () => 0)
  const starDist: [number, number, number] = [0, 0, 0]
  let cleared = 0
  let totalStars = 0
  let endlessCleared = 0

  if (isRecord(save?.stars)) {
    for (const [key, val] of Object.entries(save.stars)) {
      if (!/^(0|[1-9]\d*)$/.test(key)) continue
      const idx = Number(key)
      if (!Number.isInteger(idx) || idx < 0 || idx > 999_999) continue
      if (val !== 1 && val !== 2 && val !== 3) continue
      cleared++
      totalStars += val
      starDist[val - 1]++
      if (idx < ECHO_CAMPAIGN_COUNT) campaignStars[idx] = val
      else endlessCleared++
    }
  }
  const campaignCleared = campaignStars.filter((s) => s > 0).length
  const perfect = starDist[2]

  const activeRuns: ActiveRun[] = []
  const dRun = save?.daily
  if (isRecord(dRun) && dRun.day === day && dRun.done !== true) {
    const liveLen = typeof dRun.live === 'string' && /^[UDLRW]{0,60}$/.test(dRun.live) ? dRun.live.length : 0
    const echoCount = Array.isArray(dRun.echoes) ? dRun.echoes.length : 0
    if (liveLen > 0 || echoCount > 0) {
      activeRuns.push({
        slug: 'echo',
        gameName: 'Echo',
        modeLabel: `Daily #${day + 1}`,
        detail: liveLen > 0 ? `${liveLen} ${liveLen === 1 ? 'step' : 'steps'}` : `${echoCount} ${echoCount === 1 ? 'echo' : 'echoes'}`,
      })
    }
  }
  const cRun = save?.cur
  if (isRecord(cRun) && cRun.done !== true) {
    const liveLen = typeof cRun.live === 'string' && /^[UDLRW]{0,60}$/.test(cRun.live) ? cRun.live.length : 0
    const echoCount = Array.isArray(cRun.echoes) ? cRun.echoes.length : 0
    if (liveLen > 0 || echoCount > 0) {
      activeRuns.push({
        slug: 'echo',
        gameName: 'Echo',
        modeLabel: `Level ${(currentLevel + 1).toLocaleString('en-US')}`,
        detail: liveLen > 0 ? `${liveLen} ${liveLen === 1 ? 'step' : 'steps'}` : `${echoCount} ${echoCount === 1 ? 'echo' : 'echoes'}`,
      })
    }
  }

  const hasData = solved > 0 || cleared > 0 || activeRuns.length > 0
  return {
    hasData,
    daily: {
      solved,
      streak,
      liveStreak: liveDailyStreak(streak, lastWin, day, true),
      best,
      lastWin,
    },
    currentLevel,
    cleared,
    totalStars,
    perfect,
    starDist,
    campaignStars,
    campaignCleared,
    endlessCleared,
    activeRuns,
  }
}

function readMergeStats(save: Record<string, unknown> | null): MergeStats {
  const best = save && isFiniteNonNeg(save.best) ? save.best : 0
  const st = isRecord(save?.st) ? save.st : null
  const activeScore = st && isFiniteNonNeg(st.score) ? st.score : 0
  let maxTile = 0
  if (st && Array.isArray(st.tiles)) {
    for (const tile of st.tiles) {
      if (isRecord(tile) && isCount(tile.v) && tile.v > maxTile) maxTile = tile.v
    }
  }
  const over = st?.over === true
  const wonActive = st?.won === true
  const histLen = save && Array.isArray(save.hist) ? save.hist.length : 0

  const activeRuns: ActiveRun[] = []
  if (st && !over && (activeScore > 0 || maxTile > 2)) {
    activeRuns.push({
      slug: '2048',
      gameName: '2048',
      modeLabel: wonActive ? 'Endless run' : 'Saved board',
      detail: `Score ${activeScore.toLocaleString('en-US')}${maxTile ? ` · max ${maxTile}` : ''}`,
    })
  }

  const hasData = best > 0 || activeScore > 0 || maxTile > 0
  return { hasData, best, activeScore, maxTile, histLen, wonActive, activeRuns }
}

function readBlackjackStats(save: Record<string, unknown> | null): BlackjackStats {
  if (!save) return { hasData: false, bank: BLACKJACK_START_BANK, peak: 0, lastBet: 0, net: 0 }
  const hasBank = isFiniteNonNeg(save.bank)
  const hasPeak = isFiniteNonNeg(save.peak)
  const hasLast = isFiniteNonNeg(save.last)
  if (!hasBank && !hasPeak && !hasLast) {
    return { hasData: false, bank: BLACKJACK_START_BANK, peak: 0, lastBet: 0, net: 0 }
  }
  const bank = hasBank ? (save.bank as number) : BLACKJACK_START_BANK
  const peak = Math.max(hasPeak ? (save.peak as number) : 0, bank)
  const lastBet = hasLast ? (save.last as number) : 0
  return { hasData: true, bank, peak, lastBet, net: bank - BLACKJACK_START_BANK }
}

function readBestScore(save: Record<string, unknown> | null): BestScoreStats {
  const best = save && isFiniteNonNeg(save.best) ? save.best : 0
  return { hasData: best > 0, best }
}

// --- Aggregate builder ---

export interface AssembleStatsOptions {
  now?: Date
  rawCount: number
  dailyStatuses: DailyStatus[]
}

/**
 * Derives every cross-game total and comparison row from a set of per-game
 * stats. Shared by the device-local reader and the account/guest selectors so
 * both experiences stay consistent.
 */
export function assemblePlatformStats(
  stats: PlatformStats['games'],
  options: AssembleStatsOptions,
): PlatformStats {
  const now = options.now ?? new Date()
  const day = dayNumber(now)
  const dailyStatuses = options.dailyStatuses
  const rawCount = options.rawCount
  const { wordle, sudoku, minesweeper, signal, dropfour, echo, merge, blackjack, verbal, number, visual } = stats

  const activeBySlug: Record<string, boolean> = {
    '2048': merge.hasData,
    'verbal-memory': verbal.hasData,
    'number-memory': number.hasData,
    blackjack: blackjack.hasData,
    wordle: wordle.hasData,
    'visual-memory': visual.hasData,
    sudoku: sudoku.hasData,
    minesweeper: minesweeper.hasData,
    signal: signal.hasData,
    dropfour: dropfour.hasData,
    echo: echo.hasData,
  }

  const activeGames = Object.values(activeBySlug).filter(Boolean).length

  // Rounds & wins (only real counts stored in saves; Signal/Echo/DropFour-daily store solves).
  const roundsBySlug: Record<string, { rounds: number; wins: number }> = {
    wordle: {
      rounds: wordle.daily.played + wordle.practice.played,
      wins: wordle.daily.won + wordle.practice.won,
    },
    sudoku: {
      rounds: sudoku.daily.played + sudoku.practice.played,
      wins: sudoku.daily.won + sudoku.practice.won,
    },
    minesweeper: {
      rounds: minesweeper.daily.played + minesweeper.practice.played,
      wins: minesweeper.daily.won + minesweeper.practice.won,
    },
    signal: {
      rounds: signal.daily.solved + signal.practice.solved,
      wins: signal.daily.solved + signal.practice.solved,
    },
    dropfour: {
      rounds: dropfour.daily.solved + dropfour.practice.played,
      wins: dropfour.daily.solved + dropfour.practice.won,
    },
    echo: {
      rounds: echo.daily.solved + echo.cleared,
      wins: echo.daily.solved + echo.cleared,
    },
  }

  let totalTrackedRounds = 0
  let totalTrackedWins = 0
  for (const r of Object.values(roundsBySlug)) {
    totalTrackedRounds += r.rounds
    totalTrackedWins += r.wins
  }

  // Strict win-rate denominator: only modes where both wins AND losses/attempts are recorded.
  const winLossPlayed =
    wordle.daily.played +
    wordle.practice.played +
    sudoku.daily.played +
    sudoku.practice.played +
    minesweeper.daily.played +
    minesweeper.practice.played +
    dropfour.practice.played
  const winLossWon =
    wordle.daily.won +
    wordle.practice.won +
    sudoku.daily.won +
    sudoku.practice.won +
    minesweeper.daily.won +
    minesweeper.practice.won +
    dropfour.practice.won

  const dailySolvedToday = dailyStatuses.filter((s) => s.state === 'won').length
  const dailyInProgressToday = dailyStatuses.filter((s) => s.state === 'play').length
  const dailyMissedToday = dailyStatuses.filter((s) => s.state === 'lost').length

  // Daily Hub rows
  const dailyMeta: Record<string, { totalSolved: number; highlight: string }> = {
    wordle: {
      totalSolved: wordle.daily.won,
      highlight: wordle.daily.played
        ? `${Math.round((100 * wordle.daily.won) / wordle.daily.played)}% win rate${wordle.daily.avgGuesses !== null ? ` · ${wordle.daily.avgGuesses.toFixed(1)} avg` : ''}`
        : 'No dailies finished',
    },
    sudoku: {
      totalSolved: sudoku.daily.won,
      highlight: sudoku.daily.played
        ? `${Math.round((100 * sudoku.daily.won) / sudoku.daily.played)}% win rate`
        : 'No dailies finished',
    },
    minesweeper: {
      totalSolved: minesweeper.daily.won,
      highlight: minesweeper.daily.played
        ? `${Math.round((100 * minesweeper.daily.won) / minesweeper.daily.played)}% win rate`
        : 'No dailies finished',
    },
    signal: {
      totalSolved: signal.daily.solved,
      highlight: signal.daily.solved
        ? `${signal.daily.perfect} three-star ${signal.daily.perfect === 1 ? 'solve' : 'solves'}`
        : 'No dailies solved',
    },
    dropfour: {
      totalSolved: dropfour.daily.solved,
      highlight: dropfour.daily.solved
        ? `${dropfour.daily.first} first-try ${dropfour.daily.first === 1 ? 'solve' : 'solves'}`
        : 'No dailies solved',
    },
    echo: {
      totalSolved: echo.daily.solved,
      highlight: echo.cleared ? `${echo.totalStars} level stars earned` : 'No dailies solved',
    },
  }

  const dailyRows: DailyOverviewRow[] = dailyGames.map((g) => {
    const status =
      dailyStatuses.find((s) => s.slug === g.slug) ??
      ({ slug: g.slug, state: 'new', label: `Daily #${day + 1}`, detail: '', streak: 0, best: 0 } as DailyStatus)
    const meta = dailyMeta[g.slug] ?? { totalSolved: 0, highlight: '' }
    return {
      slug: g.slug,
      name: g.name,
      status,
      totalSolved: meta.totalSolved,
      highlight: meta.highlight,
    }
  })

  // Top live & best daily streaks across the 6 daily games
  const liveMax = Math.max(0, ...dailyRows.map((r) => r.status.streak))
  const bestMax = Math.max(0, ...dailyRows.map((r) => r.status.best))
  const topLiveDailyStreak = {
    streak: liveMax,
    names: liveMax > 0 ? dailyRows.filter((r) => r.status.streak === liveMax).map((r) => r.name) : [],
  }
  const topBestDailyStreak = {
    streak: bestMax,
    names: bestMax > 0 ? dailyRows.filter((r) => r.status.best === bestMax).map((r) => r.name) : [],
  }

  // Streak comparison rows
  const streakRows: StreakRow[] = [
    ...dailyRows.map((r) => ({
      id: `${r.slug}-daily`,
      label: r.name,
      slug: r.slug,
      kind: 'Daily' as const,
      current: r.status.streak,
      best: r.status.best,
      note: 'Consecutive days',
    })),
    {
      id: 'dropfour-practice',
      label: 'Drop Four (vs CPU)',
      slug: 'dropfour',
      kind: 'Practice',
      current: dropfour.practice.streak,
      best: dropfour.practice.best,
      note: 'Unaided wins',
    },
  ]

  // Win-rate comparison rows (strict W/L tracked modes)
  const winRateRows: WinRateRow[] = []
  const pushRate = (id: string, label: string, slug: string, kind: 'Daily' | 'Practice', won: number, played: number, draw = 0) => {
    if (played <= 0) return
    const lost = Math.max(0, played - won - draw)
    winRateRows.push({ id, label, slug, kind, won, lost, draw, played, rate: (100 * won) / played })
  }
  pushRate('wordle-daily', 'Wordle', 'wordle', 'Daily', wordle.daily.won, wordle.daily.played)
  pushRate('wordle-practice', 'Wordle', 'wordle', 'Practice', wordle.practice.won, wordle.practice.played)
  pushRate('sudoku-daily', 'Sudoku', 'sudoku', 'Daily', sudoku.daily.won, sudoku.daily.played)
  pushRate('sudoku-practice', 'Sudoku', 'sudoku', 'Practice', sudoku.practice.won, sudoku.practice.played)
  pushRate('minesweeper-daily', 'Minesweeper', 'minesweeper', 'Daily', minesweeper.daily.won, minesweeper.daily.played)
  pushRate('minesweeper-practice', 'Minesweeper', 'minesweeper', 'Practice', minesweeper.practice.won, minesweeper.practice.played)
  for (const opp of DROPFOUR_OPPONENTS) {
    const t = dropfour.practice.opponents[opp]
    pushRate(`dropfour-${opp}`, `Drop Four vs ${DROPFOUR_OPPONENT_LABELS[opp]}`, 'dropfour', 'Practice', t.won, t.played, t.draw)
  }
  winRateRows.sort((a, b) => b.rate - a.rate || b.played - a.played)

  // Genre coverage
  const genreOrder: GameGenre[] = ['Puzzle', 'Word', 'Logic', 'Card']
  const genreRows: GenreRow[] = genreOrder.map((genre) => {
    const members = games.filter((g) => g.genre === genre)
    let active = 0
    let trackedRounds = 0
    let trackedWins = 0
    for (const m of members) {
      if (activeBySlug[m.slug]) active++
      const r = roundsBySlug[m.slug]
      if (r) {
        trackedRounds += r.rounds
        trackedWins += r.wins
      }
    }
    return { genre, totalGames: members.length, activeGames: active, trackedRounds, trackedWins }
  })

  // Daily vs. Practice mode totals (across the 4 games with both modes: Wordle, Sudoku, Minesweeper, Signal)
  const modeCompare: ModeCompareTotals = {
    dailyRounds: wordle.daily.played + sudoku.daily.played + minesweeper.daily.played + signal.daily.solved,
    dailyWins: wordle.daily.won + sudoku.daily.won + minesweeper.daily.won + signal.daily.solved,
    practiceRounds: wordle.practice.played + sudoku.practice.played + minesweeper.practice.played + signal.practice.solved,
    practiceWins: wordle.practice.won + sudoku.practice.won + minesweeper.practice.won + signal.practice.solved,
  }

  // All unfinished saved runs across the platform
  const activeRuns: ActiveRun[] = [
    ...wordle.activeRuns,
    ...sudoku.activeRuns,
    ...minesweeper.activeRuns,
    ...signal.activeRuns,
    ...dropfour.activeRuns,
    ...echo.activeRuns,
    ...merge.activeRuns,
  ]

  return {
    dateLabel: formatDay(now),
    day,
    updatedAt: now.getTime(),
    rawCount,
    totalGames: games.length,
    activeGames,
    totalTrackedRounds,
    totalTrackedWins,
    winLossPlayed,
    winLossWon,
    winLossRate: winLossPlayed > 0 ? (100 * winLossWon) / winLossPlayed : null,
    dailySolvedToday,
    dailyInProgressToday,
    dailyMissedToday,
    dailyTotalGames: dailyGames.length,
    topLiveDailyStreak,
    topBestDailyStreak,
    dailyStatuses,
    dailyRows,
    streakRows,
    winRateRows,
    genreRows,
    modeCompare,
    activeRuns,
    games: stats,
    activeBySlug,
  }
}

/** Reads the device-local saves and assembles full platform statistics. */
export function readPlatformStats(now: Date = new Date()): PlatformStats {
  const day = dayNumber(now)
  const dailyStatuses = readDailyStatuses(now)

  const rawByKey: Record<string, Record<string, unknown> | null> = {}
  let rawCount = 0
  for (const [slug, key] of Object.entries(STORAGE_KEYS)) {
    const raw = readRaw(key)
    if (raw !== null) rawCount++
    rawByKey[slug] = parseSave(raw)
  }

  const gameStats: PlatformStats['games'] = {
    wordle: readWordleStats(rawByKey.wordle, day),
    sudoku: readSudokuStats(rawByKey.sudoku, day),
    minesweeper: readMinesweeperStats(rawByKey.minesweeper, day),
    signal: readSignalStats(rawByKey.signal, day),
    dropfour: readDropFourStats(rawByKey.dropfour, day),
    echo: readEchoStats(rawByKey.echo, day),
    merge: readMergeStats(rawByKey['2048']),
    blackjack: readBlackjackStats(rawByKey.blackjack),
    verbal: readBestScore(rawByKey['verbal-memory']),
    number: readBestScore(rawByKey['number-memory']),
    visual: readBestScore(rawByKey['visual-memory']),
  }

  return assemblePlatformStats(gameStats, { now, rawCount, dailyStatuses })
}

// --- Formatting helpers ---

export function fmtDuration(secs: number): string {
  const s = Math.max(0, Math.floor(secs))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const rem = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(rem)}` : `${pad(m)}:${pad(rem)}`
}

/** Formats a millisecond duration as a compact readable span (e.g. "12s", "4m 05s", "1h 12m"). */
export function fmtDurationMs(ms: number): string {
  const totalSecs = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(totalSecs / 3600)
  const m = Math.floor((totalSecs % 3600) / 60)
  const s = totalSecs % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  if (h > 0) return `${h}h ${pad(m)}m`
  if (m > 0) return `${m}m ${pad(s)}s`
  return `${s}s`
}

export const fmtNum = (n: number): string => n.toLocaleString('en-US')

export const fmtPct = (num: number, den: number): string =>
  den > 0 ? `${Math.round((100 * num) / den)}%` : '–'

export const fmtMoney = (n: number): string =>
  `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US')}`

export function gameName(slug: string): string {
  return gamesBySlug[slug]?.name ?? slug
}

/** Downloads a JSON snapshot of all locally saved VoidLab stats and raw localStorage payloads. */
export function exportStatsJson(stats: PlatformStats): void {
  const rawSaves: Record<string, unknown> = {}
  for (const [slug, key] of Object.entries(STORAGE_KEYS)) {
    const raw = readRaw(key)
    if (raw === null) continue
    try {
      rawSaves[slug] = JSON.parse(raw)
    } catch {
      rawSaves[slug] = raw
    }
  }
  const activeUserId = getActiveUserId()
  const account = activeUserId
    ? {
        cache: readAccountCache(activeUserId),
        importState: readImportState(activeUserId),
      }
    : null
  const payload = {
    app: 'VoidLab',
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    day: stats.day + 1,
    summary: {
      activeGames: stats.activeGames,
      totalGames: stats.totalGames,
      totalTrackedRounds: stats.totalTrackedRounds,
      totalTrackedWins: stats.totalTrackedWins,
      winLossPlayed: stats.winLossPlayed,
      winLossWon: stats.winLossWon,
      dailySolvedToday: stats.dailySolvedToday,
      dailyTotalGames: stats.dailyTotalGames,
      topLiveDailyStreak: stats.topLiveDailyStreak,
      topBestDailyStreak: stats.topBestDailyStreak,
    },
    games: stats.games,
    rawSaves,
    frozenBaseline: readFrozenBaseline(),
    sessions: readLocalSessions(),
    account,
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const stamp = new Date().toISOString().slice(0, 10)
  a.href = url
  a.download = `voidlab-stats-${stamp}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
