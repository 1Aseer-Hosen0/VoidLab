import type { PlatformStats } from '@/components/stats/stats-data'
import { emptyBaseline, type GameBaselines, type GameId, type StatBaseline } from './types'

/**
 * Converts legacy (pre-account) save aggregates into frozen, mergeable flat
 * metric maps. Keys are plain dotted paths understood by the account stats
 * selectors; see `selectors.ts` for the read side.
 *
 * Merge rules (mirrored in SQL `merge_stat_baselines`):
 *   max -> greatest value      (records, streaks, latest win day, flags)
 *   min -> least value         (reserved; currently no legacy metric needs it)
 *   sum -> additive value      (counts, totals, distributions)
 */

type LegacyGames = PlatformStats['games']

// Mirrors of the constants in components/stats/stats-data.ts (kept local so
// this module has no runtime dependency on UI code and is test-friendly).
const SUDOKU_LEVEL_KEYS = ['easy', 'medium', 'hard', 'expert', 'master', 'extreme'] as const
const BOARD_LEVEL_KEYS = ['easy', 'medium', 'hard'] as const
const DROPFOUR_OPPONENT_KEYS = ['rookie', 'warden', 'oracle'] as const
const ECHO_CAMPAIGN_LEVELS = 15

const MAX_BASELINE_VALUE = 1_000_000_000_000_000

function roundMetric(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0
  const clamped = Math.min(value, MAX_BASELINE_VALUE)
  return Math.round(clamped * 1_000_000) / 1_000_000
}

/**
 * Zero is never a meaningful maximum (missing keys read as zero), so zero
 * values are omitted. Day numbers are stored as `last_win = day + 1` so that
 * day 0 (the epoch day) is representable.
 */
function addMax(b: StatBaseline, key: string, value: number | null | undefined): void {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) return
  const v = roundMetric(value)
  if (v === 0) return
  const prev = b.max[key]
  b.max[key] = prev === undefined ? v : Math.max(prev, v)
}

function addMin(b: StatBaseline, key: string, value: number | null | undefined): void {
  if (value === null || value === undefined || !Number.isFinite(value) || value < 0) return
  const v = roundMetric(value)
  const prev = b.min[key]
  b.min[key] = prev === undefined ? v : Math.min(prev, v)
}

function addSum(b: StatBaseline, key: string, value: number | null | undefined): void {
  if (value === null || value === undefined || !Number.isFinite(value) || value === 0) return
  const v = roundMetric(Math.abs(value))
  if (v === 0) return
  b.sum[key] = roundMetric((b.sum[key] ?? 0) + v)
}

function hasAnyMetric(b: StatBaseline): boolean {
  return Object.keys(b.max).length > 0 || Object.keys(b.min).length > 0 || Object.keys(b.sum).length > 0
}

function mapModeCore(
  b: StatBaseline,
  prefix: string,
  mode: { played: number; won: number; streak: number; best: number; lastWin: number | null },
): void {
  addSum(b, `${prefix}.played`, mode.played)
  addSum(b, `${prefix}.won`, mode.won)
  addMax(b, `${prefix}.streak`, mode.streak)
  addMax(b, `${prefix}.best`, mode.best)
  if (mode.lastWin !== null) addMax(b, `${prefix}.last_win`, mode.lastWin + 1)
}

/** Pure conversion from the legacy `PlatformStats['games']` block to baselines. */
export function baselineFromLegacyGames(games: LegacyGames): GameBaselines {
  const out: GameBaselines = {}
  const put = (id: GameId, b: StatBaseline) => {
    if (hasAnyMetric(b)) out[id] = b
  }

  // --- Wordle ---
  {
    const b = emptyBaseline()
    if (games.wordle.hasData) addMax(b, 'has_data', 1)
    if (games.wordle.hard) addMax(b, 'hard', 1)
    for (const mode of ['daily', 'practice'] as const) {
      const m = games.wordle[mode]
      mapModeCore(b, mode, m)
      addSum(b, `${mode}.total`, m.total)
      m.dist.forEach((count, index) => addSum(b, `${mode}.dist.${index + 1}`, count))
    }
    put('wordle', b)
  }

  // --- Sudoku ---
  {
    const b = emptyBaseline()
    if (games.sudoku.hasData) addMax(b, 'has_data', 1)
    addSum(b, 'all_time_score', games.sudoku.allTimeScore)
    for (const mode of ['daily', 'practice'] as const) {
      const m = games.sudoku[mode]
      mapModeCore(b, mode, m)
      for (const level of SUDOKU_LEVEL_KEYS) {
        addMin(b, `${mode}.times.${level}`, m.times[level])
      }
    }
    put('sudoku', b)
  }

  // --- Minesweeper ---
  {
    const b = emptyBaseline()
    if (games.minesweeper.hasData) addMax(b, 'has_data', 1)
    for (const mode of ['daily', 'practice'] as const) {
      const m = games.minesweeper[mode]
      mapModeCore(b, mode, m)
      for (const level of BOARD_LEVEL_KEYS) {
        addMin(b, `${mode}.times.${level}`, m.times[level])
        addMax(b, `${mode}.rate.${level}`, m.rates[level])
      }
    }
    put('minesweeper', b)
  }

  // --- Signal ---
  {
    const b = emptyBaseline()
    if (games.signal.hasData) addMax(b, 'has_data', 1)
    for (const mode of ['daily', 'practice'] as const) {
      const m = games.signal[mode]
      addSum(b, `${mode}.solved`, m.solved)
      addSum(b, `${mode}.perfect`, m.perfect)
      addMax(b, `${mode}.streak`, m.streak)
      addMax(b, `${mode}.best`, m.best)
      if (m.lastWin !== null) addMax(b, `${mode}.last_win`, m.lastWin + 1)
      for (const level of BOARD_LEVEL_KEYS) {
        addMin(b, `${mode}.times.${level}`, m.times[level])
      }
    }
    put('signal', b)
  }

  // --- Drop Four ---
  {
    const b = emptyBaseline()
    if (games.dropfour.hasData) addMax(b, 'has_data', 1)
    addSum(b, 'daily.solved', games.dropfour.daily.solved)
    addSum(b, 'daily.first', games.dropfour.daily.first)
    addMax(b, 'daily.streak', games.dropfour.daily.streak)
    addMax(b, 'daily.best', games.dropfour.daily.best)
    if (games.dropfour.daily.lastWin !== null) addMax(b, 'daily.last_win', games.dropfour.daily.lastWin + 1)
    addMax(b, 'practice.streak', games.dropfour.practice.streak)
    addMax(b, 'practice.best', games.dropfour.practice.best)
    for (const opp of DROPFOUR_OPPONENT_KEYS) {
      const t = games.dropfour.practice.opponents[opp]
      addSum(b, `practice.${opp}.won`, t.won)
      addSum(b, `practice.${opp}.lost`, t.lost)
      addSum(b, `practice.${opp}.draw`, t.draw)
    }
    put('dropfour', b)
  }

  // --- Echo ---
  {
    const b = emptyBaseline()
    const s = games.echo
    if (s.hasData) addMax(b, 'has_data', 1)
    addSum(b, 'daily.solved', s.daily.solved)
    addMax(b, 'daily.streak', s.daily.streak)
    addMax(b, 'daily.best', s.daily.best)
    if (s.daily.lastWin !== null) addMax(b, 'daily.last_win', s.daily.lastWin + 1)
    addMax(b, 'current_level', s.currentLevel)
    addSum(b, 'cleared', s.cleared)
    addSum(b, 'total_stars', s.totalStars)
    addSum(b, 'perfect', s.perfect)
    addSum(b, 'endless_cleared', s.endlessCleared)
    s.starDist.forEach((count, index) => addSum(b, `star_dist.${index + 1}`, count))
    addMax(b, 'campaign_cleared', s.campaignCleared)
    for (let i = 0; i < ECHO_CAMPAIGN_LEVELS; i += 1) {
      const stars = s.campaignStars[i] ?? 0
      if (stars > 0) addMax(b, `campaign.${i + 1}`, stars)
    }
    put('echo', b)
  }

  // --- 2048 (Merge) ---
  {
    const b = emptyBaseline()
    if (games.merge.hasData) addMax(b, 'has_data', 1)
    addMax(b, 'best', games.merge.best)
    addSum(b, 'hist_len', games.merge.histLen)
    put('2048', b)
  }

  // --- Blackjack ---
  {
    const b = emptyBaseline()
    if (games.blackjack.hasData) {
      addMax(b, 'has_data', 1)
      addMax(b, 'bank', games.blackjack.bank)
      addMax(b, 'peak', games.blackjack.peak)
      addMax(b, 'last_bet', games.blackjack.lastBet)
    }
    put('blackjack', b)
  }

  // --- Memory games ---
  {
    for (const [id, stats] of [
      ['verbal-memory', games.verbal],
      ['number-memory', games.number],
      ['visual-memory', games.visual],
    ] as const) {
      const b = emptyBaseline()
      if (stats.hasData) addMax(b, 'has_data', 1)
      addMax(b, 'best', stats.best)
      put(id, b)
    }
  }

  return out
}

/** JS mirror of the SQL merge rules. Inputs are never mutated. */
export function mergeBaselines(a: StatBaseline | undefined, b: StatBaseline | undefined): StatBaseline {
  const out = emptyBaseline()
  for (const op of ['max', 'min', 'sum'] as const) {
    const left = a?.[op] ?? {}
    const right = b?.[op] ?? {}
    const keys = new Set([...Object.keys(left), ...Object.keys(right)])
    for (const key of keys) {
      const l = left[key]
      const r = right[key]
      let value: number
      if (op === 'max') value = l === undefined ? (r as number) : r === undefined ? l : Math.max(l, r)
      else if (op === 'min') value = l === undefined ? (r as number) : r === undefined ? l : Math.min(l, r)
      else value = (l ?? 0) + (r ?? 0)
      out[op][key] = roundMetric(value)
    }
  }
  return out
}

export function mergeGameBaselines(a: GameBaselines | undefined, b: GameBaselines | undefined): GameBaselines {
  const out: GameBaselines = {}
  const ids = new Set<GameId>([
    ...(Object.keys(a ?? {}) as GameId[]),
    ...(Object.keys(b ?? {}) as GameId[]),
  ])
  for (const id of ids) {
    const merged = mergeBaselines(a?.[id], b?.[id])
    if (hasAnyMetric(merged)) out[id] = merged
  }
  return out
}

export function isBaselineEmpty(baseline: StatBaseline | undefined | null): boolean {
  if (!baseline) return true
  return !hasAnyMetric(baseline)
}

export function countBaselineGames(games: GameBaselines): number {
  return Object.values(games).filter((b) => !isBaselineEmpty(b)).length
}

/** Checks that `merged` has absorbed every metric from `incoming` (verification). */
export function baselineCovers(merged: StatBaseline | undefined | null, incoming: StatBaseline): boolean {
  if (!merged) return false
  const eps = 1e-6
  for (const [key, value] of Object.entries(incoming.max)) {
    if ((merged.max[key] ?? -Infinity) + eps < value) return false
  }
  for (const [key, value] of Object.entries(incoming.min)) {
    if ((merged.min[key] ?? Infinity) - eps > value) return false
  }
  for (const [key, value] of Object.entries(incoming.sum)) {
    if ((merged.sum[key] ?? 0) + eps < value) return false
  }
  return true
}
