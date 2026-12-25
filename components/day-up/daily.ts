import { games } from '@/games/registry/game-registry'
import type { GameDefinition } from '@/games/registry/game-types'

export type DailyState = 'new' | 'play' | 'won' | 'lost'

export interface DailyProgress {
  state: DailyState
  label: string
  detail: string
  streak: number
  best: number
}

export interface DailyStatus extends DailyProgress {
  slug: string
}

export const STATE_LABEL: Record<DailyState, string> = {
  new: 'Not started',
  play: 'In progress',
  won: 'Solved',
  lost: 'Missed',
}

/** Registry games with a daily mode, in registry order. */
export const dailyGames: GameDefinition[] = games.filter((g) => g.daily)

// Read-only view of the games' local saves (keys and shapes mirror the engines).
// Kept lightweight so platform pages do not pull full engines or word lists into their bundle.
const EPOCH_UTC = Date.UTC(2026, 0, 1)
const DAY_MS = 86_400_000
const dayNumber = (d: Date): number =>
  Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH_UTC) / DAY_MS)

const WORDLE_KEY = 'voidlab:wordle'
const SUDOKU_KEY = 'voidlab:sudoku'
const MINESWEEPER_KEY = 'voidlab:minesweeper'
const SIGNAL_KEY = 'voidlab:signal'
const DROPFOUR_KEY = 'voidlab:dropfour'
const ECHO_KEY = 'voidlab:echo'
const SUDOKU_DAILY_LEVELS = ['master', 'easy', 'medium', 'medium', 'hard', 'hard', 'expert'] as const
const SUDOKU_LEVEL_NAMES: Record<string, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  expert: 'Expert',
  master: 'Master',
  extreme: 'Extreme',
}
const MINESWEEPER_DAILY_LEVELS = ['hard', 'easy', 'easy', 'medium', 'medium', 'medium', 'hard'] as const
const MINESWEEPER_LEVELS: Record<string, { name: string; cells: number; mines: number }> = {
  easy: { name: 'Easy', cells: 81, mines: 10 },
  medium: { name: 'Medium', cells: 256, mines: 40 },
  hard: { name: 'Hard', cells: 480, mines: 99 },
}
const SIGNAL_DAILY_LEVELS = ['hard', 'easy', 'easy', 'medium', 'medium', 'medium', 'hard'] as const
const SIGNAL_LEVELS: Record<string, { name: string; cells: number }> = {
  easy: { name: 'Easy', cells: 25 },
  medium: { name: 'Medium', cells: 49 },
  hard: { name: 'Hard', cells: 81 },
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0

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

/** Same streak rule as the engines: a missed daily breaks the visible streak. */
function readStreak(stats: unknown, day: number) {
  if (!isRecord(stats) || !isRecord(stats.daily)) return { streak: 0, best: 0 }
  const { streak, best, lastWin } = stats.daily
  if (!isCount(streak) || !isCount(best) || !(lastWin === null || isCount(lastWin))) return { streak: 0, best: 0 }
  return { streak: lastWin !== null && lastWin < day - 1 ? 0 : streak, best }
}

function todayDaily(save: Record<string, unknown> | null, day: number): Record<string, unknown> | null {
  const daily = save?.daily
  return isRecord(daily) && daily.mode === 'daily' && daily.day === day ? daily : null
}

function fmtTime(secs: number) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(secs / 60))}:${pad(secs % 60)}`
}

function readWordle(save: Record<string, unknown> | null, day: number): DailyProgress {
  const label = `Daily #${day + 1}`
  const { streak, best } = readStreak(save?.stats, day)
  const daily = todayDaily(save, day)
  const untouched = 'Six tries, one secret word'
  if (!daily) return { state: 'new', label, detail: untouched, streak, best }

  const guesses = Array.isArray(daily.guesses)
    ? daily.guesses.filter((g) => typeof g === 'string' && /^[a-z]{5}$/.test(g)).length
    : 0
  const used = Math.min(guesses, 6)
  if (daily.status === 'won' && used > 0) {
    return { state: 'won', label, detail: `Solved in ${used} ${used === 1 ? 'guess' : 'guesses'}`, streak, best }
  }
  if (daily.status === 'lost' && used === 6) return { state: 'lost', label, detail: 'Out of tries for today', streak, best }
  if (used > 0) return { state: 'play', label, detail: `${used} of 6 guesses used`, streak, best }
  return { state: 'new', label, detail: untouched, streak, best }
}

function readSudoku(save: Record<string, unknown> | null, day: number, now: Date): DailyProgress {
  const daily = todayDaily(save, day)
  const fallbackLevel = SUDOKU_DAILY_LEVELS[now.getDay()] ?? 'medium'
  const level = daily && typeof daily.level === 'string' && daily.level in SUDOKU_LEVEL_NAMES ? daily.level : fallbackLevel
  const label = `Daily #${day + 1} · ${SUDOKU_LEVEL_NAMES[level]}`
  const { streak, best } = readStreak(save?.stats, day)
  if (!daily) return { state: 'new', label, detail: 'One grid, three mistakes allowed', streak, best }

  const v = daily.v
  const solution = daily.solution
  const filled =
    Array.isArray(v) && Array.isArray(solution) && v.length === 81 && solution.length === 81
      ? v.reduce<number>((n, x, i) => (x === solution[i] ? n + 1 : n), 0)
      : null

  if (daily.status === 'won' && filled === 81) {
    const secs = isCount(daily.secs) ? daily.secs : 0
    return { state: 'won', label, detail: `Solved in ${fmtTime(secs)}`, streak, best }
  }
  if (daily.status === 'lost') {
    // The first loss still has the engine's free second chance available.
    if (daily.second !== true) {
      return { state: 'play', label, detail: 'Out of mistakes · second chance left', streak, best }
    }
    return { state: 'lost', label, detail: 'Out of mistakes for today', streak, best }
  }
  return { state: 'play', label, detail: filled === null ? 'In progress' : `${filled}/81 filled`, streak, best }
}

function readMinesweeper(save: Record<string, unknown> | null, day: number, now: Date): DailyProgress {
  const daily = todayDaily(save, day)
  const fallbackLevel = MINESWEEPER_DAILY_LEVELS[now.getDay()] ?? 'easy'
  const level = daily && typeof daily.level === 'string' && daily.level in MINESWEEPER_LEVELS ? daily.level : fallbackLevel
  const cfg = MINESWEEPER_LEVELS[level]
  const label = `Daily #${day + 1} · ${cfg.name}`
  const { streak, best } = readStreak(save?.stats, day)
  const untouched = 'One board for everyone'
  if (!daily) return { state: 'new', label, detail: untouched, streak, best }

  const raw = daily.st
  const st: number[] | null =
    Array.isArray(raw) && raw.length === cfg.cells && raw.every((x) => x === 0 || x === 1 || x === 2)
      ? (raw as number[])
      : null
  if (daily.status === 'won' && st) {
    const secs = isCount(daily.secs) ? daily.secs : 0
    return { state: 'won', label, detail: `Cleared in ${fmtTime(secs)}`, streak, best }
  }
  if (daily.status === 'lost') return { state: 'lost', label, detail: 'Hit a mine', streak, best }
  if (daily.status === 'play' && daily.started === true && st) {
    const opened = st.filter((x) => x === 1).length
    const safe = cfg.cells - cfg.mines
    return { state: 'play', label, detail: `${opened}/${safe} safe squares open`, streak, best }
  }
  return { state: 'new', label, detail: untouched, streak, best }
}

function readSignal(save: Record<string, unknown> | null, day: number, now: Date): DailyProgress {
  const daily = todayDaily(save, day)
  const fallbackLevel = SIGNAL_DAILY_LEVELS[now.getDay()] ?? 'easy'
  const level = daily && typeof daily.level === 'string' && daily.level in SIGNAL_LEVELS ? daily.level : fallbackLevel
  const cfg = SIGNAL_LEVELS[level]
  const label = `Daily #${day + 1} · ${cfg.name}`
  const { streak, best } = readStreak(save?.stats, day)
  const untouched = 'One laser grid for everyone'
  if (!daily) return { state: 'new', label, detail: untouched, streak, best }

  const raw = daily.cur
  const cur: number[] | null =
    Array.isArray(raw) && raw.length === cfg.cells && raw.every((x) => x === 0 || x === 1) ? (raw as number[]) : null
  const moves = isCount(daily.moves) ? daily.moves : 0
  if (daily.status === 'won' && cur) {
    const secs = isCount(daily.secs) ? daily.secs : 0
    return { state: 'won', label, detail: `Solved in ${fmtTime(secs)}`, streak, best }
  }
  if (daily.status === 'play' && moves > 0 && cur) {
    return { state: 'play', label, detail: `${moves} ${moves === 1 ? 'turn' : 'turns'} so far`, streak, best }
  }
  return { state: 'new', label, detail: untouched, streak, best }
}

// Echo keeps its streak at the top level of the save instead of under stats.daily.
function readEchoStreak(stats: unknown, day: number) {
  if (!isRecord(stats)) return { streak: 0, best: 0 }
  const { streak, best, lastWin } = stats
  if (!isCount(streak) || !isCount(best) || !(lastWin === null || isCount(lastWin))) return { streak: 0, best: 0 }
  return { streak: lastWin !== null && lastWin < day - 1 ? 0 : streak, best }
}

function readEcho(save: Record<string, unknown> | null, day: number): DailyProgress {
  const label = `Daily #${day + 1}`
  const { streak, best } = readEchoStreak(save?.stats, day)
  const daily = save?.daily
  const today = isRecord(daily) && daily.day === day ? daily : null
  const untouched = 'Walk, record, rewind'
  if (!today) return { state: 'new', label, detail: untouched, streak, best }

  const live = typeof today.live === 'string' && /^[UDLRW]{0,60}$/.test(today.live) ? today.live : null
  if (today.done === true && live !== null) {
    const steps = live.length
    return { state: 'won', label, detail: `Solved in ${steps} ${steps === 1 ? 'step' : 'steps'}`, streak, best }
  }
  if (live !== null && live.length > 0) {
    return { state: 'play', label, detail: `${live.length} ${live.length === 1 ? 'step' : 'steps'} so far`, streak, best }
  }
  const echoes =
    Array.isArray(today.echoes) && today.echoes.length <= 8 && today.echoes.every((e) => typeof e === 'string')
      ? today.echoes.length
      : 0
  if (echoes > 0) return { state: 'play', label, detail: `${echoes} ${echoes === 1 ? 'echo' : 'echoes'} recorded`, streak, best }
  return { state: 'new', label, detail: untouched, streak, best }
}

function readDropFour(save: Record<string, unknown> | null, day: number): DailyProgress {
  const label = `Daily #${day + 1}`
  const { streak, best } = readStreak(save?.stats, day)
  const daily = save?.daily
  const today = isRecord(daily) && daily.day === day ? daily : null
  const untouched = 'Force a win in three moves'
  if (!today) return { state: 'new', label, detail: untouched, streak, best }

  if (today.status === 'solved') return { state: 'won', label, detail: 'Solved in three moves', streak, best }
  if (today.status === 'failed') return { state: 'lost', label, detail: 'The win slipped away', streak, best }
  if (today.status !== 'play') return { state: 'new', label, detail: untouched, streak, best }

  const moves = Array.isArray(today.moves)
    ? today.moves.filter((m) => typeof m === 'number' && Number.isInteger(m) && m >= 0 && m < 7).length
    : 0
  const turns = Math.ceil(Math.min(moves, 6) / 2)
  if (turns > 0) return { state: 'play', label, detail: `${turns} of 3 moves`, streak, best }

  // A retry keeps the attempt count going, and a hint counts as one extra attempt.
  const attempts = isCount(today.attempts) && today.attempts > 0 ? today.attempts : 1
  const hints = isCount(today.hints) ? today.hints : 0
  const used = attempts + (hints > 0 ? 1 : 0)
  if (used > 1) return { state: 'play', label, detail: `Attempt ${used}`, streak, best }
  return { state: 'new', label, detail: untouched, streak, best }
}

export function readDailyStatuses(now: Date): DailyStatus[] {
  const day = dayNumber(now)
  return dailyGames.map((g) => {
    let progress: DailyProgress
    if (g.slug === 'wordle') progress = readWordle(parseSave(readRaw(WORDLE_KEY)), day)
    else if (g.slug === 'sudoku') progress = readSudoku(parseSave(readRaw(SUDOKU_KEY)), day, now)
    else if (g.slug === 'minesweeper') progress = readMinesweeper(parseSave(readRaw(MINESWEEPER_KEY)), day, now)
    else if (g.slug === 'signal') progress = readSignal(parseSave(readRaw(SIGNAL_KEY)), day, now)
    else if (g.slug === 'dropfour') progress = readDropFour(parseSave(readRaw(DROPFOUR_KEY)), day)
    else if (g.slug === 'echo') progress = readEcho(parseSave(readRaw(ECHO_KEY)), day)
    else progress = { state: 'new', label: `Daily #${day + 1}`, detail: '', streak: 0, best: 0 }
    return { slug: g.slug, ...progress }
  })
}

export function formatDay(now: Date) {
  return now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
}
