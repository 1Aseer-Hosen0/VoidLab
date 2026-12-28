import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readPlatformStats } from '@/components/stats/stats-data'
import { baselineCovers, baselineFromLegacyGames, mergeBaselines, mergeGameBaselines } from '@/lib/stats/baseline'
import { buildFrozenBaseline, ensureFrozenBaseline } from '@/lib/stats/bootstrap'
import { getActiveUserId, recordResult, setActiveUserId } from '@/lib/stats/service'
import {
  STATS_CHANGE_EVENT,
  STATS_KEYS,
  addLocalSession,
  claimGuestSessions,
  clearAccountCache,
  emptyCache,
  getOrCreateDeviceId,
  readAccountCache,
  readDeviceOwner,
  readFrozenBaseline,
  readImportState,
  readLocalSessions,
  setDeviceOwner,
  writeAccountCache,
  writeFrozenBaseline,
  writeImportState,
} from '@/lib/stats/store'
import { SESSION_LIMITS, emptyBaseline } from '@/lib/stats/types'
import {
  isUuid,
  isValidBaseline,
  isValidFrozenBaseline,
  normalizeSessionInput,
  sanitizeDetails,
} from '@/lib/stats/validators'
import {
  USER_A,
  USER_B,
  installBrowserHelper,
  makeFrozenBaseline,
  makeLocalSession,
  makeSession,
  uuid,
  type BrowserHandle,
} from './helpers/harness'

let browser: BrowserHandle

beforeEach(() => {
  browser = installBrowserHelper()
  setActiveUserId(null)
})

afterEach(() => {
  setActiveUserId(null)
  browser.restore()
})

const BASE_INPUT = {
  gameId: 'wordle',
  outcome: 'win',
  mode: 'daily',
  score: 123.456,
  durationMs: 65_432.6,
  endedAt: '2026-05-20T10:00:00.000Z',
  details: { tries: 3 },
  clientId: 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA',
}

describe('session validation and normalisation', () => {
  it('normalises a valid result and generates ids when missing', () => {
    const result = normalizeSessionInput(BASE_INPUT, () => uuid(5))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.session).toEqual({
      clientId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      gameId: 'wordle',
      outcome: 'win',
      mode: 'daily',
      score: 123.46,
      durationMs: 65_433,
      endedAt: '2026-05-20T10:00:00.000Z',
      details: { tries: 3 },
    })

    const generated = normalizeSessionInput({ ...BASE_INPUT, clientId: undefined, score: null, durationMs: null }, () => uuid(6))
    expect(generated.ok && generated.session.clientId).toBe(uuid(6))
    expect(generated.ok && generated.session.score).toBeNull()
  })

  it('rejects malformed results without throwing', () => {
    const bad = [
      null,
      { ...BASE_INPUT, gameId: 'chess' },
      { ...BASE_INPUT, outcome: 'maybe' },
      { ...BASE_INPUT, mode: 'ranked' },
      { ...BASE_INPUT, clientId: 'not-a-uuid' },
      { ...BASE_INPUT, score: -1 },
      { ...BASE_INPUT, score: SESSION_LIMITS.maxScore + 1 },
      { ...BASE_INPUT, score: Number.POSITIVE_INFINITY },
      { ...BASE_INPUT, durationMs: -5 },
      { ...BASE_INPUT, durationMs: SESSION_LIMITS.maxDurationMs + 1 },
      { ...BASE_INPUT, endedAt: '2019-12-31T23:59:59.000Z' },
      { ...BASE_INPUT, endedAt: '2101-01-01T00:00:00.000Z' },
      { ...BASE_INPUT, endedAt: 'not a date' },
    ]
    for (const input of bad) {
      const result = normalizeSessionInput(input as never, () => uuid(1))
      expect(result.ok).toBe(false)
    }
  })

  it('sanitises details: keys, strings, arrays, depth, numbers, and byte budget', () => {
    expect(sanitizeDetails(null)).toEqual({})
    expect(sanitizeDetails({ 'bad key!': 1, good_key: 2, 'dotted.key-1': true })).toEqual({
      good_key: 2,
      'dotted.key-1': true,
    })
    expect(sanitizeDetails({ long: 'x'.repeat(250), nan: Number.NaN, inf: Number.POSITIVE_INFINITY })).toEqual({
      long: 'x'.repeat(SESSION_LIMITS.maxStringLength),
    })
    expect(sanitizeDetails({ list: Array.from({ length: 100 }, (_, i) => i) }).list).toHaveLength(
      SESSION_LIMITS.maxArrayLength,
    )
    // Containers deeper than the limit are dropped.
    const deep = sanitizeDetails({ a: { b: { c: { d: { e: 1 } } } } }) as Record<string, never>
    expect(((deep.a as Record<string, never>).b as Record<string, never>).c).toEqual({})

    const many: Record<string, number> = {}
    for (let i = 0; i < 50; i += 1) many[`k${i}`] = i
    expect(Object.keys(sanitizeDetails(many))).toHaveLength(SESSION_LIMITS.maxDetailKeys)

    const huge: Record<string, string> = {}
    for (let i = 0; i < 30; i += 1) huge[`k${i}`] = 'y'.repeat(200)
    const capped = sanitizeDetails(huge)
    expect(new TextEncoder().encode(JSON.stringify(capped)).length).toBeLessThanOrEqual(
      SESSION_LIMITS.maxDetailBytes,
    )
    expect(Object.keys(capped).length).toBeLessThan(30)
  })
})

describe('local persistence resilience', () => {
  it('tolerates missing, corrupt, and wrongly shaped storage', () => {
    expect(readLocalSessions()).toEqual([])
    expect(readFrozenBaseline()).toBeNull()
    expect(readAccountCache(USER_A)).toBeNull()
    expect(readImportState(USER_A)).toBeNull()
    expect(readDeviceOwner()).toBeNull()

    browser.storage.setItem(STATS_KEYS.sessions, '{not json')
    expect(readLocalSessions()).toEqual([])
    browser.storage.setItem(STATS_KEYS.sessions, JSON.stringify({ nope: true }))
    expect(readLocalSessions()).toEqual([])
    browser.storage.setItem(STATS_KEYS.baseline, JSON.stringify({ version: 2 }))
    expect(readFrozenBaseline()).toBeNull()
    browser.storage.setItem(STATS_KEYS.importState(USER_A), JSON.stringify({ status: 'weird' }))
    expect(readImportState(USER_A)).toBeNull()
    browser.storage.setItem(STATS_KEYS.owner, JSON.stringify('not-uuid'))
    expect(readDeviceOwner()).toBeNull()
    expect(readAccountCache('not-a-uuid')).toBeNull()
  })

  it('keeps reading safely when localStorage throws', () => {
    const storage = browser.storage
    const originalGet = storage.getItem.bind(storage)
    storage.getItem = () => {
      throw new Error('blocked')
    }
    expect(readLocalSessions()).toEqual([])
    expect(readFrozenBaseline()).toBeNull()
    expect(recordResult({ ...BASE_INPUT, clientId: uuid(3) })).toMatchObject({ ok: true })
    storage.getItem = originalGet
  })

  it('filters invalid session entries, removes duplicates, and keeps valid ones', () => {
    const good = makeLocalSession(makeSession({ clientId: uuid(10), endedAt: '2026-05-20T10:00:00.000Z' }))
    const dupUpper = { ...good, clientId: uuid(10).toUpperCase() }
    const badClaim = { ...makeLocalSession(makeSession()), claimedBy: 'nope' }
    const badDate = { ...makeLocalSession(makeSession()), recordedAt: 'garbage' }
    browser.storage.setItem(STATS_KEYS.sessions, JSON.stringify([good, dupUpper, badClaim, badDate, null]))
    const sessions = readLocalSessions()
    expect(sessions).toHaveLength(1)
    expect(sessions[0]!.clientId).toBe(uuid(10))
  })

  it('appends sessions once, emits a change event, and leaves other data intact', () => {
    let events = 0
    const listener = () => {
      events += 1
    }
    ;(browser.window as { addEventListener: (t: string, fn: () => void) => void }).addEventListener(
      STATS_CHANGE_EVENT,
      listener,
    )

    const session = makeLocalSession(makeSession({ clientId: uuid(11) }))
    expect(addLocalSession(session)).toBe(true)
    expect(addLocalSession({ ...session, clientId: uuid(11).toUpperCase() })).toBe(false)
    expect(readLocalSessions()).toHaveLength(1)
    expect(events).toBe(1)
  })

  it('claims only unclaimed guest sessions and never reassigns claimed ones', () => {
    const guest = makeLocalSession(makeSession({ clientId: uuid(21) }), null)
    const a = makeLocalSession(makeSession({ clientId: uuid(22) }), USER_A)
    browser.storage.setItem(STATS_KEYS.sessions, JSON.stringify([guest, a]))

    expect(claimGuestSessions('not-a-uuid')).toBe(0)
    expect(claimGuestSessions(USER_B)).toBe(1)
    expect(claimGuestSessions(USER_B)).toBe(0)
    const sessions = readLocalSessions()
    expect(sessions.find((s) => s.clientId === uuid(21))?.claimedBy).toBe(USER_B)
    expect(sessions.find((s) => s.clientId === uuid(22))?.claimedBy).toBe(USER_A)

    expect(claimGuestSessions(USER_A)).toBe(0)
    expect(readLocalSessions().find((s) => s.clientId === uuid(21))?.claimedBy).toBe(USER_B)
  })

  it('round-trips account caches, repairs malformed parts, and clears only on logout', () => {
    const cache = {
      ...emptyCache(new Date('2026-05-20T10:00:00.000Z')),
      baseline: { wordle: { max: { 'daily.best': 3 }, min: {}, sum: { 'daily.played': 4 } } },
      sessions: [makeSession({ clientId: uuid(31) })],
      achievements: [{ achievementId: 'first_steps', unlockedAt: '2026-05-20T10:00:00.000Z', progress: {} }],
      settings: { sync_enabled: false },
    }
    expect(writeAccountCache(USER_A, cache)).toBe(true)
    expect(readAccountCache(USER_A)).toEqual(cache)

    // Corrupt pieces inside an otherwise valid cache are filtered/repaired.
    const raw = JSON.parse(browser.storage.getItem(STATS_KEYS.cache(USER_A))!)
    raw.sessions = [cache.sessions[0], { clientId: 'bad' }, { ...cache.sessions[0], clientId: uuid(31).toUpperCase() }]
    raw.achievements = [{ achievementId: '', unlockedAt: 'x' }, 'nope', cache.achievements[0]]
    delete raw.settings
    browser.storage.setItem(STATS_KEYS.cache(USER_A), JSON.stringify(raw))
    const repaired = readAccountCache(USER_A)!
    expect(repaired.sessions).toHaveLength(1)
    expect(repaired.achievements).toEqual(cache.achievements)
    expect(repaired.settings).toEqual({ sync_enabled: true })

    raw.baseline = { wordle: { max: { bad: -1 }, min: {}, sum: {} } }
    browser.storage.setItem(STATS_KEYS.cache(USER_A), JSON.stringify(raw))
    expect(readAccountCache(USER_A)).toBeNull()
  })

  it('clears the cloud cache for one user without touching local sessions or other caches', () => {
    const local = makeLocalSession(makeSession({ clientId: uuid(41) }), USER_A)
    browser.storage.setItem(STATS_KEYS.sessions, JSON.stringify([local]))
    writeAccountCache(USER_A, { ...emptyCache(), sessions: [makeSession({ clientId: uuid(42) })] })
    writeAccountCache(USER_B, { ...emptyCache(), sessions: [makeSession({ clientId: uuid(43) })] })

    clearAccountCache(USER_A)
    expect(readAccountCache(USER_A)).toBeNull()
    expect(readLocalSessions()).toHaveLength(1)
    expect(readAccountCache(USER_B)?.sessions).toHaveLength(1)
  })

  it('creates a stable device id and remembers the owning account', () => {
    const id = getOrCreateDeviceId()
    expect(isUuid(id)).toBe(true)
    expect(getOrCreateDeviceId()).toBe(id)

    setDeviceOwner(USER_A)
    expect(readDeviceOwner()).toBe(USER_A)
    expect(JSON.parse(browser.storage.getItem(STATS_KEYS.owner)!)).toBe(USER_A)
    // Invalid ids are ignored; the runtime only calls this when no owner is set.
    setDeviceOwner('not-a-uuid')
    expect(readDeviceOwner()).toBe(USER_A)
  })

  it('round-trips the legacy import journal and rejects invalid status values', () => {
    const state = {
      baselineId: uuid(51),
      deviceId: uuid(52),
      status: 'pending' as const,
      at: '2026-05-20T10:00:00.000Z',
      message: 'Importing',
    }
    expect(writeImportState(USER_A, state)).toBe(true)
    expect(readImportState(USER_A)).toEqual(state)
    writeImportState(USER_A, { ...state, status: 'failed', verifiedAt: '2026-05-21T10:00:00.000Z' })
    expect(readImportState(USER_A)).toMatchObject({ status: 'failed', verifiedAt: '2026-05-21T10:00:00.000Z' })
    browser.storage.setItem(STATS_KEYS.importState(USER_A), JSON.stringify({ ...state, baselineId: 'x' }))
    expect(readImportState(USER_A)).toBeNull()
  })
})

describe('statistics service (the only write path games use)', () => {
  it('records guest results with claimedBy null', () => {
    const now = new Date('2026-05-20T12:00:00.000Z')
    const result = recordResult(
      { gameId: '2048', outcome: 'score', mode: 'endless', score: 512, endedAt: now, details: { moves: 120 } },
      { now },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.duplicate).toBe(false)
    expect(result.session.claimedBy).toBeNull()
    expect(result.session.recordedAt).toBe(now.toISOString())
    expect(getActiveUserId()).toBeNull()
    expect(readLocalSessions()).toHaveLength(1)
  })

  it('claims new results for the active signed-in account', () => {
    setActiveUserId(USER_A)
    expect(getActiveUserId()).toBe(USER_A)
    const result = recordResult({ gameId: 'sudoku', outcome: 'win', mode: 'daily', durationMs: 45_000 })
    expect(result.ok && result.session.claimedBy).toBe(USER_A)

    const asGuest = recordResult({ gameId: 'sudoku', outcome: 'win', mode: 'practice' }, { userId: null })
    expect(asGuest.ok && asGuest.session.claimedBy).toBeNull()
  })

  it('ignores non-UUID active user ids', () => {
    setActiveUserId('someone')
    expect(getActiveUserId()).toBeNull()
    setActiveUserId(null)
    expect(getActiveUserId()).toBeNull()
  })

  it('is idempotent by clientId and never persists invalid results', () => {
    const clientId = uuid(61)
    const first = recordResult({ gameId: 'wordle', outcome: 'win', mode: 'daily', clientId })
    const second = recordResult({ gameId: 'wordle', outcome: 'win', mode: 'daily', clientId })
    expect(first.ok && first.duplicate).toBe(false)
    expect(second.ok && second.duplicate).toBe(true)
    expect(readLocalSessions()).toHaveLength(1)

    const invalid = recordResult({ gameId: 'wordle', outcome: 'nonsense', mode: 'daily' })
    expect(invalid.ok).toBe(false)
    expect(readLocalSessions()).toHaveLength(1)
  })
})

describe('baseline capture and merge rules', () => {
  it('captures legacy saves once and never mutates the frozen snapshot', () => {
    const now = new Date(2026, 4, 20, 12, 0, 0)
    browser.storage.setItem(
      'voidlab:wordle',
      JSON.stringify({
        hard: true,
        stats: {
          daily: {
            played: 7,
            won: 5,
            streak: 2,
            best: 4,
            total: 22,
            lastWin: 123,
            dist: [1, 2, 1, 1, 0, 0],
          },
          practice: {
            played: 3,
            won: 2,
            streak: 1,
            best: 2,
            total: 9,
            lastWin: null,
            dist: [1, 1, 0, 0, 0, 0],
          },
        },
      }),
    )

    const first = ensureFrozenBaseline(now)!
    expect(first).not.toBeNull()
    expect(first.version).toBe(1)
    expect(first.capturedAt).toBe(now.toISOString())
    expect(first.games.wordle).toEqual({
      max: {
        has_data: 1,
        hard: 1,
        'daily.streak': 2,
        'daily.best': 4,
        'daily.last_win': 124,
        'practice.streak': 1,
        'practice.best': 2,
      },
      min: {},
      sum: {
        'daily.played': 7,
        'daily.won': 5,
        'daily.total': 22,
        'daily.dist.1': 1,
        'daily.dist.2': 2,
        'daily.dist.3': 1,
        'daily.dist.4': 1,
        'practice.played': 3,
        'practice.won': 2,
        'practice.total': 9,
        'practice.dist.1': 1,
        'practice.dist.2': 1,
      },
    })

    // Changing legacy saves afterwards must not change the frozen snapshot.
    browser.storage.setItem('voidlab:wordle', JSON.stringify({ stats: { daily: { played: 99, won: 99 } } }))
    const second = ensureFrozenBaseline(new Date(2026, 4, 21, 12, 0, 0))!
    expect(second.baselineId).toBe(first.baselineId)
    expect(second.games).toEqual(first.games)
    expect(readFrozenBaseline()).toEqual(first)
  })

  it('produces an empty game map for an empty device and can rebuild from scratch', () => {
    const built = buildFrozenBaseline(new Date(2026, 4, 20, 12, 0, 0))
    expect(built.games).toEqual({})
    expect(isValidFrozenBaseline(built)).toBe(true)
    const today = new Date(2026, 4, 20, 12, 0, 0)
    expect(baselineFromLegacyGames(readPlatformStats(today).games)).toEqual({})
  })

  it('still returns an in-memory snapshot without writing when storage is unavailable', () => {
    browser.restore()
    const fallback = ensureFrozenBaseline()
    expect(fallback?.games).toEqual({})
    expect(isValidFrozenBaseline(fallback)).toBe(true)
    expect(readFrozenBaseline()).toBeNull()
    expect(writeFrozenBaseline(makeFrozenBaseline())).toBe(false)
    expect(readLocalSessions()).toEqual([])
  })

  it('merges baselines with max/min/sum semantics without mutating inputs', () => {
    const a = { max: { best: 10, streak: 3 }, min: { time: 40 }, sum: { played: 5 } }
    const b = { max: { best: 8, extra: 2 }, min: { time: 55, other: 7 }, sum: { played: 2, won: 1 } }
    const snapshotA = JSON.stringify(a)
    const snapshotB = JSON.stringify(b)
    const merged = mergeBaselines(a, b)
    expect(merged).toEqual({
      max: { best: 10, streak: 3, extra: 2 },
      min: { time: 40, other: 7 },
      sum: { played: 7, won: 1 },
    })
    expect(JSON.stringify(a)).toBe(snapshotA)
    expect(JSON.stringify(b)).toBe(snapshotB)
    expect(mergeBaselines(undefined, undefined)).toEqual(emptyBaseline())
    expect(mergeGameBaselines({ wordle: a }, { wordle: emptyBaseline(), '2048': b })).toEqual({
      wordle: a,
      '2048': b,
    })
  })

  it('verifies coverage of every metric in each operation', () => {
    const incoming = { max: { best: 10 }, min: { time: 40 }, sum: { played: 5 } }
    expect(baselineCovers({ max: { best: 10 }, min: { time: 40 }, sum: { played: 5 } }, incoming)).toBe(true)
    expect(baselineCovers({ max: { best: 12 }, min: { time: 30 }, sum: { played: 9 } }, incoming)).toBe(true)
    expect(baselineCovers({ max: { best: 9 }, min: { time: 40 }, sum: { played: 5 } }, incoming)).toBe(false)
    expect(baselineCovers({ max: { best: 10 }, min: { time: 41 }, sum: { played: 5 } }, incoming)).toBe(false)
    expect(baselineCovers({ max: { best: 10 }, min: { time: 40 }, sum: { played: 4 } }, incoming)).toBe(false)
    expect(baselineCovers(null, incoming)).toBe(false)
    expect(isValidBaseline(incoming)).toBe(true)
    expect(isValidBaseline({ max: {}, min: {} })).toBe(false)
    expect(isValidBaseline({ max: { 'bad key': 1 }, min: {}, sum: {} })).toBe(false)
  })
})
