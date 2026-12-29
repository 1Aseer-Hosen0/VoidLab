import {
  assemblePlatformStats,
  readPlatformStats,
  BOARD_LEVELS,
  BLACKJACK_START_BANK,
  DROPFOUR_OPPONENTS,
  ECHO_CAMPAIGN_COUNT,
  SUDOKU_LEVELS,
  dayNumber,
  type ActiveRun,
  type BestScoreStats,
  type BlackjackStats,
  type DropFourOpponent,
  type DropFourStats,
  type DropFourTally,
  type EchoStats,
  type MergeStats,
  type MinesweeperStats,
  type PlatformStats,
  type SignalStats,
  type SudokuLevel,
  type SudokuStats,
  type WordleStats,
} from '@/components/stats/stats-data'
import { gamesBySlug } from '@/games/registry/game-registry'
import { HISTORY_CLEARED_KEY } from '@/lib/settings/prefs'
import { ensureFrozenBaseline } from './bootstrap'
import {
  GAME_IDS,
  type FrozenBaseline,
  type GameBaselines,
  type GameId,
  type GameSession,
  type SessionOutcome,
  type StatBaseline,
} from './types'
import { isUuid, isValidGameSession } from './validators'
import {
  readAccountCache,
  readFrozenBaseline,
  readImportState,
  readJson,
  readLocalSessions,
  type CachedAchievement,
} from './store'

/**
 * Read side of the statistics pipeline: reconstructs the existing per-game
 * stat shapes from a frozen legacy baseline plus recorded sessions. Pure
 * functions only, so guests, accounts, and tests all share one calculation.
 */

const EPOCH_UTC = Date.UTC(2026, 0, 1)
const DAY_MS = 86_400_000

const dayOf = (iso: string): number => {
  const d = new Date(iso)
  return Math.floor(
    (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH_UTC) / DAY_MS,
  )
}

const bmax = (b: StatBaseline | undefined, key: string): number => {
  const v = b?.max[key]
  return typeof v === 'number' && Number.isFinite(v) ? v : 0
}
const bmin = (b: StatBaseline | undefined, key: string): number | undefined => {
  const v = b?.min[key]
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined
}
const bsum = (b: StatBaseline | undefined, key: string): number => {
  const v = b?.sum[key]
  return typeof v === 'number' && Number.isFinite(v) ? v : 0
}
const baseLastWin = (b: StatBaseline | undefined, prefix: string): number | null => {
  const v = b?.max[`${prefix}.last_win`]
  return typeof v === 'number' && v > 0 ? v - 1 : null
}

const detailNumber = (s: GameSession, key: string): number | null => {
  const v = s.details?.[key]
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}
const detailString = (s: GameSession, key: string): string | null => {
  const v = s.details?.[key]
  return typeof v === 'string' ? v : null
}
const detailBool = (s: GameSession, key: string): boolean | null => {
  const v = s.details?.[key]
  return typeof v === 'boolean' ? v : null
}

function sortSessions(sessions: GameSession[]): GameSession[] {
  return [...sessions].sort((a, b) => {
    const diff = Date.parse(a.endedAt) - Date.parse(b.endedAt)
    return diff !== 0 ? diff : a.clientId.localeCompare(b.clientId)
  })
}

function groupByGame(sessions: GameSession[]): Record<GameId, GameSession[]> {
  const out = {} as Record<GameId, GameSession[]>
  for (const id of GAME_IDS) out[id] = []
  for (const s of sessions) out[s.gameId].push(s)
  return out
}

function validDailyStreak(streak: number, lastWin: number | null, day: number): number {
  return lastWin !== null && lastWin < day - 1 ? 0 : streak
}

// --- Per-game builders -------------------------------------------------------

function buildWordle(
  b: StatBaseline | undefined,
  sessions: GameSession[],
  runs: ActiveRun[],
  day: number,
): WordleStats {
  const init = (mode: 'daily' | 'practice') => ({
    played: bsum(b, `${mode}.played`),
    won: bsum(b, `${mode}.won`),
    streak: bmax(b, `${mode}.streak`),
    best: bmax(b, `${mode}.best`),
    lastWin: baseLastWin(b, mode),
    total: bsum(b, `${mode}.total`),
    dist: [1, 2, 3, 4, 5, 6].map((n) => bsum(b, `${mode}.dist.${n}`)) as [
      number,
      number,
      number,
      number,
      number,
      number,
    ],
  })
  const daily = init('daily')
  const practice = init('practice')
  let last: WordleStats['last'] = null
  let lastAt = -Infinity

  for (const s of sessions) {
    const isDaily = s.mode === 'daily'
    const m = isDaily ? daily : practice
    m.played += 1
    const triesRaw = detailNumber(s, 'tries')
    const tries = triesRaw !== null ? Math.min(6, Math.max(1, Math.round(triesRaw))) : null
    if (s.outcome === 'win') {
      m.won += 1
      if (isDaily) {
        const d = dayOf(s.endedAt)
        m.streak = m.lastWin !== null && m.lastWin === d - 1 ? m.streak + 1 : 1
        m.lastWin = d
      } else {
        m.streak += 1
      }
      m.best = Math.max(m.best, m.streak)
      if (tries !== null) {
        m.total += tries
        m.dist[tries - 1] += 1
      }
    } else {
      m.streak = 0
    }
    const at = Date.parse(s.endedAt)
    if (at >= lastAt) {
      lastAt = at
      last = { mode: isDaily ? 'daily' : 'practice', tries: tries ?? 0 }
    }
  }

  const finish = (mode: 'daily' | 'practice', m: typeof daily) => ({
    played: m.played,
    won: m.won,
    streak: m.streak,
    liveStreak: mode === 'daily' ? validDailyStreak(m.streak, m.lastWin, day) : m.streak,
    best: m.best,
    total: m.total,
    avgGuesses: m.won > 0 && m.total > 0 ? m.total / m.won : null,
    lastWin: m.lastWin,
    dist: m.dist,
  })

  const dailyOut = finish('daily', daily)
  const practiceOut = finish('practice', practice)
  return {
    hasData: bmax(b, 'has_data') > 0 || dailyOut.played > 0 || practiceOut.played > 0 || runs.length > 0,
    hard: bmax(b, 'hard') > 0,
    daily: dailyOut,
    practice: practiceOut,
    last,
    activeRuns: runs,
  }
}

function readBaseTimes(b: StatBaseline | undefined, prefix: string, keys: readonly string[]) {
  const times: Record<string, number> = {}
  for (const k of keys) {
    const v = bmin(b, `${prefix}.times.${k}`)
    if (v !== undefined) times[k] = v
  }
  return times
}

function buildSudoku(
  b: StatBaseline | undefined,
  sessions: GameSession[],
  runs: ActiveRun[],
  day: number,
): SudokuStats {
  const init = (mode: 'daily' | 'practice') => ({
    played: bsum(b, `${mode}.played`),
    won: bsum(b, `${mode}.won`),
    streak: bmax(b, `${mode}.streak`),
    best: bmax(b, `${mode}.best`),
    lastWin: baseLastWin(b, mode),
    times: readBaseTimes(b, mode, SUDOKU_LEVELS) as Partial<Record<SudokuLevel, number>>,
  })
  const daily = init('daily')
  const practice = init('practice')
  let allTimeScore = bsum(b, 'all_time_score')

  for (const s of sessions) {
    const isDaily = s.mode === 'daily'
    const m = isDaily ? daily : practice
    m.played += 1
    if (typeof s.score === 'number' && s.score > 0) allTimeScore += s.score
    const lvlRaw = detailString(s, 'level')
    const lvl = lvlRaw && (SUDOKU_LEVELS as readonly string[]).includes(lvlRaw) ? (lvlRaw as SudokuLevel) : null
    const secs = detailNumber(s, 'secs') ?? (s.durationMs !== null ? s.durationMs / 1000 : null)
    if (s.outcome === 'win') {
      m.won += 1
      if (isDaily) {
        const d = dayOf(s.endedAt)
        m.streak = m.lastWin !== null && m.lastWin === d - 1 ? m.streak + 1 : 1
        m.lastWin = d
      } else {
        m.streak += 1
      }
      m.best = Math.max(m.best, m.streak)
      if (lvl && secs !== null && secs >= 0) {
        const prev = m.times[lvl]
        m.times[lvl] = prev === undefined ? secs : Math.min(prev, secs)
      }
    } else {
      m.streak = 0
    }
  }

  const finish = (mode: 'daily' | 'practice', m: typeof daily) => ({
    played: m.played,
    won: m.won,
    streak: m.streak,
    liveStreak: mode === 'daily' ? validDailyStreak(m.streak, m.lastWin, day) : m.streak,
    best: m.best,
    lastWin: m.lastWin,
    times: m.times,
  })
  const dailyOut = finish('daily', daily)
  const practiceOut = finish('practice', practice)
  return {
    hasData:
      bmax(b, 'has_data') > 0 ||
      allTimeScore > 0 ||
      dailyOut.played > 0 ||
      practiceOut.played > 0 ||
      runs.length > 0,
    allTimeScore,
    daily: dailyOut,
    practice: practiceOut,
    activeRuns: runs,
  }
}

function buildMinesweeper(
  b: StatBaseline | undefined,
  sessions: GameSession[],
  runs: ActiveRun[],
  day: number,
): MinesweeperStats {
  const init = (mode: 'daily' | 'practice') => {
    const rates: Partial<Record<'easy' | 'medium' | 'hard', number>> = {}
    for (const k of BOARD_LEVELS) {
      const v = b?.max[`${mode}.rate.${k}`]
      if (typeof v === 'number' && Number.isFinite(v)) rates[k] = v
    }
    return {
      played: bsum(b, `${mode}.played`),
      won: bsum(b, `${mode}.won`),
      streak: bmax(b, `${mode}.streak`),
      best: bmax(b, `${mode}.best`),
      lastWin: baseLastWin(b, mode),
      times: readBaseTimes(b, mode, BOARD_LEVELS) as Partial<Record<'easy' | 'medium' | 'hard', number>>,
      rates,
    }
  }
  const daily = init('daily')
  const practice = init('practice')

  for (const s of sessions) {
    const isDaily = s.mode === 'daily'
    const m = isDaily ? daily : practice
    m.played += 1
    const lvlRaw = detailString(s, 'level')
    const lvl =
      lvlRaw && (BOARD_LEVELS as readonly string[]).includes(lvlRaw)
        ? (lvlRaw as 'easy' | 'medium' | 'hard')
        : null
    const secs = detailNumber(s, 'secs') ?? (s.durationMs !== null ? s.durationMs / 1000 : null)
    if (s.outcome === 'win') {
      m.won += 1
      if (isDaily) {
        const d = dayOf(s.endedAt)
        m.streak = m.lastWin !== null && m.lastWin === d - 1 ? m.streak + 1 : 1
        m.lastWin = d
      } else {
        m.streak += 1
      }
      m.best = Math.max(m.best, m.streak)
      if (lvl && secs !== null && secs >= 0) {
        const prev = m.times[lvl]
        m.times[lvl] = prev === undefined ? secs : Math.min(prev, secs)
        let rate = detailNumber(s, 'rate')
        if (rate === null) {
          const bv = detailNumber(s, 'bv')
          rate = bv !== null && secs > 0 ? bv / secs : null
        }
        if (rate !== null && rate >= 0) {
          const prevRate = m.rates[lvl]
          m.rates[lvl] = prevRate === undefined ? rate : Math.max(prevRate, rate)
        }
      }
    } else {
      m.streak = 0
    }
  }

  const finish = (mode: 'daily' | 'practice', m: typeof daily) => ({
    played: m.played,
    won: m.won,
    streak: m.streak,
    liveStreak: mode === 'daily' ? validDailyStreak(m.streak, m.lastWin, day) : m.streak,
    best: m.best,
    lastWin: m.lastWin,
    times: m.times,
    rates: m.rates,
  })
  const dailyOut = finish('daily', daily)
  const practiceOut = finish('practice', practice)
  return {
    hasData:
      bmax(b, 'has_data') > 0 ||
      dailyOut.played > 0 ||
      practiceOut.played > 0 ||
      runs.length > 0,
    daily: dailyOut,
    practice: practiceOut,
    activeRuns: runs,
  }
}

function buildSignal(
  b: StatBaseline | undefined,
  sessions: GameSession[],
  runs: ActiveRun[],
  day: number,
): SignalStats {
  const init = (mode: 'daily' | 'practice') => ({
    solved: bsum(b, `${mode}.solved`),
    perfect: bsum(b, `${mode}.perfect`),
    streak: bmax(b, `${mode}.streak`),
    best: bmax(b, `${mode}.best`),
    lastWin: baseLastWin(b, mode),
    times: readBaseTimes(b, mode, BOARD_LEVELS) as Partial<Record<'easy' | 'medium' | 'hard', number>>,
  })
  const daily = init('daily')
  const practice = init('practice')

  for (const s of sessions) {
    if (s.outcome !== 'win') continue
    const isDaily = s.mode === 'daily'
    const m = isDaily ? daily : practice
    let rating = detailNumber(s, 'rating')
    if (rating === null) rating = detailBool(s, 'perfect') ? 3 : null
    const perfect = rating === 3
    m.solved += 1
    if (perfect) m.perfect += 1
    if (isDaily) {
      const d = dayOf(s.endedAt)
      m.streak = m.lastWin !== null && m.lastWin === d - 1 ? m.streak + 1 : 1
      m.lastWin = d
    } else {
      // Mirrors the engine: practice streaks count consecutive 3-star solves and reset lastWin.
      m.streak = perfect ? m.streak + 1 : 0
      m.lastWin = null
    }
    m.best = Math.max(m.best, m.streak)
    const lvlRaw = detailString(s, 'level')
    const lvl =
      lvlRaw && (BOARD_LEVELS as readonly string[]).includes(lvlRaw)
        ? (lvlRaw as 'easy' | 'medium' | 'hard')
        : null
    const secs = detailNumber(s, 'secs') ?? (s.durationMs !== null ? s.durationMs / 1000 : null)
    if (lvl && secs !== null && secs >= 0) {
      const prev = m.times[lvl]
      m.times[lvl] = prev === undefined ? secs : Math.min(prev, secs)
    }
  }

  const finish = (mode: 'daily' | 'practice', m: typeof daily) => ({
    solved: m.solved,
    perfect: m.perfect,
    streak: m.streak,
    liveStreak: mode === 'daily' ? validDailyStreak(m.streak, m.lastWin, day) : m.streak,
    best: m.best,
    lastWin: m.lastWin,
    times: m.times,
  })
  const dailyOut = finish('daily', daily)
  const practiceOut = finish('practice', practice)
  return {
    hasData:
      bmax(b, 'has_data') > 0 ||
      dailyOut.solved > 0 ||
      practiceOut.solved > 0 ||
      runs.length > 0,
    daily: dailyOut,
    practice: practiceOut,
    activeRuns: runs,
  }
}

function buildDropFour(
  b: StatBaseline | undefined,
  sessions: GameSession[],
  runs: ActiveRun[],
  day: number,
): DropFourStats {
  const daily = {
    solved: bsum(b, 'daily.solved'),
    first: bsum(b, 'daily.first'),
    streak: bmax(b, 'daily.streak'),
    best: bmax(b, 'daily.best'),
    lastWin: baseLastWin(b, 'daily'),
  }
  const opponents: Record<DropFourOpponent, DropFourTally> = {
    rookie: { won: 0, lost: 0, draw: 0, played: 0 },
    warden: { won: 0, lost: 0, draw: 0, played: 0 },
    oracle: { won: 0, lost: 0, draw: 0, played: 0 },
  }
  for (const opp of DROPFOUR_OPPONENTS) {
    const won = bsum(b, `practice.${opp}.won`)
    const lost = bsum(b, `practice.${opp}.lost`)
    const draw = bsum(b, `practice.${opp}.draw`)
    opponents[opp] = { won, lost, draw, played: won + lost + draw }
  }
  let pStreak = bmax(b, 'practice.streak')
  let pBest = bmax(b, 'practice.best')

  for (const s of sessions) {
    if (s.mode === 'daily') {
      daily.solved += 1
      const attempts = detailNumber(s, 'attempts')
      const first = detailBool(s, 'first') ?? (attempts !== null && attempts === 1)
      if (first) daily.first += 1
      const d = dayOf(s.endedAt)
      daily.streak = daily.lastWin !== null && daily.lastWin === d - 1 ? daily.streak + 1 : 1
      daily.lastWin = d
      daily.best = Math.max(daily.best, daily.streak)
      continue
    }
    const oppRaw = detailString(s, 'opponent')
    if (!oppRaw || !(DROPFOUR_OPPONENTS as readonly string[]).includes(oppRaw)) {
      if (s.outcome === 'win') {
        const assisted = detailBool(s, 'assisted') === true
        pStreak = assisted ? pStreak : pStreak + 1
        pBest = Math.max(pBest, pStreak)
      } else {
        pStreak = 0
      }
      continue
    }
    const opp = oppRaw as DropFourOpponent
    const tally = opponents[opp]
    if (s.outcome === 'win') {
      tally.won += 1
      const assisted = detailBool(s, 'assisted') === true
      pStreak = assisted ? pStreak : pStreak + 1
    } else if (s.outcome === 'draw') {
      tally.draw += 1
      pStreak = 0
    } else {
      tally.lost += 1
      pStreak = 0
    }
    tally.played = tally.won + tally.lost + tally.draw
    pBest = Math.max(pBest, pStreak)
  }

  const won = opponents.rookie.won + opponents.warden.won + opponents.oracle.won
  const lost = opponents.rookie.lost + opponents.warden.lost + opponents.oracle.lost
  const draw = opponents.rookie.draw + opponents.warden.draw + opponents.oracle.draw
  const played = won + lost + draw
  return {
    hasData: bmax(b, 'has_data') > 0 || daily.solved > 0 || played > 0 || runs.length > 0,
    daily: {
      solved: daily.solved,
      first: daily.first,
      streak: daily.streak,
      liveStreak: validDailyStreak(daily.streak, daily.lastWin, day),
      best: daily.best,
      lastWin: daily.lastWin,
    },
    practice: { opponents, won, lost, draw, played, streak: pStreak, best: pBest },
    activeRuns: runs,
  }
}

function buildEcho(
  b: StatBaseline | undefined,
  sessions: GameSession[],
  runs: ActiveRun[],
  day: number,
): EchoStats {
  const daily = {
    solved: bsum(b, 'daily.solved'),
    streak: bmax(b, 'daily.streak'),
    best: bmax(b, 'daily.best'),
    lastWin: baseLastWin(b, 'daily'),
  }
  let currentLevel = Math.min(999_999, Math.max(0, Math.round(bmax(b, 'current_level'))))
  const starDist: [number, number, number] = [
    bsum(b, 'star_dist.1'),
    bsum(b, 'star_dist.2'),
    bsum(b, 'star_dist.3'),
  ]
  const campaignStars: (0 | 1 | 2 | 3)[] = Array.from({ length: ECHO_CAMPAIGN_COUNT }, (_, i) => {
    const v = Math.round(bmax(b, `campaign.${i + 1}`))
    return (v >= 1 && v <= 3 ? v : 0) as 0 | 1 | 2 | 3
  })
  let totalStars = bsum(b, 'total_stars')
  let endlessCleared = bsum(b, 'endless_cleared')
  let cleared = bsum(b, 'cleared')

  for (const s of sessions) {
    if (s.outcome !== 'win') continue
    if (s.mode === 'daily') {
      daily.solved += 1
      const d = dayOf(s.endedAt)
      daily.streak = daily.lastWin !== null && daily.lastWin === d - 1 ? daily.streak + 1 : 1
      daily.lastWin = d
      daily.best = Math.max(daily.best, daily.streak)
      continue
    }
    const starsRaw = detailNumber(s, 'stars')
    const stars = starsRaw !== null ? Math.min(3, Math.max(1, Math.round(starsRaw))) : 1
    cleared += 1
    totalStars += stars
    starDist[stars - 1] += 1
    const levelRaw = detailNumber(s, 'level')
    if (levelRaw !== null && levelRaw >= 1) {
      const levelNum = Math.floor(levelRaw)
      if (levelNum > ECHO_CAMPAIGN_COUNT) endlessCleared += 1
      else {
        const idx = levelNum - 1
        campaignStars[idx] = Math.max(campaignStars[idx], stars) as 0 | 1 | 2 | 3
      }
      currentLevel = Math.max(currentLevel, Math.min(999_999, levelNum))
    }
  }

  const campaignCleared = campaignStars.filter((s) => s > 0).length
  const perfect = starDist[2]
  return {
    hasData: bmax(b, 'has_data') > 0 || daily.solved > 0 || cleared > 0 || runs.length > 0,
    daily: {
      solved: daily.solved,
      streak: daily.streak,
      liveStreak: validDailyStreak(daily.streak, daily.lastWin, day),
      best: daily.best,
      lastWin: daily.lastWin,
    },
    currentLevel,
    cleared,
    totalStars,
    perfect,
    starDist,
    campaignStars,
    campaignCleared,
    endlessCleared,
    activeRuns: runs,
  }
}

function buildMerge(
  b: StatBaseline | undefined,
  sessions: GameSession[],
  runs: ActiveRun[],
): MergeStats {
  let best = bmax(b, 'best')
  for (const s of sessions) {
    if (typeof s.score === 'number' && s.score > best) best = s.score
  }
  return {
    hasData: bmax(b, 'has_data') > 0 || sessions.length > 0 || runs.length > 0,
    best,
    activeScore: 0,
    maxTile: 0,
    histLen: bsum(b, 'hist_len'),
    wonActive: false,
    activeRuns: runs,
  }
}

function buildBlackjack(b: StatBaseline | undefined, sessions: GameSession[]): BlackjackStats {
  const hasLegacy = bmax(b, 'has_data') > 0
  let bank = hasLegacy ? bmax(b, 'bank') : BLACKJACK_START_BANK
  let peak = hasLegacy ? bmax(b, 'peak') : 0
  let lastBet = hasLegacy ? bmax(b, 'last_bet') : 0
  let hasData = hasLegacy
  if (sessions.length > 0) {
    hasData = true
    if (!hasLegacy) peak = Math.max(peak, BLACKJACK_START_BANK)
    for (const s of sessions) {
      const net = detailNumber(s, 'net') ?? 0
      bank = Math.max(0, bank + net)
      peak = Math.max(peak, bank)
      const bet = detailNumber(s, 'bet')
      if (bet !== null && bet >= 0) lastBet = bet
    }
  }
  return { hasData, bank, peak, lastBet, net: bank - BLACKJACK_START_BANK }
}

function buildBestScore(b: StatBaseline | undefined, sessions: GameSession[]): BestScoreStats {
  let best = bmax(b, 'best')
  for (const s of sessions) {
    if (typeof s.score === 'number' && s.score > best) best = s.score
  }
  return { hasData: bmax(b, 'has_data') > 0 || sessions.length > 0, best }
}

/** Builds the per-game stats block from a baseline + recorded sessions. */
export function buildAccountGames(
  baseline: GameBaselines,
  sessions: GameSession[],
  localGames?: PlatformStats['games'],
  now: Date = new Date(),
): PlatformStats['games'] {
  const day = dayNumber(now)
  const grouped = groupByGame(sortSessions(sessions))
  return {
    wordle: buildWordle(baseline.wordle, grouped.wordle, localGames?.wordle.activeRuns ?? [], day),
    sudoku: buildSudoku(baseline.sudoku, grouped.sudoku, localGames?.sudoku.activeRuns ?? [], day),
    minesweeper: buildMinesweeper(
      baseline.minesweeper,
      grouped.minesweeper,
      localGames?.minesweeper.activeRuns ?? [],
      day,
    ),
    signal: buildSignal(baseline.signal, grouped.signal, localGames?.signal.activeRuns ?? [], day),
    dropfour: buildDropFour(baseline.dropfour, grouped.dropfour, localGames?.dropfour.activeRuns ?? [], day),
    echo: buildEcho(baseline.echo, grouped.echo, localGames?.echo.activeRuns ?? [], day),
    merge: buildMerge(baseline['2048'], grouped['2048'], localGames?.merge.activeRuns ?? []),
    blackjack: buildBlackjack(baseline.blackjack, grouped.blackjack),
    verbal: buildBestScore(baseline['verbal-memory'], grouped['verbal-memory']),
    number: buildBestScore(baseline['number-memory'], grouped['number-memory']),
    visual: buildBestScore(baseline['visual-memory'], grouped['visual-memory']),
  }
}

export interface ScopedStatsInput {
  baseline: GameBaselines
  sessions: GameSession[]
  /** Device-local stats from `readPlatformStats(now)`; supplies active runs and today's daily states. */
  local: PlatformStats
  now?: Date
  /** Number of raw local save keys present; defaults to the number of games with data. */
  rawCount?: number
}

/**
 * Guest or account statistics: frozen/cloud baseline + that owner's sessions,
 * plus device-local in-progress runs and today's daily states.
 */
export function selectScopedStats(input: ScopedStatsInput): PlatformStats {
  const now = input.now ?? new Date()
  const local = input.local

  const seen = new Set<string>()
  const sessions: GameSession[] = []
  for (const s of input.sessions) {
    if (!isValidGameSession(s)) continue
    const id = s.clientId.toLowerCase()
    if (seen.has(id)) continue
    seen.add(id)
    sessions.push(s)
  }

  const games = buildAccountGames(input.baseline, sessions, local.games, now)
  const day = dayNumber(now)

  const dailyMap: Record<string, { streak: number; best: number; lastWin: number | null }> = {
    wordle: {
      streak: games.wordle.daily.streak,
      best: games.wordle.daily.best,
      lastWin: games.wordle.daily.lastWin,
    },
    sudoku: {
      streak: games.sudoku.daily.streak,
      best: games.sudoku.daily.best,
      lastWin: games.sudoku.daily.lastWin,
    },
    minesweeper: {
      streak: games.minesweeper.daily.streak,
      best: games.minesweeper.daily.best,
      lastWin: games.minesweeper.daily.lastWin,
    },
    signal: {
      streak: games.signal.daily.streak,
      best: games.signal.daily.best,
      lastWin: games.signal.daily.lastWin,
    },
    dropfour: {
      streak: games.dropfour.daily.streak,
      best: games.dropfour.daily.best,
      lastWin: games.dropfour.daily.lastWin,
    },
    echo: {
      streak: games.echo.daily.streak,
      best: games.echo.daily.best,
      lastWin: games.echo.daily.lastWin,
    },
  }

  const dailyStatuses = local.dailyStatuses.map((status) => {
    const d = dailyMap[status.slug]
    if (!d) return status
    // Today's win/in-progress state is device-local; streaks come from the scoped records.
    return {
      ...status,
      streak: validDailyStreak(d.streak, d.lastWin, day),
      best: d.best,
    }
  })

  const rawCount = typeof input.rawCount === 'number' ? input.rawCount : Object.values(games).filter((g) => g.hasData).length
  return assemblePlatformStats(games, { now, rawCount, dailyStatuses })
}

// --- Overall, activity, per-game, achievements -------------------------------

export interface AccountOverall {
  activeGames: number
  totalGames: number
  totalRounds: number
  totalWinsOrSolves: number
  winRate: number | null
  sessionsLogged: number
  timedSessions: number
  totalDurationMs: number
  avgDurationMs: number | null
  activeDays: number
  firstSessionAt: string | null
  lastSessionAt: string | null
  topLiveDailyStreak: PlatformStats['topLiveDailyStreak']
  topBestDailyStreak: PlatformStats['topBestDailyStreak']
}

export function computeOverall(stats: PlatformStats, sessions: GameSession[]): AccountOverall {
  let totalDurationMs = 0
  let timedSessions = 0
  const days = new Set<string>()
  let first: string | null = null
  let last: string | null = null
  for (const s of sessions) {
    if (s.durationMs !== null) {
      totalDurationMs += s.durationMs
      timedSessions += 1
    }
    days.add(localDateKey(new Date(s.endedAt)))
    const t = Date.parse(s.endedAt)
    if (first === null || t < Date.parse(first)) first = s.endedAt
    if (last === null || t > Date.parse(last)) last = s.endedAt
  }
  return {
    activeGames: stats.activeGames,
    totalGames: stats.totalGames,
    totalRounds: stats.totalTrackedRounds,
    totalWinsOrSolves: stats.totalTrackedWins,
    winRate: stats.winLossRate,
    sessionsLogged: sessions.length,
    timedSessions,
    totalDurationMs,
    avgDurationMs: timedSessions > 0 ? totalDurationMs / timedSessions : null,
    activeDays: days.size,
    firstSessionAt: first,
    lastSessionAt: last,
    topLiveDailyStreak: stats.topLiveDailyStreak,
    topBestDailyStreak: stats.topBestDailyStreak,
  }
}

export function localDateKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export interface ActivityDay {
  key: string
  label: string
  count: number
}
export interface ActivityWeek {
  key: string
  label: string
  count: number
}
export interface ActivityMonth {
  key: string
  label: string
  count: number
}
export interface ActivitySummary {
  daily: ActivityDay[]
  weekly: ActivityWeek[]
  monthly: ActivityMonth[]
  activeDayStreak: number
  busiestDay: ActivityDay | null
}

const startOfLocalDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const addDays = (d: Date, n: number): Date => {
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
  return next
}

export function buildActivity(sessions: GameSession[], now: Date = new Date(), maxDaily = 14): ActivitySummary {
  // Clearing play history records a watermark; sessions finished before it stay
  // in totals and saves but drop out of the calendar.
  const cleared = readJson<unknown>(HISTORY_CLEARED_KEY, null)
  const clearedAtRaw =
    cleared && typeof cleared === 'object' && typeof (cleared as { at?: unknown }).at === 'string'
      ? Date.parse((cleared as { at: string }).at)
      : NaN
  const hideBefore = Number.isFinite(clearedAtRaw) ? clearedAtRaw : null

  const counts = new Map<string, number>()
  for (const s of sessions) {
    if (hideBefore !== null && Date.parse(s.endedAt) < hideBefore) continue
    const key = localDateKey(new Date(s.endedAt))
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }

  const today = startOfLocalDay(now)
  const daily: ActivityDay[] = []
  for (let i = maxDaily - 1; i >= 0; i -= 1) {
    const d = addDays(today, -i)
    const key = localDateKey(d)
    daily.push({
      key,
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      count: counts.get(key) ?? 0,
    })
  }

  // Weekly buckets: 8 most recent weeks starting on Monday.
  const weekday = (today.getDay() + 6) % 7 // Monday = 0
  const weekStart = addDays(today, -weekday)
  const weekly: ActivityWeek[] = []
  for (let i = 7; i >= 0; i -= 1) {
    const start = addDays(weekStart, -i * 7)
    let count = 0
    for (let d = 0; d < 7; d += 1) count += counts.get(localDateKey(addDays(start, d))) ?? 0
    weekly.push({
      key: localDateKey(start),
      label: start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      count,
    })
  }

  // Monthly buckets: last 6 calendar months.
  const monthly: ActivityMonth[] = []
  for (let i = 5; i >= 0; i -= 1) {
    const first = new Date(today.getFullYear(), today.getMonth() - i, 1)
    const nextFirst = new Date(today.getFullYear(), today.getMonth() - i + 1, 1)
    let count = 0
    for (const [key, n] of counts) {
      const [y, m, d] = key.split('-').map(Number)
      const date = new Date(y!, m! - 1, d!)
      if (date >= first && date < nextFirst) count += n
    }
    monthly.push({
      key: `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}`,
      label: first.toLocaleDateString('en-US', { month: 'short' }),
      count,
    })
  }

  // Consecutive active days ending today (or yesterday if today has no activity yet).
  let cursor = counts.has(localDateKey(today)) ? today : addDays(today, -1)
  let activeDayStreak = 0
  while (counts.has(localDateKey(cursor))) {
    activeDayStreak += 1
    cursor = addDays(cursor, -1)
  }

  let busiestDay: ActivityDay | null = null
  for (const d of daily) {
    if (d.count > 0 && (!busiestDay || d.count > busiestDay.count)) busiestDay = d
  }

  return { daily, weekly, monthly, activeDayStreak, busiestDay }
}

export interface PerGameStat {
  gameId: GameId
  slug: string
  name: string
  sessions: number
  firstAt: string | null
  lastAt: string | null
  timedSessions: number
  totalDurationMs: number
  avgDurationMs: number | null
  scoredSessions: number
  avgScore: number | null
  bestScore: number | null
  outcomes: Record<SessionOutcome, number>
  winRate: number | null
  hasLegacy: boolean
}

export function buildPerGameStats(
  baseline: GameBaselines,
  sessions: GameSession[],
): PerGameStat[] {
  const grouped = groupByGame(sortSessions(sessions))
  return GAME_IDS.map((gameId) => {
    const list = grouped[gameId]
    const outcomes: Record<SessionOutcome, number> = {
      win: 0,
      loss: 0,
      draw: 0,
      complete: 0,
      score: 0,
    }
    let totalDurationMs = 0
    let timedSessions = 0
    let scoreSum = 0
    let scoredSessions = 0
    let bestScore: number | null = null
    for (const s of list) {
      outcomes[s.outcome] += 1
      if (s.durationMs !== null) {
        totalDurationMs += s.durationMs
        timedSessions += 1
      }
      if (typeof s.score === 'number') {
        scoredSessions += 1
        scoreSum += s.score
        if (bestScore === null || s.score > bestScore) bestScore = s.score
      }
    }
    const decided = outcomes.win + outcomes.loss
    const b = baseline[gameId]
    const hasLegacy = Boolean(
      b && (Object.keys(b.max).length || Object.keys(b.min).length || Object.keys(b.sum).length),
    )
    return {
      gameId,
      slug: gameId,
      name: gamesBySlug[gameId]?.name ?? gameId,
      sessions: list.length,
      firstAt: list.length > 0 ? list[0]!.endedAt : null,
      lastAt: list.length > 0 ? list[list.length - 1]!.endedAt : null,
      timedSessions,
      totalDurationMs,
      avgDurationMs: timedSessions > 0 ? totalDurationMs / timedSessions : null,
      scoredSessions,
      avgScore: scoredSessions > 0 ? scoreSum / scoredSessions : null,
      bestScore,
      outcomes,
      winRate: decided > 0 ? outcomes.win / decided : null,
      hasLegacy,
    }
  })
}

export interface AchievementDef {
  id: string
  title: string
  description: string
  target: number
}

export const ACHIEVEMENT_DEFS: AchievementDef[] = [
  { id: 'first_steps', title: 'First steps', description: 'Finish a round in any game.', target: 1 },
  { id: 'regular_player', title: 'Regular player', description: 'Record 25 tracked rounds or solves.', target: 25 },
  { id: 'dedicated_player', title: 'Dedicated player', description: 'Record 100 tracked rounds or solves.', target: 100 },
  { id: 'daily_devotee', title: 'Daily devotee', description: 'Reach a 7-day daily streak in any game.', target: 7 },
  { id: 'streak_keeper', title: 'Streak keeper', description: 'Reach a 30-day daily streak in any game.', target: 30 },
  { id: 'wordle_ace', title: 'Wordle ace', description: 'Win 10 Wordle rounds.', target: 10 },
  { id: 'sudoku_sage', title: 'Sudoku sage', description: 'Solve 10 Sudoku puzzles.', target: 10 },
  { id: 'mine_master', title: 'Mine master', description: 'Clear 10 Minesweeper boards.', target: 10 },
  { id: 'signal_specialist', title: 'Signal specialist', description: 'Solve 10 Signal puzzles.', target: 10 },
  { id: 'dropfour_tactician', title: 'Drop Four tactician', description: 'Win 10 Drop Four rounds.', target: 10 },
  { id: 'echo_explorer', title: 'Echo explorer', description: 'Clear 15 Echo levels.', target: 15 },
  { id: 'merge_2048', title: '2048 club', description: 'Reach a 2,048 tile in 2048.', target: 2048 },
  { id: 'high_roller', title: 'High roller', description: 'Peak at $2,000 or more in Blackjack.', target: 2000 },
  { id: 'verbal_ace', title: 'Verbal ace', description: 'Score 15 in Verbal Memory.', target: 15 },
  { id: 'number_ninja', title: 'Number ninja', description: 'Reach level 10 in Number Memory.', target: 10 },
  { id: 'visual_echo', title: 'Visual echo', description: 'Reach level 10 in Visual Memory.', target: 10 },
]

export interface AchievementState extends AchievementDef {
  unlocked: boolean
  current: number
  unlockedAt: string | null
}

function achievementProgress(stats: PlatformStats, sessionsCount: number) {
  const g = stats.games
  const firstSteps = stats.activeGames > 0 || sessionsCount > 0 ? 1 : 0
  const dropFourWins = g.dropfour.daily.solved + g.dropfour.practice.won
  // Derived from the per-game records themselves rather than today's local
  // daily statuses, so records-only evaluation (cloud sync) sees daily streaks.
  const bestDailyStreak = Math.max(
    g.wordle.daily.best,
    g.sudoku.daily.best,
    g.minesweeper.daily.best,
    g.signal.daily.best,
    g.dropfour.daily.best,
    g.echo.daily.best,
  )
  const map: Record<string, number> = {
    first_steps: firstSteps,
    regular_player: stats.totalTrackedRounds,
    dedicated_player: stats.totalTrackedRounds,
    daily_devotee: bestDailyStreak,
    streak_keeper: bestDailyStreak,
    wordle_ace: g.wordle.daily.won + g.wordle.practice.won,
    sudoku_sage: g.sudoku.daily.won + g.sudoku.practice.won,
    mine_master: g.minesweeper.daily.won + g.minesweeper.practice.won,
    signal_specialist: g.signal.daily.solved + g.signal.practice.solved,
    dropfour_tactician: dropFourWins,
    echo_explorer: g.echo.cleared,
    merge_2048: g.merge.best,
    high_roller: g.blackjack.hasData ? g.blackjack.peak : 0,
    verbal_ace: g.verbal.best,
    number_ninja: g.number.best,
    visual_echo: g.visual.best,
  }
  return map
}

/** Deterministically evaluates every achievement from reconstructed stats. */
export function evaluateAchievements(
  stats: PlatformStats,
  sessionsCount: number,
  existing: CachedAchievement[] = [],
): AchievementState[] {
  const progress = achievementProgress(stats, sessionsCount)
  const existingById = new Map(existing.map((a) => [a.achievementId, a]))
  return ACHIEVEMENT_DEFS.map((def) => {
    const current = Math.max(0, Math.floor(progress[def.id] ?? 0))
    const unlocked = current >= def.target
    const existingEntry = existingById.get(def.id)
    return {
      ...def,
      current: Math.min(current, def.target),
      unlocked,
      unlockedAt: unlocked ? (existingEntry?.unlockedAt ?? null) : null,
    }
  })
}

/** Achievements that are unlocked by the data but not yet stored in the cloud list. */
export function achievementsPendingUpload(
  evaluated: AchievementState[],
  cloudAchievements: CachedAchievement[],
): AchievementState[] {
  const cloudIds = new Set(cloudAchievements.map((a) => a.achievementId))
  return evaluated.filter((a) => a.unlocked && !cloudIds.has(a.id))
}

/** Merges cloud and locally computed achievements (cloud unlock times win). */
export function mergeAchievements(
  cloud: CachedAchievement[],
  evaluated: AchievementState[],
  nowIso: string,
): CachedAchievement[] {
  const byId = new Map(cloud.map((a) => [a.achievementId, a]))
  for (const a of evaluated) {
    if (!a.unlocked) continue
    if (!byId.has(a.id)) {
      byId.set(a.id, { achievementId: a.id, unlockedAt: nowIso, progress: {} })
    }
  }
  return [...byId.values()]
}

/** Evaluates achievements from records alone (used by the sync service). */
export function evaluateAchievementsFromRecords(
  baseline: GameBaselines,
  sessions: GameSession[],
  existing: CachedAchievement[] = [],
  now: Date = new Date(),
): AchievementState[] {
  const games = buildAccountGames(baseline, sessions, undefined, now)
  const stats = assemblePlatformStats(games, { now, rawCount: 0, dailyStatuses: [] })
  return evaluateAchievements(stats, sessions.length, existing)
}

// --- Scoped view assembly (guest vs. signed-in account) ----------------------

export interface AccountExtras {
  overall: AccountOverall
  activity: ActivitySummary
  perGame: PerGameStat[]
  achievements: AchievementState[]
  sessionCount: number
  baselineGames: number
  hasCloudCache: boolean
  importedBaseline: boolean
}

export interface ScopedStatsComputation {
  stats: PlatformStats
  mode: 'guest' | 'account'
  /** Present only for signed-in accounts. */
  account: AccountExtras | null
  /** Sessions recorded since the baseline snapshot (guest-owned only) — powers guest activity. */
  guestActivity: ActivitySummary | null
  guestSessionCount: number
}

function dedupeSessions(sessions: GameSession[]): GameSession[] {
  const seen = new Set<string>()
  const out: GameSession[] = []
  for (const s of sessions) {
    if (!isValidGameSession(s)) continue
    const key = s.clientId.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(s)
  }
  return out
}

/**
 * Builds the statistics shown for the current viewer from local storage:
 *  - guests see the frozen legacy baseline plus guest-owned recorded sessions;
 *  - accounts see their cached cloud copy (or the just-imported frozen baseline
 *    before the first sync) plus local sessions claimed by that account.
 * In-progress runs and today's daily states always come from device-local saves.
 */
export function computeScopedStats(
  userId: string | null,
  now: Date = new Date(),
): ScopedStatsComputation {
  const local = readPlatformStats(now)
  let frozen: FrozenBaseline | null = null
  try {
    frozen = ensureFrozenBaseline(now)
  } catch {
    frozen = readFrozenBaseline()
  }
  const localSessions = readLocalSessions()
  const guestSessions = dedupeSessions(localSessions.filter((s) => s.claimedBy === null))

  if (!userId || !isUuid(userId)) {
    const stats = frozen
      ? selectScopedStats({
          baseline: frozen.games,
          sessions: guestSessions,
          local,
          now,
          rawCount: local.rawCount,
        })
      : local
    return {
      stats,
      mode: 'guest',
      account: null,
      guestActivity: buildActivity(guestSessions, now),
      guestSessionCount: guestSessions.length,
    }
  }

  const cache = readAccountCache(userId)
  const importState = readImportState(userId)
  const importedBaseline = Boolean(
    frozen &&
      importState &&
      importState.status === 'complete' &&
      importState.baselineId === frozen.baselineId &&
      importState.deviceId === frozen.deviceId,
  )
  const baseline: GameBaselines = cache
    ? cache.baseline
    : importedBaseline && frozen
      ? frozen.games
      : {}
  const claimedLocal = localSessions.filter((s) => s.claimedBy === userId)
  const sessions = sortSessions(dedupeSessions([...(cache?.sessions ?? []), ...claimedLocal]))
  const stats = selectScopedStats({
    baseline,
    sessions,
    local,
    now,
    rawCount: local.rawCount,
  })
  const baselineGames = Object.values(baseline).filter(
    (b) => b && (Object.keys(b.max).length || Object.keys(b.min).length || Object.keys(b.sum).length),
  ).length

  return {
    stats,
    mode: 'account',
    guestActivity: null,
    guestSessionCount: 0,
    account: {
      overall: computeOverall(stats, sessions),
      activity: buildActivity(sessions, now),
      perGame: buildPerGameStats(baseline, sessions),
      achievements: evaluateAchievements(stats, sessions.length, cache?.achievements ?? []),
      sessionCount: sessions.length,
      baselineGames,
      hasCloudCache: Boolean(cache),
      importedBaseline,
    },
  }
}
