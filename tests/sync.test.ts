import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { classifySyncError, errorText } from '@/lib/stats/cloud-adapter'
import {
  countPending,
  pendingOutbox,
  syncAccount,
  updateSyncEnabled,
} from '@/lib/stats/sync'
import { emptyCache, readAccountCache, writeAccountCache } from '@/lib/stats/store'
import type { LocalGameSession } from '@/lib/stats/types'
import {
  USER_A,
  USER_B,
  createFakeCloud,
  installBrowserHelper,
  localIso,
  makeLocalSession,
  makeSession,
  uuid,
  type BrowserHandle,
} from './helpers/harness'

let browser: BrowserHandle

beforeEach(() => {
  browser = installBrowserHelper()
})

afterEach(() => {
  browser.restore()
  vi.restoreAllMocks()
})

const NOW = () => new Date('2026-05-20T12:00:00.000Z')

function claimed(n: number, endedAt: string, overrides: Parameters<typeof makeSession>[0] = {}): LocalGameSession {
  return makeLocalSession(makeSession({ clientId: uuid(n), endedAt, ...overrides }), USER_A)
}

function seedLocalSessions(sessions: LocalGameSession[]): void {
  browser.storage.setItem('voidlab:stats:sessions', JSON.stringify(sessions))
}

function sessionIds(list: { clientId: string }[]): string[] {
  return list.map((s) => s.clientId).sort()
}

describe('outbox derivation and error classification', () => {
  it('selects only this account\'s unsynced sessions, oldest first, ignoring case-only duplicates', () => {
    const s1 = claimed(1, localIso(2026, 5, 20, 9))
    const s2 = claimed(2, localIso(2026, 5, 18, 9))
    const s3 = claimed(3, localIso(2026, 5, 19, 9))
    const other = makeLocalSession(makeSession({ clientId: uuid(4) }), USER_B)
    const guest = makeLocalSession(makeSession({ clientId: uuid(5) }), null)
    const local = [s1, s2, s3, other, guest]
    const cached = [{ ...makeSession({ clientId: uuid(3).toUpperCase(), endedAt: localIso(2026, 5, 19, 9) }) }]

    expect(pendingOutbox(USER_A, local, cached).map((s) => s.clientId)).toEqual([uuid(2), uuid(1)])
    expect(countPending(USER_A, local, { ...emptyCache(NOW()), sessions: cached })).toBe(2)
    expect(countPending(USER_A, local, null)).toBe(3)
    expect(countPending(USER_B, local, null)).toBe(1)
  })

  it('classifies auth, offline, and generic failures for user-facing retry behaviour', () => {
    expect(classifySyncError(new TypeError('Failed to fetch'))).toBe('offline')
    expect(classifySyncError({ message: 'upstream timeout' })).toBe('offline')
    expect(classifySyncError('NetworkError when attempting to fetch resource.')).toBe('offline')
    expect(classifySyncError({ message: 'JWT expired' })).toBe('auth')
    expect(classifySyncError(new Error('Invalid Refresh Token: refresh token not found'))).toBe('auth')
    expect(classifySyncError({ code: 'PGRST301', message: 'nope' })).toBe('auth')
    expect(classifySyncError({ message: 'row level security violation' })).toBe('error')
    // Offline always wins, even if the error text looks like an auth failure.
    expect(classifySyncError({ message: 'JWT expired' }, false)).toBe('offline')

    expect(errorText(new TypeError('Failed to fetch'))).toContain('TypeError')
    expect(errorText({ code: '42501', message: 'permission denied', details: 'd' })).toContain('42501')
    expect(errorText(null)).toBe('')
  })
})

describe('syncAccount (pull, push, dedupe)', () => {
  it('pulls the cloud copy, pushes only missing claimed sessions, and updates the cache', async () => {
    const s1 = claimed(101, localIso(2026, 5, 18, 10))
    const s2 = claimed(102, localIso(2026, 5, 19, 10), { outcome: 'loss' })
    const guest = makeLocalSession(makeSession({ clientId: uuid(103), endedAt: localIso(2026, 5, 20, 10) }), null)
    const other = makeLocalSession(makeSession({ clientId: uuid(104), endedAt: localIso(2026, 5, 20, 11) }), USER_B)
    seedLocalSessions([s2, s1, guest, other])

    const cloud = createFakeCloud({
      baseline: { '2048': { max: { best: 1024 }, min: {}, sum: { hist_len: 3 } } },
      sessions: [s1],
    })

    const outcome = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW })

    expect(outcome.status).toBe('synced')
    expect(outcome.pushed).toBe(1)
    expect(outcome.pending).toBe(0)
    expect(outcome.message).toBe('Synced 1 session to your account.')
    expect(outcome.at).toBe(NOW().toISOString())

    expect(cloud.calls.fetch).toBe(1)
    expect(cloud.calls.pushSessions).toHaveLength(1)
    expect(cloud.calls.pushSessions[0]!.map((s) => s.clientId)).toEqual([uuid(102)])
    expect(sessionIds(cloud.state.sessions)).toEqual(sessionIds([s1, s2]))

    const cache = readAccountCache(USER_A)!
    expect(cache.fetchedAt).toBe(NOW().toISOString())
    expect(cache.baseline).toEqual(cloud.state.baseline)
    expect(sessionIds(cache.sessions)).toEqual(sessionIds([s1, s2]))
    expect(cache.settings).toEqual({ sync_enabled: true })
    // Achievements are evaluated over the merged records and uploaded once.
    expect(cache.achievements.map((a) => a.achievementId)).toEqual(['first_steps'])
    expect(cloud.calls.pushAchievements).toHaveLength(1)
    expect(cloud.calls.pushAchievements[0]).toEqual([
      { achievementId: 'first_steps', progress: { current: 1, target: 1 } },
    ])
    expect(cloud.state.achievements.map((a) => a.achievementId)).toEqual(['first_steps'])
  })

  it('is idempotent: a second sync pushes nothing and uploads no duplicate achievements', async () => {
    const s1 = claimed(111, localIso(2026, 5, 18, 10))
    seedLocalSessions([s1])
    const cloud = createFakeCloud()

    await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW })
    expect(cloud.calls.pushSessions).toHaveLength(1)
    expect(cloud.calls.pushAchievements).toHaveLength(1)

    const second = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW })

    expect(second.status).toBe('synced')
    expect(second.pushed).toBe(0)
    expect(second.pending).toBe(0)
    expect(second.message).toBe('Your account progress is up to date.')
    expect(cloud.calls.pushSessions).toHaveLength(1)
    expect(cloud.calls.pushAchievements).toHaveLength(1)
    expect(cloud.state.sessions).toHaveLength(1)
    expect(cloud.state.achievements).toHaveLength(1)
    expect(readAccountCache(USER_A)?.sessions).toHaveLength(1)
  })

  it('never uploads guest or other-account sessions', async () => {
    const guest = makeLocalSession(makeSession({ clientId: uuid(121), endedAt: localIso(2026, 5, 20, 10) }), null)
    const other = makeLocalSession(makeSession({ clientId: uuid(122), endedAt: localIso(2026, 5, 20, 10) }), USER_B)
    seedLocalSessions([guest, other])
    const cloud = createFakeCloud()

    const outcome = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW })
    expect(outcome.status).toBe('synced')
    expect(outcome.pushed).toBe(0)
    expect(cloud.calls.pushSessions).toHaveLength(0)
    expect(cloud.state.sessions).toHaveLength(0)
    expect(cloud.state.achievements).toHaveLength(0)
    // The empty pulled copy is cached so the account still shows as synced.
    expect(readAccountCache(USER_A)).toMatchObject({ baseline: {}, sessions: [], achievements: [] })
  })

  it('returns auth_required for an invalid user id without touching the adapter', async () => {
    const cloud = createFakeCloud()
    const outcome = await syncAccount('not-a-uuid', { adapter: cloud.adapter, now: NOW })
    expect(outcome.status).toBe('auth_required')
    expect(outcome.message).toBe('Sign in to sync your progress.')
    expect(cloud.calls.fetch).toBe(0)
  })
})

describe('failed and paused syncs keep local data recoverable', () => {
  it('stays offline without calling the network when navigator reports offline', async () => {
    seedLocalSessions([claimed(201, localIso(2026, 5, 20, 9)), claimed(202, localIso(2026, 5, 20, 10))])
    const cloud = createFakeCloud()
    const before = { ...emptyCache(NOW()), sessions: [makeSession({ clientId: uuid(201) })] }
    writeAccountCache(USER_A, before)

    const outcome = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW, online: () => false })

    expect(outcome.status).toBe('offline')
    expect(outcome.pushed).toBe(0)
    expect(outcome.pending).toBe(1)
    expect(outcome.message).toMatch(/appear to be offline\. 1 session is saved on this device/)
    expect(cloud.calls.fetch).toBe(0)
    expect(readAccountCache(USER_A)).toEqual(before)

    browser.storage.setItem('voidlab:stats:sessions', '[]')
    const idle = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW, online: () => false })
    expect(idle.message).toBe('You appear to be offline. Cloud sync will resume when you reconnect.')
  })

  it('classifies a failed pull as offline, error, or auth_required and preserves the existing cache', async () => {
    seedLocalSessions([claimed(211, localIso(2026, 5, 20, 9)), claimed(212, localIso(2026, 5, 20, 10))])
    const existing = { ...emptyCache(NOW()), sessions: [makeSession({ clientId: uuid(211) })] }
    writeAccountCache(USER_A, existing)

    const cloud = createFakeCloud()
    cloud.failures.fetch = new TypeError('Failed to fetch')
    const offline = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW })
    expect(offline.status).toBe('offline')
    expect(offline.pending).toBe(1)
    expect(offline.message).toMatch(/appear to be offline\. 1 session is saved on this device/)
    expect(readAccountCache(USER_A)).toEqual(existing)

    cloud.failures.fetch = { message: 'unexpected server failure' }
    const errored = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW })
    expect(errored.status).toBe('error')
    expect(errored.pending).toBe(1)
    expect(errored.pushed).toBe(0)
    expect(errored.message).toBe('Sync could not finish. 1 session is kept on this device and will retry.')
    expect(readAccountCache(USER_A)).toEqual(existing)

    cloud.failures.fetch = { message: 'JWT expired' }
    const expired = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW })
    expect(expired.status).toBe('auth_required')
    expect(expired.message).toBe('Your session expired. Sign in again to keep syncing.')
    expect(expired.pending).toBe(1)
    expect(readAccountCache(USER_A)).toEqual(existing)

    cloud.failures.fetch = null
    const recovered = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW })
    expect(recovered.status).toBe('synced')
    // The cloud copy was never reached before, so both claimed sessions are pushed now.
    expect(recovered.pushed).toBe(2)
    expect(sessionIds(readAccountCache(USER_A)!.sessions)).toEqual(
      sessionIds([makeSession({ clientId: uuid(211) }), makeSession({ clientId: uuid(212) })]),
    )
  })

  it('reports failed syncs with no cached copy and no pending work', async () => {
    const cloud = createFakeCloud()
    cloud.failures.fetch = { message: 'boom' }
    const outcome = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW })
    expect(outcome.status).toBe('error')
    expect(outcome.message).toBe('Cloud sync failed. Your progress is still saved on this device.')
    expect(outcome.pending).toBe(0)
    expect(readAccountCache(USER_A)).toBeNull()
  })

  it('pauses pushing when the account has sync disabled, while still caching the cloud copy', async () => {
    seedLocalSessions([claimed(221, localIso(2026, 5, 20, 9)), claimed(222, localIso(2026, 5, 20, 10))])
    const cloud = createFakeCloud({
      settings: { sync_enabled: false },
      sessions: [makeSession({ clientId: uuid(222) })],
    })

    const outcome = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW })
    expect(outcome.status).toBe('paused')
    expect(outcome.pushed).toBe(0)
    expect(outcome.pending).toBe(1)
    expect(outcome.message).toBe('Cloud sync is paused for this account. Progress stays on this device.')
    expect(cloud.calls.pushSessions).toHaveLength(0)
    expect(cloud.calls.pushAchievements).toHaveLength(0)
    const cache = readAccountCache(USER_A)!
    expect(cache.settings).toEqual({ sync_enabled: false })
    expect(cache.sessions.map((s) => s.clientId)).toEqual([uuid(222)])
    expect(cache.fetchedAt).toBe(NOW().toISOString())
  })

  it('pushes in chunks of 100 ordered by endedAt', async () => {
    const base = new Date(2026, 4, 1, 8, 0, 0).getTime()
    const local: LocalGameSession[] = []
    for (let i = 0; i < 250; i += 1) {
      local.push(claimed(3000 + i, new Date(base + i * 60_000).toISOString()))
    }
    seedLocalSessions(local)
    const cloud = createFakeCloud()

    const outcome = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW })
    expect(outcome.status).toBe('synced')
    expect(outcome.pushed).toBe(250)
    expect(outcome.pending).toBe(0)
    expect(cloud.calls.pushSessions.map((chunk) => chunk.length)).toEqual([100, 100, 50])
    expect(cloud.calls.pushSessions[0]![0]!.clientId).toBe(uuid(3000))
    expect(cloud.calls.pushSessions[0]![99]!.clientId).toBe(uuid(3099))
    expect(cloud.calls.pushSessions[2]![49]!.clientId).toBe(uuid(3249))
    expect(cloud.state.sessions).toHaveLength(250)
    expect(readAccountCache(USER_A)!.sessions).toHaveLength(250)
  })

  it('keeps already-pushed chunks on a later chunk failure and retries only the remainder', async () => {
    const base = new Date(2026, 4, 1, 8, 0, 0).getTime()
    const local: LocalGameSession[] = []
    for (let i = 0; i < 150; i += 1) {
      local.push(claimed(4000 + i, new Date(base + i * 60_000).toISOString()))
    }
    seedLocalSessions(local)
    const cloud = createFakeCloud()
    cloud.failures.pushSessions = (_sessions, callIndex) =>
      callIndex === 2 ? { message: 'temporary outage' } : null

    const first = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW })
    expect(first.status).toBe('error')
    expect(first.pushed).toBe(100)
    expect(first.pending).toBe(50)
    expect(first.message).toBe('Sync could not finish. 50 sessions are kept on this device and will retry.')
    expect(cloud.calls.pushSessions.map((chunk) => chunk.length)).toEqual([100, 50])
    expect(cloud.state.sessions).toHaveLength(100)
    const partial = readAccountCache(USER_A)!
    expect(partial.sessions).toHaveLength(100)
    // Achievements are not evaluated until every chunk is pushed.
    expect(partial.achievements).toHaveLength(0)

    cloud.failures.pushSessions = null
    const retry = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW })
    expect(retry.status).toBe('synced')
    expect(retry.pushed).toBe(50)
    expect(retry.pending).toBe(0)
    expect(cloud.calls.pushSessions.map((chunk) => chunk.length)).toEqual([100, 50, 50])
    expect(cloud.calls.pushSessions[2]![0]!.clientId).toBe(uuid(4100))
    expect(cloud.state.sessions).toHaveLength(150)
    expect(new Set(cloud.state.sessions.map((s) => s.clientId)).size).toBe(150)
    expect(readAccountCache(USER_A)!.sessions).toHaveLength(150)
    expect(readAccountCache(USER_A)!.achievements.map((a) => a.achievementId)).toContain('first_steps')
  })

  it('stops retrying immediately when a chunk fails with an expired session', async () => {
    const base = new Date(2026, 4, 1, 8, 0, 0).getTime()
    const local: LocalGameSession[] = []
    for (let i = 0; i < 150; i += 1) {
      local.push(claimed(4500 + i, new Date(base + i * 60_000).toISOString()))
    }
    seedLocalSessions(local)
    const cloud = createFakeCloud()
    cloud.failures.pushSessions = (_sessions, callIndex) =>
      callIndex === 2 ? { message: 'not_authenticated' } : null

    const outcome = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW })
    expect(outcome.status).toBe('auth_required')
    expect(outcome.pushed).toBe(100)
    expect(outcome.pending).toBe(50)
    expect(outcome.message).toBe('Your session expired. Sign in again to keep syncing.')
  })

  it('retries achievement upload after a failed upload without losing synced progress', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    seedLocalSessions([claimed(501, localIso(2026, 5, 20, 9))])
    const cloud = createFakeCloud()
    cloud.failures.pushAchievements = { message: 'temporary achievement outage' }

    const first = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW })
    expect(first.status).toBe('synced')
    expect(first.pushed).toBe(1)
    expect(cloud.state.sessions).toHaveLength(1)
    expect(cloud.state.achievements).toHaveLength(0)
    expect(readAccountCache(USER_A)!.achievements.map((a) => a.achievementId)).toEqual(['first_steps'])
    expect(console.warn).toHaveBeenCalledTimes(1)

    cloud.failures.pushAchievements = null
    const second = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW })
    expect(second.status).toBe('synced')
    expect(second.pushed).toBe(0)
    expect(cloud.calls.pushAchievements).toHaveLength(2)
    expect(cloud.calls.pushAchievements[1]).toEqual(cloud.calls.pushAchievements[0])
    expect(cloud.state.achievements.map((a) => a.achievementId)).toEqual(['first_steps'])
    expect(readAccountCache(USER_A)!.achievements[0]!.unlockedAt).toBeTruthy()

    const third = await syncAccount(USER_A, { adapter: cloud.adapter, now: NOW })
    expect(third.status).toBe('synced')
    expect(cloud.calls.pushAchievements).toHaveLength(2)
  })
})

describe('updateSyncEnabled (cloud sync toggle)', () => {
  it('refuses changes while offline and does not call the adapter', async () => {
    const cloud = createFakeCloud()
    const result = await updateSyncEnabled(USER_A, false, { adapter: cloud.adapter, online: () => false })
    expect(result).toEqual({ ok: false, message: 'You are offline. Reconnect to change cloud sync settings.' })
    expect(cloud.calls.updateSettings).toHaveLength(0)
  })

  it('persists the setting in the cloud and mirrors it in the cache without losing cached data', async () => {
    const cache = {
      ...emptyCache(NOW()),
      baseline: { wordle: { max: { 'daily.best': 3 }, min: {}, sum: { 'daily.played': 5 } } },
      sessions: [makeSession({ clientId: uuid(601) })],
    }
    writeAccountCache(USER_A, cache)
    const cloud = createFakeCloud()

    const off = await updateSyncEnabled(USER_A, false, { adapter: cloud.adapter, now: NOW })
    expect(off).toEqual({
      ok: true,
      message: 'Cloud sync paused. Progress stays on this device until you turn it back on.',
      settings: { sync_enabled: false },
    })
    expect(cloud.calls.updateSettings).toEqual([{ sync_enabled: false }])
    expect(cloud.state.settings).toEqual({ sync_enabled: false })
    expect(readAccountCache(USER_A)).toEqual({ ...cache, settings: { sync_enabled: false } })

    const on = await updateSyncEnabled(USER_A, true, { adapter: cloud.adapter, now: NOW })
    expect(on.ok).toBe(true)
    expect(on.message).toBe('Cloud sync enabled. Pending progress will sync now.')
    expect(cloud.calls.updateSettings).toEqual([{ sync_enabled: false }, { sync_enabled: true }])
    expect(readAccountCache(USER_A)).toEqual({ ...cache, settings: { sync_enabled: true } })
  })

  it('creates a cache entry when none exists yet', async () => {
    const cloud = createFakeCloud()
    const result = await updateSyncEnabled(USER_A, false, { adapter: cloud.adapter, now: NOW })
    expect(result.ok).toBe(true)
    expect(readAccountCache(USER_A)).toMatchObject({ settings: { sync_enabled: false }, sessions: [], baseline: {} })
  })

  it('explains auth and generic failures without changing the cache', async () => {
    const cache = { ...emptyCache(NOW()), settings: { sync_enabled: true } }
    writeAccountCache(USER_A, cache)
    const cloud = createFakeCloud()

    cloud.failures.updateSettings = { message: 'JWT expired' }
    const auth = await updateSyncEnabled(USER_A, false, { adapter: cloud.adapter, now: NOW })
    expect(auth).toEqual({
      ok: false,
      message: 'Your session expired. Sign in again to change sync settings.',
    })

    cloud.failures.updateSettings = { message: 'bad gateway' }
    const generic = await updateSyncEnabled(USER_A, false, { adapter: cloud.adapter, now: NOW })
    expect(generic).toEqual({
      ok: false,
      message: 'Could not save the sync setting. Check your connection and try again.',
    })

    const throwing = {
      ...cloud.adapter,
      updateSettings: async () => {
        throw new Error('socket hang up')
      },
    }
    const thrown = await updateSyncEnabled(USER_A, false, { adapter: throwing, now: NOW })
    expect(thrown.ok).toBe(false)
    expect(readAccountCache(USER_A)).toEqual(cache)
  })
})
