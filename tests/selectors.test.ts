import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  STORAGE_KEYS,
  dayNumber,
  exportStatsJson,
  fmtDurationMs,
} from '@/components/stats/stats-data'
import {
  ACHIEVEMENT_DEFS,
  achievementsPendingUpload,
  buildAccountGames,
  buildActivity,
  buildPerGameStats,
  computeOverall,
  computeScopedStats,
  evaluateAchievements,
  evaluateAchievementsFromRecords,
  localDateKey,
  mergeAchievements,
} from '@/lib/stats/selectors'
import { setActiveUserId } from '@/lib/stats/service'
import {
  STATS_KEYS,
  emptyCache,
  readFrozenBaseline,
  readLocalSessions,
  writeAccountCache,
  writeFrozenBaseline,
  writeImportState,
  type CachedAchievement,
} from '@/lib/stats/store'
import { GAME_IDS, type GameBaselines, type GameSession, type LocalGameSession } from '@/lib/stats/types'
import {
  USER_A,
  USER_B,
  installBrowserHelper,
  localIso,
  makeFrozenBaseline,
  makeLocalSession,
  makeSession,
  uuid,
  type BrowserHandle,
} from './helpers/harness'

const NOW = new Date(2026, 4, 20, 12, 0, 0) // Wed May 20 2026, local time
const DAY = dayNumber(NOW)

let browser: BrowserHandle

beforeEach(() => {
  browser = installBrowserHelper()
  setActiveUserId(null)
})

afterEach(() => {
  setActiveUserId(null)
  browser.restore()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function baseWordle() {
  return {
    max: {
      has_data: 1,
      hard: 1,
      'daily.streak': 2,
      'daily.best': 4,
      'daily.last_win': DAY, // baseLastWin stores day + 1 => last win was yesterday
      'practice.streak': 1,
      'practice.best': 1,
    },
    min: {},
    sum: {
      'daily.played': 7,
      'daily.won': 5,
      'daily.total': 22,
      'daily.dist.1': 1,
      'daily.dist.2': 2,
      'daily.dist.3': 2,
      'practice.played': 3,
      'practice.won': 2,
      'practice.total': 9,
    },
  }
}

function seedFrozen(games: GameBaselines) {
  const baseline = makeFrozenBaseline({ games })
  writeFrozenBaseline(baseline)
  return baseline
}

function seedSessions(sessions: LocalGameSession[]): void {
  browser.storage.setItem(STATS_KEYS.sessions, JSON.stringify(sessions))
}

describe('per-game builders (buildAccountGames)', () => {
  it('reconstructs Wordle stats from a baseline plus sessions and updates live streaks', () => {
    const sessions: GameSession[] = [
      makeSession({
        clientId: uuid(1),
        gameId: 'wordle',
        mode: 'practice',
        outcome: 'win',
        endedAt: localIso(2026, 5, 18, 9),
        durationMs: 60_000,
        details: { tries: 4 },
      }),
      makeSession({
        clientId: uuid(2),
        gameId: 'wordle',
        mode: 'practice',
        outcome: 'loss',
        endedAt: localIso(2026, 5, 19, 9),
        durationMs: 60_000,
        details: { tries: 6 },
      }),
      makeSession({
        clientId: uuid(3),
        gameId: 'wordle',
        mode: 'daily',
        outcome: 'win',
        endedAt: localIso(2026, 5, 20, 9),
        durationMs: 45_000,
        details: { tries: 3 },
      }),
    ]

    const games = buildAccountGames({ wordle: baseWordle() }, sessions, undefined, NOW)
    const wordle = games.wordle

    expect(wordle.hasData).toBe(true)
    expect(wordle.hard).toBe(true)
    expect(wordle.daily).toEqual({
      played: 8,
      won: 6,
      streak: 3,
      liveStreak: 3,
      best: 4,
      total: 25,
      avgGuesses: 25 / 6,
      lastWin: DAY,
      dist: [1, 2, 3, 0, 0, 0],
    })
    expect(wordle.practice).toEqual({
      played: 5,
      won: 3,
      streak: 0,
      liveStreak: 0,
      best: 2,
      total: 13,
      avgGuesses: 13 / 3,
      lastWin: null,
      dist: [0, 0, 0, 1, 0, 0],
    })
    // Most recent session was today's daily win.
    expect(wordle.last).toEqual({ mode: 'daily', tries: 3 })

    // A stale daily streak is not shown as live, but best is preserved.
    const staleBaseline = {
      ...baseWordle(),
      max: { ...baseWordle().max, 'daily.last_win': DAY - 10 },
    }
    const stale = buildAccountGames({ wordle: staleBaseline }, [], undefined, NOW).wordle
    expect(stale.daily.streak).toBe(2)
    expect(stale.daily.liveStreak).toBe(0)
    expect(stale.daily.best).toBe(4)
    expect(stale.last).toBeNull()
  })

  it('reconstructs Sudoku stats, best times, all-time score, and streaks', () => {
    const baseline: GameBaselines = {
      sudoku: {
        max: { has_data: 1, 'daily.streak': 1, 'daily.best': 1, 'daily.last_win': DAY - 1 },
        min: { 'daily.times.easy': 80 },
        sum: { 'daily.played': 1, 'daily.won': 1, all_time_score: 30 },
      },
    }
    const sessions: GameSession[] = [
      makeSession({
        clientId: uuid(11),
        gameId: 'sudoku',
        mode: 'daily',
        outcome: 'win',
        score: 100,
        endedAt: localIso(2026, 5, 18, 9),
        details: { level: 'easy', secs: 100 },
      }),
      makeSession({
        clientId: uuid(12),
        gameId: 'sudoku',
        mode: 'daily',
        outcome: 'win',
        score: 50,
        endedAt: localIso(2026, 5, 19, 9),
        details: { level: 'medium', secs: 200 },
      }),
      makeSession({
        clientId: uuid(13),
        gameId: 'sudoku',
        mode: 'daily',
        outcome: 'loss',
        score: null,
        endedAt: localIso(2026, 5, 20, 9),
        durationMs: 30_000,
        details: { level: 'hard' },
      }),
      makeSession({
        clientId: uuid(14),
        gameId: 'sudoku',
        mode: 'practice',
        outcome: 'win',
        score: 120,
        endedAt: localIso(2026, 5, 20, 10),
        durationMs: 90_000,
        details: { level: 'extreme', secs: 45.5 },
      }),
      makeSession({
        clientId: uuid(15),
        gameId: 'sudoku',
        mode: 'practice',
        outcome: 'win',
        score: null,
        endedAt: localIso(2026, 5, 20, 11),
        durationMs: 30_000,
        details: { level: 'extreme' },
      }),
    ]

    const sudoku = buildAccountGames(baseline, sessions, undefined, NOW).sudoku
    expect(sudoku.hasData).toBe(true)
    expect(sudoku.allTimeScore).toBe(30 + 100 + 50 + 120)
    expect(sudoku.daily).toEqual({
      played: 4,
      won: 3,
      streak: 0,
      liveStreak: 0,
      best: 2,
      lastWin: DAY - 1,
      times: { easy: 80, medium: 200 },
    })
    // Baseline 80s is kept; the two extreme wins take the faster 30s.
    expect(sudoku.practice).toEqual({
      played: 2,
      won: 2,
      streak: 2,
      liveStreak: 2,
      best: 2,
      lastWin: null,
      times: { extreme: 30 },
    })
  })

  it('reconstructs Minesweeper stats with rates derived from bv/secs', () => {
    const baseline: GameBaselines = {
      minesweeper: {
        max: { 'practice.streak': 1, 'practice.best': 1, 'practice.rate.easy': 1.5 },
        min: { 'practice.times.easy': 50 },
        sum: { 'practice.played': 2, 'practice.won': 1 },
      },
    }
    const sessions: GameSession[] = [
      makeSession({
        clientId: uuid(21),
        gameId: 'minesweeper',
        mode: 'practice',
        outcome: 'win',
        endedAt: localIso(2026, 5, 18, 10),
        details: { level: 'easy', secs: 40, rate: 2.5 },
      }),
      makeSession({
        clientId: uuid(22),
        gameId: 'minesweeper',
        mode: 'practice',
        outcome: 'win',
        endedAt: localIso(2026, 5, 19, 10),
        details: { level: 'easy', secs: 55, bv: 330 },
      }),
      makeSession({
        clientId: uuid(23),
        gameId: 'minesweeper',
        mode: 'practice',
        outcome: 'loss',
        endedAt: localIso(2026, 5, 20, 10),
      }),
      makeSession({
        clientId: uuid(24),
        gameId: 'minesweeper',
        mode: 'daily',
        outcome: 'win',
        endedAt: localIso(2026, 5, 19, 9),
        details: { level: 'medium', secs: 70 },
      }),
      makeSession({
        clientId: uuid(25),
        gameId: 'minesweeper',
        mode: 'daily',
        outcome: 'win',
        endedAt: localIso(2026, 5, 20, 9),
        details: { level: 'medium', secs: 90, bv: 180 },
      }),
    ]

    const ms = buildAccountGames(baseline, sessions, undefined, NOW).minesweeper
    expect(ms.hasData).toBe(true)
    expect(ms.practice).toEqual({
      played: 5,
      won: 3,
      streak: 0,
      liveStreak: 0,
      best: 3,
      lastWin: null,
      times: { easy: 40 },
      rates: { easy: 6 },
    })
    expect(ms.daily).toEqual({
      played: 2,
      won: 2,
      streak: 2,
      liveStreak: 2,
      best: 2,
      lastWin: DAY,
      times: { medium: 70 },
      rates: { medium: 2 },
    })
  })

  it('reconstructs Signal stats, treating 3-star practice solves as streak keepers', () => {
    const sessions: GameSession[] = [
      makeSession({
        clientId: uuid(31),
        gameId: 'signal',
        mode: 'daily',
        outcome: 'win',
        endedAt: localIso(2026, 5, 19, 9),
        details: { rating: 2, level: 'medium', secs: 40 },
      }),
      makeSession({
        clientId: uuid(32),
        gameId: 'signal',
        mode: 'daily',
        outcome: 'win',
        endedAt: localIso(2026, 5, 20, 9),
        durationMs: 20_000,
        details: { perfect: true, level: 'medium' },
      }),
      makeSession({
        clientId: uuid(33),
        gameId: 'signal',
        mode: 'practice',
        outcome: 'win',
        endedAt: localIso(2026, 5, 20, 10),
        details: { rating: 3, level: 'easy', secs: 30 },
      }),
      makeSession({
        clientId: uuid(34),
        gameId: 'signal',
        mode: 'practice',
        outcome: 'win',
        endedAt: localIso(2026, 5, 20, 11),
        details: { rating: 2, level: 'easy', secs: 10 },
      }),
      makeSession({
        clientId: uuid(35),
        gameId: 'signal',
        mode: 'practice',
        outcome: 'loss',
        endedAt: localIso(2026, 5, 20, 12),
      }),
    ]

    const signal = buildAccountGames({}, sessions, undefined, NOW).signal
    expect(signal.hasData).toBe(true)
    expect(signal.daily).toEqual({
      solved: 2,
      perfect: 1,
      streak: 2,
      liveStreak: 2,
      best: 2,
      lastWin: DAY,
      times: { medium: 20 },
    })
    expect(signal.practice).toEqual({
      solved: 2,
      perfect: 1,
      streak: 0,
      liveStreak: 0,
      best: 1,
      lastWin: null,
      times: { easy: 10 },
    })
  })

  it('reconstructs Drop Four daily streaks and practice tallies per opponent', () => {
    const baseline: GameBaselines = {
      dropfour: {
        max: {
          has_data: 1,
          'daily.streak': 1,
          'daily.best': 1,
          'daily.last_win': DAY - 1,
          'practice.streak': 1,
          'practice.best': 1,
        },
        min: {},
        sum: {
          'daily.solved': 1,
          'daily.first': 1,
          'practice.rookie.won': 1,
          'practice.rookie.lost': 0,
          'practice.rookie.draw': 0,
        },
      },
    }
    const sessions: GameSession[] = [
      makeSession({
        clientId: uuid(41),
        gameId: 'dropfour',
        mode: 'daily',
        outcome: 'win',
        endedAt: localIso(2026, 5, 18, 9),
        details: { attempts: 1 },
      }),
      makeSession({
        clientId: uuid(42),
        gameId: 'dropfour',
        mode: 'daily',
        outcome: 'win',
        endedAt: localIso(2026, 5, 19, 9),
        details: { attempts: 2 },
      }),
      makeSession({
        clientId: uuid(43),
        gameId: 'dropfour',
        mode: 'daily',
        outcome: 'win',
        endedAt: localIso(2026, 5, 20, 9),
        details: { first: true, attempts: 5 },
      }),
      makeSession({
        clientId: uuid(44),
        gameId: 'dropfour',
        mode: 'practice',
        outcome: 'win',
        endedAt: localIso(2026, 5, 18, 10),
        details: { opponent: 'rookie' },
      }),
      makeSession({
        clientId: uuid(45),
        gameId: 'dropfour',
        mode: 'practice',
        outcome: 'loss',
        endedAt: localIso(2026, 5, 18, 11),
        details: { opponent: 'warden' },
      }),
      makeSession({
        clientId: uuid(46),
        gameId: 'dropfour',
        mode: 'practice',
        outcome: 'draw',
        endedAt: localIso(2026, 5, 18, 12),
        details: { opponent: 'oracle' },
      }),
      makeSession({
        clientId: uuid(47),
        gameId: 'dropfour',
        mode: 'practice',
        outcome: 'win',
        endedAt: localIso(2026, 5, 19, 10),
        details: { opponent: 'oracle', assisted: true },
      }),
      makeSession({
        clientId: uuid(48),
        gameId: 'dropfour',
        mode: 'practice',
        outcome: 'win',
        endedAt: localIso(2026, 5, 20, 10),
        details: { opponent: 'oracle' },
      }),
      // No opponent recorded: counts toward streak when unaided, not toward tallies.
      makeSession({
        clientId: uuid(49),
        gameId: 'dropfour',
        mode: 'practice',
        outcome: 'win',
        endedAt: localIso(2026, 5, 20, 11),
        details: {},
      }),
    ]

    const df = buildAccountGames(baseline, sessions, undefined, NOW).dropfour
    expect(df.hasData).toBe(true)
    expect(df.daily).toEqual({
      solved: 4,
      first: 3,
      streak: 3,
      liveStreak: 3,
      best: 3,
      lastWin: DAY,
    })
    expect(df.practice).toEqual({
      opponents: {
        rookie: { won: 2, lost: 0, draw: 0, played: 2 },
        warden: { won: 0, lost: 1, draw: 0, played: 1 },
        oracle: { won: 2, lost: 0, draw: 1, played: 3 },
      },
      won: 4,
      lost: 1,
      draw: 1,
      played: 6,
      streak: 2,
      best: 2,
    })
  })

  it('reconstructs Echo campaign, star distribution, endless clears, and daily streaks', () => {
    const baseline: GameBaselines = {
      echo: {
        max: {
          has_data: 1,
          current_level: 3,
          'campaign.2': 2,
          'campaign.3': 3,
          'daily.streak': 1,
          'daily.best': 2,
          'daily.last_win': DAY - 1,
        },
        min: {},
        sum: {
          'daily.solved': 2,
          cleared: 2,
          total_stars: 5,
          'star_dist.1': 1,
          'star_dist.3': 1,
          endless_cleared: 1,
        },
      },
    }
    const sessions: GameSession[] = [
      makeSession({
        clientId: uuid(51),
        gameId: 'echo',
        mode: 'daily',
        outcome: 'win',
        endedAt: localIso(2026, 5, 19, 9),
      }),
      makeSession({
        clientId: uuid(52),
        gameId: 'echo',
        mode: 'daily',
        outcome: 'win',
        endedAt: localIso(2026, 5, 20, 9),
      }),
      makeSession({
        clientId: uuid(53),
        gameId: 'echo',
        mode: 'daily',
        outcome: 'loss',
        endedAt: localIso(2026, 5, 20, 9, 30),
      }),
      makeSession({
        clientId: uuid(54),
        gameId: 'echo',
        mode: 'practice',
        outcome: 'win',
        endedAt: localIso(2026, 5, 19, 10),
        details: { stars: 2, level: 2 },
      }),
      makeSession({
        clientId: uuid(55),
        gameId: 'echo',
        mode: 'practice',
        outcome: 'win',
        endedAt: localIso(2026, 5, 20, 10),
        details: { stars: 3, level: 2 },
      }),
      makeSession({
        clientId: uuid(56),
        gameId: 'echo',
        mode: 'practice',
        outcome: 'win',
        endedAt: localIso(2026, 5, 20, 11),
        details: { stars: 1, level: 16 },
      }),
      makeSession({
        clientId: uuid(57),
        gameId: 'echo',
        mode: 'practice',
        outcome: 'win',
        endedAt: localIso(2026, 5, 20, 12),
        details: { stars: 2, level: 4 },
      }),
      makeSession({
        clientId: uuid(58),
        gameId: 'echo',
        mode: 'practice',
        outcome: 'loss',
        endedAt: localIso(2026, 5, 20, 13),
        details: { stars: 3, level: 5 },
      }),
    ]

    const echo = buildAccountGames(baseline, sessions, undefined, NOW).echo
    expect(echo.hasData).toBe(true)
    expect(echo.daily).toEqual({
      solved: 4,
      streak: 3,
      liveStreak: 3,
      best: 3,
      lastWin: DAY,
    })
    expect(echo.currentLevel).toBe(16)
    expect(echo.cleared).toBe(6)
    expect(echo.totalStars).toBe(13)
    expect(echo.perfect).toBe(2)
    expect(echo.starDist).toEqual([2, 2, 2])
    expect(echo.campaignStars).toHaveLength(15)
    expect(echo.campaignStars[0]).toBe(0)
    expect(echo.campaignStars[1]).toBe(3)
    expect(echo.campaignStars[2]).toBe(3)
    expect(echo.campaignStars[3]).toBe(2)
    expect(echo.campaignStars[4]).toBe(0)
    expect(echo.campaignCleared).toBe(3)
    expect(echo.endlessCleared).toBe(2)
  })

  it('reconstructs 2048, Blackjack, and best-score memory games (with and without legacy data)', () => {
    const sessions: GameSession[] = [
      makeSession({
        clientId: uuid(61),
        gameId: '2048',
        outcome: 'score',
        mode: 'endless',
        score: 2048,
        endedAt: localIso(2026, 5, 19, 9),
      }),
      makeSession({
        clientId: uuid(62),
        gameId: '2048',
        outcome: 'score',
        mode: 'endless',
        score: 512,
        endedAt: localIso(2026, 5, 20, 9),
      }),
      makeSession({
        clientId: uuid(63),
        gameId: 'blackjack',
        outcome: 'win',
        mode: 'endless',
        endedAt: localIso(2026, 5, 19, 10),
        details: { net: 200, bet: 50 },
      }),
      makeSession({
        clientId: uuid(64),
        gameId: 'blackjack',
        outcome: 'loss',
        mode: 'endless',
        endedAt: localIso(2026, 5, 20, 10),
        details: { net: -100 },
      }),
      makeSession({
        clientId: uuid(65),
        gameId: 'verbal-memory',
        outcome: 'complete',
        mode: 'endless',
        score: 15,
        endedAt: localIso(2026, 5, 19, 11),
      }),
      makeSession({
        clientId: uuid(66),
        gameId: 'verbal-memory',
        outcome: 'complete',
        mode: 'endless',
        score: 8,
        endedAt: localIso(2026, 5, 20, 11),
      }),
      makeSession({
        clientId: uuid(67),
        gameId: 'verbal-memory',
        outcome: 'complete',
        mode: 'endless',
        score: null,
        endedAt: localIso(2026, 5, 20, 11, 30),
      }),
      makeSession({
        clientId: uuid(68),
        gameId: 'number-memory',
        outcome: 'complete',
        mode: 'endless',
        score: 9,
        endedAt: localIso(2026, 5, 20, 12),
      }),
    ]

    const legacy: GameBaselines = {
      '2048': { max: { has_data: 1, best: 1024 }, min: {}, sum: { hist_len: 10 } },
      blackjack: {
        max: { has_data: 1, bank: 1500, peak: 1800, last_bet: 25 },
        min: {},
        sum: {},
      },
      'verbal-memory': { max: { has_data: 1, best: 12 }, min: {}, sum: {} },
    }

    const games = buildAccountGames(legacy, sessions, undefined, NOW)
    expect(games.merge).toMatchObject({
      hasData: true,
      best: 2048,
      histLen: 10,
      activeScore: 0,
      maxTile: 0,
      wonActive: false,
    })
    expect(games.blackjack).toEqual({ hasData: true, bank: 1600, peak: 1800, lastBet: 50, net: 600 })
    expect(games.verbal).toEqual({ hasData: true, best: 15 })
    expect(games.number).toEqual({ hasData: true, best: 9 })
    expect(games.visual).toEqual({ hasData: false, best: 0 })

    // No legacy data: Blackjack starts from the standard $1,000 bank and builds its own history.
    const fresh = buildAccountGames({}, sessions, undefined, NOW)
    expect(fresh.merge).toMatchObject({ hasData: true, best: 2048, histLen: 0 })
    expect(fresh.blackjack).toEqual({ hasData: true, bank: 1100, peak: 1200, lastBet: 50, net: 100 })

    // Empty account: nothing is fabricated.
    const empty = buildAccountGames({}, [], undefined, NOW)
    expect(empty.merge).toMatchObject({ hasData: false, best: 0, activeRuns: [] })
    expect(empty.blackjack).toEqual({ hasData: false, bank: 1000, peak: 0, lastBet: 0, net: 0 })
    expect(empty.verbal).toEqual({ hasData: false, best: 0 })
    expect(empty.wordle.hasData).toBe(false)
    expect(empty.sudoku.hasData).toBe(false)
  })
})

describe('overall stats, activity, and per-game summaries', () => {
  it('computeOverall summarises games, rounds, durations, active days, and streaks', () => {
    seedFrozen({})
    const sessions = [
      makeLocalSession(
        makeSession({
          clientId: uuid(101),
          gameId: 'sudoku',
          mode: 'practice',
          outcome: 'loss',
          durationMs: null,
          endedAt: localIso(2026, 5, 18, 8),
        }),
        null,
      ),
      makeLocalSession(
        makeSession({
          clientId: uuid(102),
          gameId: 'wordle',
          mode: 'daily',
          outcome: 'win',
          durationMs: 60_000,
          endedAt: localIso(2026, 5, 18, 9),
          details: { tries: 3 },
        }),
        null,
      ),
      makeLocalSession(
        makeSession({
          clientId: uuid(103),
          gameId: 'wordle',
          mode: 'daily',
          outcome: 'win',
          durationMs: 120_000,
          endedAt: localIso(2026, 5, 19, 9),
          details: { tries: 4 },
        }),
        null,
      ),
      makeLocalSession(
        makeSession({
          clientId: uuid(104),
          gameId: 'wordle',
          mode: 'daily',
          outcome: 'win',
          durationMs: 90_000,
          endedAt: localIso(2026, 5, 20, 10),
          details: { tries: 2 },
        }),
        null,
      ),
    ] satisfies LocalGameSession[]
    seedSessions(sessions)

    const scoped = computeScopedStats(null, NOW)
    expect(scoped.mode).toBe('guest')
    expect(scoped.account).toBeNull()
    expect(scoped.guestSessionCount).toBe(4)

    const stats = scoped.stats
    expect(stats.activeGames).toBe(2)
    expect(stats.totalGames).toBe(11)
    expect(stats.totalTrackedRounds).toBe(4)
    expect(stats.totalTrackedWins).toBe(3)
    expect(stats.winLossPlayed).toBe(4)
    expect(stats.winLossWon).toBe(3)
    expect(stats.winLossRate).toBe(75)
    expect(stats.topLiveDailyStreak).toEqual({ streak: 3, names: ['Wordle'] })
    expect(stats.topBestDailyStreak).toEqual({ streak: 3, names: ['Wordle'] })

    const rawSessions = sessions.map(({ recordedAt: _r, claimedBy: _c, ...s }) => s)
    const overall = computeOverall(stats, rawSessions)
    expect(overall).toEqual({
      activeGames: 2,
      totalGames: 11,
      totalRounds: 4,
      totalWinsOrSolves: 3,
      winRate: 75,
      sessionsLogged: 4,
      timedSessions: 3,
      totalDurationMs: 270_000,
      avgDurationMs: 90_000,
      activeDays: 3,
      firstSessionAt: sessions[0]!.endedAt,
      lastSessionAt: sessions[3]!.endedAt,
      topLiveDailyStreak: { streak: 3, names: ['Wordle'] },
      topBestDailyStreak: { streak: 3, names: ['Wordle'] },
    })

    // No sessions: summary is empty, never fabricated.
    const emptyOverall = computeOverall(
      {
        ...stats,
        activeGames: 0,
        totalTrackedRounds: 0,
        totalTrackedWins: 0,
        winLossRate: null,
        topLiveDailyStreak: { streak: 0, names: [] },
        topBestDailyStreak: { streak: 0, names: [] },
      },
      [],
    )
    expect(emptyOverall).toMatchObject({
      activeGames: 0,
      sessionsLogged: 0,
      timedSessions: 0,
      totalDurationMs: 0,
      avgDurationMs: null,
      activeDays: 0,
      firstSessionAt: null,
      lastSessionAt: null,
    })
  })

  it('buildActivity buckets daily, weekly, and monthly counts in local time', () => {
    const mk = (id: number, year: number, month: number, day: number) =>
      makeSession({ clientId: uuid(id), endedAt: localIso(year, month, day, 9) })
    const sessions = [
      mk(201, 2026, 5, 20),
      mk(202, 2026, 5, 20),
      mk(203, 2026, 5, 19),
      mk(204, 2026, 5, 18),
      mk(205, 2026, 5, 10), // Sunday in the week starting May 4
      mk(206, 2026, 2, 10),
      mk(207, 2025, 12, 20),
      mk(208, 2025, 11, 20), // outside every window
    ]

    const activity = buildActivity(sessions, NOW)
    expect(activity.daily).toHaveLength(14)
    expect(activity.daily[0]!.key).toBe('2026-05-07')
    expect(activity.daily[13]!.key).toBe('2026-05-20')
    const dailyCount = (key: string) => activity.daily.find((d) => d.key === key)?.count
    expect(dailyCount('2026-05-20')).toBe(2)
    expect(dailyCount('2026-05-19')).toBe(1)
    expect(dailyCount('2026-05-18')).toBe(1)
    expect(dailyCount('2026-05-10')).toBe(1)
    expect(dailyCount('2026-05-09')).toBe(0)
    expect(activity.daily.reduce((sum, d) => sum + d.count, 0)).toBe(5)
    expect(activity.daily.every((d) => d.label.length > 0)).toBe(true)

    expect(activity.weekly).toHaveLength(8)
    expect(activity.weekly[7]).toMatchObject({ key: '2026-05-18', count: 4 })
    expect(activity.weekly[6]).toMatchObject({ key: '2026-05-11', count: 0 })
    expect(activity.weekly[5]).toMatchObject({ key: '2026-05-04', count: 1 })
    expect(activity.weekly.reduce((sum, w) => sum + w.count, 0)).toBe(5)

    expect(activity.monthly.map((m) => m.key)).toEqual([
      '2025-12',
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
      '2026-05',
    ])
    expect(activity.monthly.map((m) => m.count)).toEqual([1, 0, 1, 0, 0, 5])
    expect(activity.monthly.reduce((sum, m) => sum + m.count, 0)).toBe(7)

    expect(activity.activeDayStreak).toBe(3)
    expect(activity.busiestDay).toMatchObject({ key: '2026-05-20', count: 2 })

    // A custom window length is respected.
    const week = buildActivity(sessions, NOW, 7)
    expect(week.daily).toHaveLength(7)
    expect(week.daily[0]!.key).toBe('2026-05-14')
    expect(week.daily[6]!.count).toBe(2)

    // If today has no activity yet, the streak counts back from yesterday.
    const yesterdayStreak = buildActivity(
      [mk(211, 2026, 5, 19), mk(212, 2026, 5, 18), mk(213, 2026, 5, 16)],
      NOW,
    )
    expect(yesterdayStreak.activeDayStreak).toBe(2)

    const empty = buildActivity([], NOW)
    expect(empty.activeDayStreak).toBe(0)
    expect(empty.busiestDay).toBeNull()
    expect(empty.daily.every((d) => d.count === 0)).toBe(true)
  })

  it('buildPerGameStats reports per-game volume, timings, scores, outcomes, and legacy flags', () => {
    const baseline: GameBaselines = {
      '2048': { max: { has_data: 1, best: 100 }, min: {}, sum: { hist_len: 2 } },
      blackjack: { max: { has_data: 1, bank: 1000 }, min: {}, sum: {} },
      wordle: { max: { has_data: 1 }, min: {}, sum: { 'daily.played': 1 } },
    }
    const sessions: GameSession[] = [
      makeSession({
        clientId: uuid(401),
        gameId: '2048',
        outcome: 'score',
        mode: 'endless',
        score: 100,
        durationMs: 30_000,
        endedAt: localIso(2026, 5, 19, 9),
      }),
      makeSession({
        clientId: uuid(402),
        gameId: '2048',
        outcome: 'score',
        mode: 'endless',
        score: 300,
        durationMs: null,
        endedAt: localIso(2026, 5, 20, 9),
      }),
      makeSession({
        clientId: uuid(403),
        gameId: 'blackjack',
        outcome: 'win',
        mode: 'endless',
        durationMs: 10_000,
        endedAt: localIso(2026, 5, 18, 9),
      }),
      makeSession({
        clientId: uuid(404),
        gameId: 'blackjack',
        outcome: 'loss',
        mode: 'endless',
        durationMs: null,
        endedAt: localIso(2026, 5, 19, 10),
      }),
      makeSession({
        clientId: uuid(405),
        gameId: 'blackjack',
        outcome: 'draw',
        mode: 'endless',
        durationMs: null,
        endedAt: localIso(2026, 5, 20, 10),
      }),
      makeSession({
        clientId: uuid(406),
        gameId: 'verbal-memory',
        outcome: 'complete',
        mode: 'endless',
        score: 12,
        durationMs: null,
        endedAt: localIso(2026, 5, 20, 11),
      }),
    ]

    const perGame = buildPerGameStats(baseline, sessions)
    expect(perGame.map((g) => g.gameId)).toEqual([...GAME_IDS])
    expect(perGame).toHaveLength(11)
    for (const entry of perGame) {
      expect(entry.slug).toBe(entry.gameId)
      expect(entry.name.length).toBeGreaterThan(0)
    }

    const merge = perGame.find((g) => g.gameId === '2048')!
    expect(merge).toMatchObject({
      sessions: 2,
      firstAt: localIso(2026, 5, 19, 9),
      lastAt: localIso(2026, 5, 20, 9),
      timedSessions: 1,
      totalDurationMs: 30_000,
      avgDurationMs: 30_000,
      scoredSessions: 2,
      avgScore: 200,
      bestScore: 300,
      winRate: null,
      hasLegacy: true,
    })
    expect(merge.outcomes).toEqual({ win: 0, loss: 0, draw: 0, complete: 0, score: 2 })

    const blackjack = perGame.find((g) => g.gameId === 'blackjack')!
    expect(blackjack).toMatchObject({
      sessions: 3,
      timedSessions: 1,
      totalDurationMs: 10_000,
      scoredSessions: 0,
      avgScore: null,
      bestScore: null,
      winRate: 0.5,
      hasLegacy: true,
    })
    expect(blackjack.outcomes).toEqual({ win: 1, loss: 1, draw: 1, complete: 0, score: 0 })

    const verbal = perGame.find((g) => g.gameId === 'verbal-memory')!
    expect(verbal).toMatchObject({
      sessions: 1,
      winRate: null,
      hasLegacy: false,
      bestScore: 12,
      avgScore: 12,
    })

    const wordle = perGame.find((g) => g.gameId === 'wordle')!
    expect(wordle).toMatchObject({
      sessions: 0,
      firstAt: null,
      lastAt: null,
      timedSessions: 0,
      avgDurationMs: null,
      avgScore: null,
      bestScore: null,
      winRate: null,
      hasLegacy: true,
    })

    const sudoku = perGame.find((g) => g.gameId === 'sudoku')!
    expect(sudoku).toMatchObject({ sessions: 0, hasLegacy: false, winRate: null })
    expect(sudoku.outcomes).toEqual({ win: 0, loss: 0, draw: 0, complete: 0, score: 0 })
  })
})

describe('achievements', () => {
  function achievementSeed() {
    const baseline = seedFrozen({
      wordle: {
        max: { has_data: 1, 'daily.streak': 7, 'daily.best': 7, 'daily.last_win': DAY },
        min: {},
        sum: { 'daily.played': 10, 'daily.won': 10, 'daily.total': 40 },
      },
      '2048': { max: { has_data: 1, best: 2048 }, min: {}, sum: { hist_len: 5 } },
      blackjack: {
        max: { has_data: 1, bank: 2500, peak: 2500, last_bet: 100 },
        min: {},
        sum: {},
      },
    })
    writeImportState(USER_A, {
      baselineId: baseline.baselineId,
      deviceId: baseline.deviceId,
      status: 'complete',
      at: NOW.toISOString(),
      verifiedAt: NOW.toISOString(),
    })
    const sessions: LocalGameSession[] = []
    for (let i = 0; i < 15; i += 1) {
      sessions.push(
        makeLocalSession(
          makeSession({
            clientId: uuid(5000 + i),
            gameId: 'wordle',
            mode: 'practice',
            outcome: 'win',
            endedAt: localIso(2026, 5, 1 + i, 9),
            durationMs: 60_000,
            details: { tries: 4 },
          }),
          USER_A,
        ),
      )
    }
    seedSessions(sessions)
    return { baseline, sessions }
  }

  it('defines 16 achievements and evaluates them from scoped stats with clamped progress', () => {
    achievementSeed()
    const scoped = computeScopedStats(USER_A, NOW)
    expect(scoped.mode).toBe('account')
    expect(ACHIEVEMENT_DEFS).toHaveLength(16)
    expect(new Set(ACHIEVEMENT_DEFS.map((a) => a.id)).size).toBe(16)

    const achievements = scoped.account!.achievements
    expect(achievements).toHaveLength(16)
    const unlocked = achievements.filter((a) => a.unlocked)
    expect(unlocked.map((a) => a.id)).toEqual([
      'first_steps',
      'regular_player',
      'daily_devotee',
      'wordle_ace',
      'merge_2048',
      'high_roller',
    ])
    const byId = Object.fromEntries(achievements.map((a) => [a.id, a]))
    expect(byId.first_steps).toMatchObject({ current: 1, target: 1, unlocked: true })
    expect(byId.regular_player).toMatchObject({ current: 25, target: 25, unlocked: true })
    expect(byId.dedicated_player).toMatchObject({ current: 25, target: 100, unlocked: false })
    expect(byId.daily_devotee).toMatchObject({ current: 7, target: 7, unlocked: true })
    expect(byId.streak_keeper).toMatchObject({ current: 7, target: 30, unlocked: false })
    expect(byId.wordle_ace).toMatchObject({ current: 10, target: 10, unlocked: true })
    expect(byId.merge_2048).toMatchObject({ current: 2048, target: 2048, unlocked: true })
    expect(byId.high_roller).toMatchObject({ current: 2000, target: 2000, unlocked: true })
    for (const id of [
      'sudoku_sage',
      'mine_master',
      'signal_specialist',
      'dropfour_tactician',
      'echo_explorer',
      'verbal_ace',
      'number_ninja',
      'visual_echo',
    ]) {
      expect(byId[id]).toMatchObject({ current: 0, unlocked: false })
    }
    expect(achievements.every((a) => a.unlockedAt === null)).toBe(true)

    // Existing unlock times survive evaluation; locked entries never carry one.
    const withExisting = evaluateAchievements(scoped.stats, scoped.account!.sessionCount, [
      { achievementId: 'first_steps', unlockedAt: '2026-01-01T00:00:00.000Z', progress: {} },
      { achievementId: 'streak_keeper', unlockedAt: '2026-01-01T00:00:00.000Z', progress: {} },
    ])
    expect(withExisting.find((a) => a.id === 'first_steps')!.unlockedAt).toBe('2026-01-01T00:00:00.000Z')
    expect(withExisting.find((a) => a.id === 'streak_keeper')!.unlockedAt).toBeNull()
    expect(withExisting.find((a) => a.id === 'regular_player')!.unlockedAt).toBeNull()

    // Records-only evaluation (used by cloud sync) must also see daily streaks
    // without relying on device-local daily statuses.
    const fromRecords = evaluateAchievementsFromRecords(
      readFrozenBaseline()!.games,
      readLocalSessions(),
      [],
      NOW,
    )
    expect(fromRecords.filter((a) => a.unlocked).map((a) => a.id)).toEqual(unlocked.map((a) => a.id))
  })

  it('uploads only newly unlocked achievements and merges unlock times from the cloud', () => {
    achievementSeed()
    const scoped = computeScopedStats(USER_A, NOW)
    const evaluated = scoped.account!.achievements
    const cloud: CachedAchievement[] = [
      { achievementId: 'first_steps', unlockedAt: '2026-01-01T00:00:00.000Z', progress: {} },
      { achievementId: 'merge_2048', unlockedAt: '2026-02-02T00:00:00.000Z', progress: { current: 2048 } },
    ]

    const pending = achievementsPendingUpload(evaluated, cloud)
    expect(pending.map((a) => a.id)).toEqual([
      'regular_player',
      'daily_devotee',
      'wordle_ace',
      'high_roller',
    ])

    const merged = mergeAchievements(cloud, evaluated, '2026-05-20T12:00:00.000Z')
    expect(merged).toHaveLength(6)
    const byId = Object.fromEntries(merged.map((a) => [a.achievementId, a]))
    expect(byId.first_steps!.unlockedAt).toBe('2026-01-01T00:00:00.000Z')
    expect(byId.merge_2048!.unlockedAt).toBe('2026-02-02T00:00:00.000Z')
    expect(byId.merge_2048!.progress).toEqual({ current: 2048 })
    for (const id of ['regular_player', 'daily_devotee', 'wordle_ace', 'high_roller']) {
      expect(byId[id]!.unlockedAt).toBe('2026-05-20T12:00:00.000Z')
      expect(byId[id]!.progress).toEqual({})
    }
    expect(byId.dedicated_player).toBeUndefined()
    expect(byId.streak_keeper).toBeUndefined()

    // Merging again changes nothing when the cloud list is already complete.
    const complete = mergeAchievements(merged, evaluated, '2026-06-01T00:00:00.000Z')
    expect(complete).toHaveLength(6)
    expect(complete.map((a) => a.unlockedAt)).toEqual(merged.map((a) => a.unlockedAt))
  })
})

describe('computeScopedStats (guest vs account scoping and baseline precedence)', () => {
  const guestSession = makeLocalSession(
    makeSession({
      clientId: uuid(701),
      gameId: 'wordle',
      mode: 'practice',
      outcome: 'win',
      endedAt: localIso(2026, 5, 20, 9),
      details: { tries: 4 },
    }),
    null,
  )
  const sessionA = makeLocalSession(
    makeSession({
      clientId: uuid(702),
      gameId: 'wordle',
      mode: 'practice',
      outcome: 'win',
      endedAt: localIso(2026, 5, 20, 10),
      details: { tries: 5 },
    }),
    USER_A,
  )
  const sessionB = makeLocalSession(
    makeSession({
      clientId: uuid(703),
      gameId: 'wordle',
      mode: 'practice',
      outcome: 'loss',
      endedAt: localIso(2026, 5, 20, 11),
    }),
    USER_B,
  )

  it('guest stats use the frozen baseline plus unclaimed sessions only', () => {
    seedFrozen({ wordle: baseWordle() })
    seedSessions([guestSession, sessionA, sessionB])

    const guest = computeScopedStats(null, NOW)
    expect(guest.mode).toBe('guest')
    expect(guest.account).toBeNull()
    expect(guest.guestSessionCount).toBe(1)
    expect(guest.guestActivity).not.toBeNull()
    expect(guest.guestActivity!.daily[13]!.count).toBe(1)
    // Baseline daily 7/5 plus baseline practice 3/2 and the single guest win.
    expect(guest.stats.games.wordle.daily).toMatchObject({ played: 7, won: 5 })
    expect(guest.stats.games.wordle.practice).toMatchObject({ played: 4, won: 3 })
    expect(guest.stats.totalTrackedRounds).toBe(11)
    expect(guest.stats.totalTrackedWins).toBe(8)
    expect(guest.stats.topBestDailyStreak).toEqual({ streak: 4, names: ['Wordle'] })

    // A non-UUID viewer is treated as a guest.
    expect(computeScopedStats('not-a-uuid', NOW).mode).toBe('guest')
  })

  it('account stats ignore the frozen baseline until the import is verified', () => {
    seedFrozen({ wordle: baseWordle() })
    seedSessions([guestSession, sessionA, sessionB])

    const noImport = computeScopedStats(USER_A, NOW)
    expect(noImport.mode).toBe('account')
    expect(noImport.account).toMatchObject({
      hasCloudCache: false,
      importedBaseline: false,
      baselineGames: 0,
      sessionCount: 1,
    })
    // Without a verified import the frozen baseline must not be merged in;
    // only this account's claimed local session is counted.
    expect(noImport.stats.games.wordle.daily).toMatchObject({
      played: 0,
      won: 0,
      streak: 0,
      best: 0,
      liveStreak: 0,
    })
    expect(noImport.stats.games.wordle.practice).toMatchObject({ played: 1, won: 1 })
    expect(noImport.stats.totalTrackedRounds).toBe(1)
    expect(noImport.stats.totalTrackedWins).toBe(1)
    expect(noImport.account!.perGame.find((g) => g.gameId === 'wordle')).toMatchObject({
      sessions: 1,
      hasLegacy: false,
    })
    expect(noImport.account!.overall).toMatchObject({
      sessionsLogged: 1,
      totalRounds: 1,
      totalWinsOrSolves: 1,
    })
  })

  it('account stats use the frozen baseline only after a verified import for this baseline and device', () => {
    const baseline = seedFrozen({ wordle: baseWordle() })
    seedSessions([guestSession, sessionA, sessionB])

    // A pending journal is not a verified import.
    writeImportState(USER_A, {
      baselineId: baseline.baselineId,
      deviceId: baseline.deviceId,
      status: 'pending',
      at: NOW.toISOString(),
    })
    expect(computeScopedStats(USER_A, NOW).account).toMatchObject({
      importedBaseline: false,
      baselineGames: 0,
      hasCloudCache: false,
    })

    // A complete journal for a different baseline id does not count either.
    writeImportState(USER_A, {
      baselineId: uuid(9999),
      deviceId: baseline.deviceId,
      status: 'complete',
      at: NOW.toISOString(),
    })
    expect(computeScopedStats(USER_A, NOW).account?.importedBaseline).toBe(false)

    writeImportState(USER_A, {
      baselineId: baseline.baselineId,
      deviceId: baseline.deviceId,
      status: 'complete',
      at: NOW.toISOString(),
      verifiedAt: NOW.toISOString(),
    })
    const scoped = computeScopedStats(USER_A, NOW)
    expect(scoped.mode).toBe('account')
    expect(scoped.guestActivity).toBeNull()
    expect(scoped.account).toMatchObject({
      hasCloudCache: false,
      importedBaseline: true,
      baselineGames: 1,
      sessionCount: 1,
    })
    // Baseline wordle daily 7 played / 5 won and practice 3 played / 2 won,
    // plus sessionA's practice win.
    expect(scoped.stats.games.wordle.daily).toMatchObject({ played: 7, won: 5 })
    expect(scoped.stats.games.wordle.practice).toMatchObject({ played: 4, won: 3 })
    expect(scoped.stats.totalTrackedRounds).toBe(11)
    expect(scoped.stats.totalTrackedWins).toBe(8)
    expect(scoped.account!.overall).toMatchObject({
      sessionsLogged: 1,
      totalRounds: 11,
      totalWinsOrSolves: 8,
      activeGames: 1,
    })
    expect(scoped.account!.perGame.find((g) => g.gameId === 'wordle')).toMatchObject({
      sessions: 1,
      hasLegacy: true,
    })
    expect(scoped.account!.achievements.find((a) => a.id === 'first_steps')?.unlocked).toBe(true)
  })

  it('a cloud cache takes precedence over the frozen baseline and dedupes claimed local sessions', () => {
    const baseline = seedFrozen({ wordle: baseWordle() })
    writeImportState(USER_A, {
      baselineId: baseline.baselineId,
      deviceId: baseline.deviceId,
      status: 'complete',
      at: NOW.toISOString(),
    })
    const cloudSession1 = makeSession({
      clientId: uuid(711),
      gameId: 'wordle',
      mode: 'daily',
      outcome: 'win',
      endedAt: localIso(2026, 5, 18, 9),
      details: { tries: 3 },
    })
    const cloudSession2 = makeSession({
      clientId: uuid(712),
      gameId: 'wordle',
      mode: 'practice',
      outcome: 'win',
      endedAt: localIso(2026, 5, 19, 9),
      details: { tries: 4 },
    })
    const cache = {
      ...emptyCache(NOW),
      baseline: {
        wordle: { max: {}, min: {}, sum: { 'daily.played': 2, 'daily.won': 1 } },
      },
      sessions: [cloudSession1, cloudSession2],
      achievements: [
        { achievementId: 'first_steps', unlockedAt: '2026-03-03T00:00:00.000Z', progress: {} },
      ],
    }
    writeAccountCache(USER_A, cache)

    // Local log contains an already-synced session (clientId case differs), a
    // new session, a guest session, and another account's session.
    const syncedLocalCopy = makeLocalSession(
      { ...cloudSession2, clientId: cloudSession2.clientId.toUpperCase() },
      USER_A,
    )
    const newLocal = makeLocalSession(
      makeSession({
        clientId: uuid(713),
        gameId: 'wordle',
        mode: 'practice',
        outcome: 'loss',
        endedAt: localIso(2026, 5, 20, 9),
      }),
      USER_A,
    )
    seedSessions([syncedLocalCopy, newLocal, guestSession, sessionB])

    const scoped = computeScopedStats(USER_A, NOW)
    const wordle = scoped.stats.games.wordle
    // Cloud baseline 2 played / 1 won + cloud daily win; frozen baseline's 7 is NOT added.
    expect(wordle.daily).toMatchObject({ played: 3, won: 2 })
    // Cloud practice win + new local practice loss (duplicate synced copy counted once).
    expect(wordle.practice).toMatchObject({ played: 2, won: 1, streak: 0 })
    expect(scoped.stats.totalTrackedRounds).toBe(5)
    expect(scoped.stats.totalTrackedWins).toBe(3)

    expect(scoped.account).toMatchObject({
      hasCloudCache: true,
      importedBaseline: true,
      baselineGames: 1,
      sessionCount: 3,
    })
    expect(scoped.account!.perGame.find((g) => g.gameId === 'wordle')!.sessions).toBe(3)
    expect(scoped.account!.overall).toMatchObject({ sessionsLogged: 3, totalRounds: 5, totalWinsOrSolves: 3 })
    expect(
      scoped.account!.achievements.find((a) => a.id === 'first_steps')?.unlockedAt,
    ).toBe('2026-03-03T00:00:00.000Z')
  })

  it('uses device-local saves only for active runs and today’s daily state, not for totals', () => {
    seedFrozen({})
    // Local Wordle save claims 99 daily games, but the scoped records only have one.
    browser.storage.setItem(
      STORAGE_KEYS.wordle,
      JSON.stringify({
        daily: {
          mode: 'daily',
          day: DAY,
          status: 'won',
          guesses: ['crane', 'slate', 'adieu', 'favor'],
        },
        stats: {
          daily: { played: 99, won: 99, streak: 99, best: 99, total: 4, lastWin: DAY, dist: [0, 0, 0, 1, 0, 0] },
        },
      }),
    )
    // A saved in-progress 2048 board is device-local active state.
    browser.storage.setItem(
      STORAGE_KEYS['2048'],
      JSON.stringify({
        best: 4096,
        st: { score: 512, tiles: [{ v: 64 }, { v: 32 }], over: false, won: false },
      }),
    )
    seedSessions([
      makeLocalSession(
        makeSession({
          clientId: uuid(801),
          gameId: 'wordle',
          mode: 'daily',
          outcome: 'win',
          endedAt: localIso(2026, 5, 20, 9),
          details: { tries: 4 },
        }),
        null,
      ),
      makeLocalSession(
        makeSession({
          clientId: uuid(802),
          gameId: '2048',
          outcome: 'score',
          mode: 'endless',
          score: 256,
          endedAt: localIso(2026, 5, 19, 9),
        }),
        null,
      ),
    ])

    const scoped = computeScopedStats(null, NOW)
    const stats = scoped.stats
    expect(stats.rawCount).toBe(2)

    // Today's daily state comes from the local save, streaks/best from scoped records.
    expect(stats.dailySolvedToday).toBe(1)
    const wordleStatus = stats.dailyStatuses.find((s) => s.slug === 'wordle')!
    expect(wordleStatus).toMatchObject({ state: 'won', streak: 1, best: 1, detail: 'Solved in 4 guesses' })
    expect(stats.dailyStatuses.find((s) => s.slug === 'sudoku')!.state).toBe('new')

    // Completed totals come from scoped records, not the larger local save.
    expect(stats.games.wordle.daily).toMatchObject({ played: 1, won: 1, streak: 1, best: 1 })
    expect(stats.games.merge.best).toBe(256)

    // The in-progress 2048 board is still surfaced as an active run.
    expect(stats.games.merge.activeRuns).toEqual([
      { slug: '2048', gameName: '2048', modeLabel: 'Saved board', detail: 'Score 512 · max 64' },
    ])
    expect(stats.activeRuns.map((r) => r.slug)).toEqual(['2048'])
    expect(stats.activeBySlug['2048']).toBe(true)
  })
})

describe('formatting, date keys, and JSON export', () => {
  it('formats compact millisecond durations', () => {
    expect(fmtDurationMs(0)).toBe('0s')
    expect(fmtDurationMs(-5000)).toBe('0s')
    expect(fmtDurationMs(999)).toBe('1s')
    expect(fmtDurationMs(1000)).toBe('1s')
    expect(fmtDurationMs(59_499)).toBe('59s')
    expect(fmtDurationMs(59_500)).toBe('1m 00s')
    expect(fmtDurationMs(60_000)).toBe('1m 00s')
    expect(fmtDurationMs(65_000)).toBe('1m 05s')
    expect(fmtDurationMs(3_599_000)).toBe('59m 59s')
    expect(fmtDurationMs(3_600_000)).toBe('1h 00m')
    expect(fmtDurationMs(4_320_000)).toBe('1h 12m')
  })

  it('builds zero-padded local date keys', () => {
    expect(localDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
    expect(localDateKey(new Date(2026, 11, 31, 0, 0))).toBe('2026-12-31')
  })

  it('exports a schema v2 snapshot with raw saves, frozen baseline, sessions, and account data', async () => {
    const baseline = seedFrozen({})
    seedSessions([
      makeLocalSession(makeSession({ clientId: uuid(901), endedAt: localIso(2026, 5, 20, 9) }), null),
      makeLocalSession(
        makeSession({ clientId: uuid(902), gameId: '2048', outcome: 'score', mode: 'endless', score: 256 }),
        USER_A,
      ),
    ])
    browser.storage.setItem(
      STORAGE_KEYS.wordle,
      JSON.stringify({ best: 1, stats: { daily: { played: 2, won: 1 } } }),
    )

    const blobs: Blob[] = []
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockImplementation((blob: Blob | MediaSource) => {
      blobs.push(blob as Blob)
      return 'blob:voidlab-export'
    })
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-05-20T12:00:00.000Z'))

    const stats = computeScopedStats(null, NOW).stats
    exportStatsJson(stats)

    expect(createSpy).toHaveBeenCalledTimes(1)
    expect(browser.anchors).toHaveLength(1)
    const anchor = browser.anchors[0]!
    expect(anchor).toMatchObject({
      href: 'blob:voidlab-export',
      download: 'voidlab-stats-2026-05-20.json',
      clickCount: 1,
      removed: true,
    })
    vi.advanceTimersByTime(1000)
    expect(revokeSpy).toHaveBeenCalledWith('blob:voidlab-export')

    const guestPayload = JSON.parse(await blobs[0]!.text())
    expect(guestPayload).toMatchObject({
      app: 'VoidLab',
      schemaVersion: 2,
      exportedAt: '2026-05-20T12:00:00.000Z',
      day: stats.day + 1,
      frozenBaseline: readFrozenBaseline(),
      sessions: JSON.parse(browser.storage.getItem(STATS_KEYS.sessions)!),
      account: null,
    })
    expect(guestPayload.frozenBaseline.baselineId).toBe(baseline.baselineId)
    expect(guestPayload.rawSaves).toEqual({ wordle: { best: 1, stats: { daily: { played: 2, won: 1 } } } })
    expect(guestPayload.games).toEqual(JSON.parse(JSON.stringify(stats.games)))
    expect(guestPayload.summary).toEqual({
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
    })

    // Signed-in export includes the active account's cloud cache and import journal.
    setActiveUserId(USER_A)
    const cache = { ...emptyCache(NOW), sessions: [makeSession({ clientId: uuid(903) })] }
    writeAccountCache(USER_A, cache)
    writeImportState(USER_A, {
      baselineId: baseline.baselineId,
      deviceId: baseline.deviceId,
      status: 'complete',
      at: NOW.toISOString(),
    })
    exportStatsJson(stats)
    expect(browser.anchors).toHaveLength(2)
    const accountPayload = JSON.parse(await blobs[1]!.text())
    expect(accountPayload.account).toEqual({
      cache: JSON.parse(JSON.stringify(cache)),
      importState: {
        baselineId: baseline.baselineId,
        deviceId: baseline.deviceId,
        status: 'complete',
        at: NOW.toISOString(),
      },
    })
  })
})
