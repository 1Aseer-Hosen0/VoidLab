import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  confirmMigration,
  getRuntimeSnapshot,
  bootstrapStats,
  recordGameResult,
  requestSync,
  resetRuntimeForTests,
  retryMigration,
  subscribeRuntime,
  syncRuntimeAuth,
  toggleCloudSync,
} from '@/lib/stats/runtime'
import { getActiveUserId } from '@/lib/stats/service'
import {
  STATS_KEYS,
  clearAccountCache,
  readAccountCache,
  readDeviceOwner,
  readFrozenBaseline,
  readImportState,
  readLocalSessions,
  writeFrozenBaseline,
} from '@/lib/stats/store'
import type { LocalGameSession } from '@/lib/stats/types'
import {
  USER_A,
  USER_B,
  createFakeSupabase,
  installBrowserHelper,
  localIso,
  makeFrozenBaseline,
  makeLocalSession,
  makeSession,
  sleep,
  uuid,
  waitFor,
  type BrowserHandle,
} from './helpers/harness'

const hoisted = vi.hoisted(() => ({ client: null as unknown }))

vi.mock('@/lib/supabase/client', () => ({
  getSupabaseBrowserClient: () => hoisted.client,
}))

let browser: BrowserHandle

beforeEach(() => {
  browser = installBrowserHelper()
  resetRuntimeForTests()
  hoisted.client = null
})

afterEach(() => {
  resetRuntimeForTests()
  hoisted.client = null
  browser.restore()
  vi.restoreAllMocks()
})

const AUTH = { configured: true, loading: false } as const
const GUEST = { ...AUTH, userId: null } as const

function signIn(userId: string): void {
  syncRuntimeAuth({ ...AUTH, userId })
}

function seedBaseline(games = makeFrozenBaseline().games) {
  const baseline = makeFrozenBaseline({ games })
  writeFrozenBaseline(baseline)
  return baseline
}

function seedLocalSessions(sessions: LocalGameSession[]): void {
  browser.storage.setItem(STATS_KEYS.sessions, JSON.stringify(sessions))
}

function claimedSession(n: number, userId: string, overrides: Parameters<typeof makeSession>[0] = {}): LocalGameSession {
  return makeLocalSession(
    makeSession({ clientId: uuid(n), endedAt: localIso(2026, 5, 20, 10), ...overrides }),
    userId,
  )
}

describe('runtime in guest mode', () => {
  it('records results locally without auth, baseline writes, or sync work', async () => {
    hoisted.client = createFakeSupabase(USER_A).client
    seedBaseline({})

    syncRuntimeAuth(GUEST)
    expect(getRuntimeSnapshot().migration.phase).toBe('idle')
    expect(getRuntimeSnapshot().sync.phase).toBe('idle')
    expect(getActiveUserId()).toBeNull()

    const result = recordGameResult({
      gameId: 'wordle',
      outcome: 'win',
      mode: 'daily',
      endedAt: new Date('2026-05-20T10:00:00.000Z'),
      details: { tries: 3 },
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.session.claimedBy).toBeNull()

    const sessions = readLocalSessions()
    expect(sessions).toHaveLength(1)
    expect(sessions[0]!.claimedBy).toBeNull()
    // Still no runtime work was triggered for a guest.
    await sleep(30)
    expect(getRuntimeSnapshot().migration.phase).toBe('idle')
    expect(getRuntimeSnapshot().sync.phase).toBe('idle')
  })

  it('reports guest-friendly messages for account-only controls', async () => {
    expect(await toggleCloudSync(true)).toEqual({ ok: false, message: 'Sign in to change cloud sync settings.' })
    await expect(confirmMigration()).resolves.toBeUndefined()
    await expect(retryMigration()).resolves.toBeUndefined()
    await expect(requestSync('manual')).resolves.toBeUndefined()
    expect(getRuntimeSnapshot().migration.phase).toBe('idle')
  })

  it('reports not configured when an account is signed in but Supabase is unavailable', async () => {
    hoisted.client = null
    signIn(USER_A)
    expect(getRuntimeSnapshot().migration.phase).toBe('complete')
    expect(getRuntimeSnapshot().sync.phase).toBe('idle')
    expect(await toggleCloudSync(true)).toEqual({
      ok: false,
      message: 'Cloud sync is not configured on this deployment.',
    })
  })
})

describe('runtime account lifecycle', () => {
  it('auto-imports guest progress for the first account, syncs, and uploads later rounds', async () => {
    const baseline = seedBaseline()
    seedLocalSessions([
      makeLocalSession(
        makeSession({ clientId: uuid(1001), gameId: 'wordle', endedAt: localIso(2026, 5, 19, 9) }),
        null,
      ),
    ])
    const server = createFakeSupabase(USER_A)
    hoisted.client = server.client

    let notifications = 0
    const unsubscribe = subscribeRuntime(() => {
      notifications += 1
    })

    signIn(USER_A)

    await waitFor(
      () => {
        const snap = getRuntimeSnapshot()
        return snap.migration.phase === 'complete' && snap.sync.phase === 'synced' && !snap.sync.busy
      },
      { timeout: 4000, label: 'first account migration and sync' },
    )

    const snap = getRuntimeSnapshot()
    expect(getActiveUserId()).toBe(USER_A)
    expect(readDeviceOwner()).toBe(USER_A)
    expect(snap.migration).toMatchObject({
      phase: 'complete',
      baselineGames: 2,
      unclaimedSessions: 0,
      needsConfirm: false,
      retryable: false,
      busy: false,
    })
    expect(snap.migration.message).toMatch(/saved to your account/)
    expect(snap.sync).toMatchObject({ phase: 'synced', pending: 0, syncEnabled: true, busy: false })
    expect(snap.sync.lastSyncedAt).toBeTruthy()
    expect(notifications).toBeGreaterThan(0)

    // Exactly one import receipt for the device; baseline and session claimed.
    expect(server.legacyImports).toHaveLength(1)
    expect(server.legacyImports[0]).toMatchObject({
      user_id: USER_A,
      device_id: baseline.deviceId,
      baseline_id: baseline.baselineId,
    })
    expect(server.gameProgress.find((r) => r.game_id === 'wordle')?.baseline.sum['daily.played']).toBe(7)
    expect(readImportState(USER_A)).toMatchObject({ status: 'complete', baselineId: baseline.baselineId })
    expect(readImportState(USER_A)?.verifiedAt).toBeTruthy()
    expect(readFrozenBaseline()).toEqual(baseline)
    expect(readLocalSessions()[0]!.claimedBy).toBe(USER_A)

    // The claimed guest session was pushed and cached.
    expect(server.gameSessions.map((s) => s.client_id)).toEqual([uuid(1001)])
    const cache = readAccountCache(USER_A)
    expect(cache?.sessions.map((s) => s.clientId)).toEqual([uuid(1001)])
    expect(cache?.baseline.wordle?.sum['daily.played']).toBe(7)
    expect(cache?.achievements.map((a) => a.achievementId)).toEqual(['first_steps', 'merge_2048'])

    // Recording a new round as the signed-in user schedules and completes a sync.
    const recorded = recordGameResult({
      gameId: '2048',
      outcome: 'score',
      mode: 'endless',
      score: 512,
      durationMs: 90_000,
      details: { moves: 140 },
    })
    expect(recorded.ok && recorded.session.claimedBy).toBe(USER_A)

    await waitFor(() => server.gameSessions.length === 2 && getRuntimeSnapshot().sync.pending === 0, {
      timeout: 4000,
      label: 'debounced sync after recording a result',
    })
    const after = getRuntimeSnapshot()
    expect(after.sync.phase).toBe('synced')
    expect(after.sync.pending).toBe(0)
    expect(readAccountCache(USER_A)?.sessions).toHaveLength(2)
    expect(server.legacyImports).toHaveLength(1)
    unsubscribe()
  })

  it('requires confirmation before a second account links the same guest progress', async () => {
    const baseline = seedBaseline()
    seedLocalSessions([
      makeLocalSession(
        makeSession({ clientId: uuid(1101), gameId: 'wordle', endedAt: localIso(2026, 5, 19, 9) }),
        null,
      ),
    ])
    const server = createFakeSupabase(USER_A)
    hoisted.client = server.client

    signIn(USER_A)
    await waitFor(
      () => getRuntimeSnapshot().migration.phase === 'complete' && getRuntimeSnapshot().sync.phase === 'synced',
      { timeout: 4000, label: 'account A migration' },
    )

    // Account B signs in on the same browser.
    server.userId = USER_B
    signIn(USER_B)

    await waitFor(() => getRuntimeSnapshot().migration.phase === 'confirm', {
      timeout: 2000,
      label: 'confirmation prompt for account B',
    })
    const confirmSnap = getRuntimeSnapshot().migration
    expect(confirmSnap).toMatchObject({ phase: 'confirm', needsConfirm: true, retryable: false })
    expect(confirmSnap.message).toMatch(/linked to another account/)
    expect(readDeviceOwner()).toBe(USER_A)

    // Nothing is imported for B until it explicitly confirms, even after the
    // automatic sync for B has settled.
    await waitFor(() => !getRuntimeSnapshot().sync.busy, { timeout: 2000, label: 'account B sync settles' })
    await sleep(30)
    expect(server.legacyImports.filter((r) => r.user_id === USER_B)).toHaveLength(0)
    expect(readImportState(USER_B)).toBeNull()
    expect(getRuntimeSnapshot().migration.phase).toBe('confirm')

    await confirmMigration()

    await waitFor(() => getRuntimeSnapshot().migration.phase === 'complete', {
      timeout: 4000,
      label: 'account B migration after confirmation',
    })
    expect(getRuntimeSnapshot().migration).toMatchObject({ phase: 'complete', needsConfirm: false, retryable: false })
    const receiptsB = server.legacyImports.filter((r) => r.user_id === USER_B)
    expect(receiptsB).toHaveLength(1)
    expect(receiptsB[0]).toMatchObject({ device_id: baseline.deviceId, baseline_id: baseline.baselineId })
    expect(readImportState(USER_B)).toMatchObject({ status: 'complete', baselineId: baseline.baselineId })
    // The original owner is not overwritten.
    expect(readDeviceOwner()).toBe(USER_A)
    // Account B has no claimed local sessions (they belong to A), so nothing extra was uploaded.
    expect(server.gameSessions.filter((s) => s.user_id === USER_B)).toHaveLength(0)

    // Confirming again is a no-op: no extra RPC, snapshot stays complete.
    const rpcCountBefore = server.calls.rpc.length
    await confirmMigration()
    expect(server.calls.rpc.length).toBe(rpcCountBefore)
    expect(server.legacyImports.filter((r) => r.user_id === USER_B)).toHaveLength(1)
    expect(getRuntimeSnapshot().migration.phase).toBe('complete')
  })

  it('keeps a failed import pending and completes it when retried', async () => {
    const baseline = seedBaseline()
    seedLocalSessions([
      makeLocalSession(
        makeSession({ clientId: uuid(1201), gameId: 'wordle', endedAt: localIso(2026, 5, 19, 9) }),
        null,
      ),
    ])
    const server = createFakeSupabase(USER_A)
    server.networkDown = true
    hoisted.client = server.client

    signIn(USER_A)

    await waitFor(() => getRuntimeSnapshot().migration.phase === 'pending' && !getRuntimeSnapshot().migration.busy, {
      timeout: 3000,
      label: 'pending migration after network failure',
    })
    const pending = getRuntimeSnapshot().migration
    expect(pending).toMatchObject({ phase: 'pending', retryable: true, needsConfirm: false, unclaimedSessions: 1 })
    expect(pending.message).toMatch(/still saved on this device/)
    expect(readDeviceOwner()).toBe(USER_A)
    expect(readImportState(USER_A)?.status).toBe('pending')
    expect(readLocalSessions()[0]!.claimedBy).toBeNull()
    expect(server.legacyImports).toHaveLength(0)

    // Session expiry is still retryable.
    server.networkDown = false
    server.rpcError = { code: '42501', message: 'not_authenticated' }
    await retryMigration()
    expect(getRuntimeSnapshot().migration.phase).toBe('pending')
    expect(getRuntimeSnapshot().migration.retryable).toBe(true)
    expect(readLocalSessions()[0]!.claimedBy).toBeNull()

    server.rpcError = null
    await retryMigration()

    await waitFor(() => getRuntimeSnapshot().sync.phase === 'synced', {
      timeout: 4000,
      label: 'sync after migration retry',
    })
    const done = getRuntimeSnapshot().migration
    expect(done).toMatchObject({ phase: 'complete', retryable: false, busy: false, unclaimedSessions: 0 })
    expect(server.legacyImports).toHaveLength(1)
    expect(server.legacyImports[0]).toMatchObject({
      user_id: USER_A,
      device_id: baseline.deviceId,
      baseline_id: baseline.baselineId,
    })
    expect(server.calls.rpc[server.calls.rpc.length - 1]!.args.p_baseline_id).toBe(baseline.baselineId)
    expect(readImportState(USER_A)).toMatchObject({ status: 'complete', baselineId: baseline.baselineId })
    expect(readFrozenBaseline()).toEqual(baseline)
    expect(readLocalSessions()[0]!.claimedBy).toBe(USER_A)
    expect(server.gameSessions.map((s) => s.client_id)).toEqual([uuid(1201)])
  })

  it('keeps a permanent import failure non-retryable and leaves data unclaimed', async () => {
    seedBaseline()
    seedLocalSessions([makeLocalSession(makeSession({ clientId: uuid(1251) }), null)])
    const server = createFakeSupabase(USER_A)
    server.rpcError = { code: 'VL002', message: 'baseline_mismatch' }
    hoisted.client = server.client

    signIn(USER_A)
    await waitFor(() => getRuntimeSnapshot().migration.phase === 'failed', {
      timeout: 3000,
      label: 'permanent migration failure',
    })
    expect(getRuntimeSnapshot().migration).toMatchObject({ phase: 'failed', retryable: false, unclaimedSessions: 1 })
    expect(getRuntimeSnapshot().migration.message).toMatch(/different snapshot/i)
    expect(readImportState(USER_A)?.status).toBe('failed')
    expect(readLocalSessions()[0]!.claimedBy).toBeNull()
    // No sync is requested while migration is failed.
    await sleep(30)
    expect(getRuntimeSnapshot().sync.phase).toBe('idle')
  })

  it('completes a baseline-free guest-to-account handoff directly to sync', async () => {
    // No legacy saves at all: visiting as a guest captures an empty baseline.
    hoisted.client = null
    bootstrapStats()
    syncRuntimeAuth(GUEST)
    const guestPlay = recordGameResult({ gameId: 'sudoku', outcome: 'win', mode: 'daily', durationMs: 30_000 })
    expect(guestPlay.ok && guestPlay.session.claimedBy).toBeNull()

    const server = createFakeSupabase(USER_A)
    hoisted.client = server.client
    signIn(USER_A)

    await waitFor(() => getRuntimeSnapshot().migration.phase === 'complete' && getRuntimeSnapshot().sync.phase === 'synced', {
      timeout: 4000,
      label: 'empty-baseline handoff',
    })
    // No RPC is needed for an empty legacy baseline, but the guest session is claimed and uploaded.
    expect(server.calls.rpc).toHaveLength(0)
    expect(readImportState(USER_A)?.status).toBe('complete')
    expect(readLocalSessions()[0]!.claimedBy).toBe(USER_A)
    expect(server.gameSessions.map((s) => s.client_id)).toEqual([guestPlay.ok ? guestPlay.session.clientId : ''])
    expect(readAccountCache(USER_A)?.sessions).toHaveLength(1)
  })

  it('ignores a stale migration that finishes after the signed-in account changed', async () => {
    seedBaseline()
    seedLocalSessions([makeLocalSession(makeSession({ clientId: uuid(1301) }), null)])
    const server = createFakeSupabase(USER_A)
    let release!: () => void
    server.rpcGate = new Promise<void>((resolve) => {
      release = resolve
    })
    hoisted.client = server.client

    signIn(USER_A)
    await waitFor(
      () => getRuntimeSnapshot().migration.phase === 'importing' && server.calls.rpc.length === 1,
      { timeout: 2000, label: 'account A import in flight' },
    )

    // Account B takes over before A's RPC resolves.
    signIn(USER_B)
    await waitFor(
      () =>
        getRuntimeSnapshot().migration.phase === 'confirm' &&
        getRuntimeSnapshot().migration.needsConfirm &&
        !getRuntimeSnapshot().sync.busy,
      { timeout: 2000, label: 'account B confirmation while A is in flight' },
    )
    expect(getActiveUserId()).toBe(USER_B)

    release()
    await waitFor(() => server.legacyImports.length === 1, { timeout: 2000, label: 'stale RPC settles' })
    await sleep(30)

    // A's late result is discarded and cannot patch B's snapshot.
    const snap = getRuntimeSnapshot()
    expect(snap.migration.phase).toBe('confirm')
    expect(snap.migration.needsConfirm).toBe(true)
    expect(snap.migration.message).toMatch(/another account/)
    expect(snap.sync.busy).toBe(false)
    expect(getActiveUserId()).toBe(USER_B)
    expect(readDeviceOwner()).toBe(USER_A)
    expect(server.legacyImports[0]!.user_id).toBe(USER_A)
  })

  it('resets runtime state on sign-out and keeps cached data isolated until cleared', async () => {
    const server = createFakeSupabase(USER_A)
    hoisted.client = server.client

    // No legacy saves: account starts empty, records one round, and syncs it.
    signIn(USER_A)
    await waitFor(() => getRuntimeSnapshot().migration.phase === 'complete' && getRuntimeSnapshot().sync.phase === 'synced', {
      timeout: 3000,
      label: 'empty account initial sync',
    })
    const played = recordGameResult({
      gameId: 'wordle',
      outcome: 'win',
      mode: 'daily',
      endedAt: new Date('2026-05-20T10:00:00.000Z'),
      details: { tries: 3 },
    })
    expect(played.ok).toBe(true)
    await waitFor(
      () => server.gameSessions.length === 1 && getRuntimeSnapshot().sync.pending === 0 && getRuntimeSnapshot().sync.phase === 'synced',
      { timeout: 4000, label: 'session uploaded before sign-out' },
    )
    expect(readAccountCache(USER_A)?.sessions).toHaveLength(1)

    // AuthProvider clears the cloud cache on sign-out; the runtime sees user = null.
    clearAccountCache(USER_A)
    syncRuntimeAuth(GUEST)

    expect(getRuntimeSnapshot()).toMatchObject({
      toggleBusy: false,
      migration: { phase: 'idle', message: '', baselineGames: 0, unclaimedSessions: 0 },
      sync: { phase: 'idle', message: '', pending: 0, busy: false, lastSyncedAt: null },
    })
    expect(getActiveUserId()).toBeNull()
    expect(readAccountCache(USER_A)).toBeNull()
    // Local records survive logout, still owned by A (never visible to guests or B).
    const local = readLocalSessions()
    expect(local).toHaveLength(1)
    expect(local[0]!.claimedBy).toBe(USER_A)
  })
})

describe('runtime sync status and recovery', () => {
  it('marks sync offline and resumes on the browser online event', async () => {
    seedLocalSessions([claimedSession(2001, USER_A)])
    const server = createFakeSupabase(USER_A)
    server.networkDown = true
    hoisted.client = server.client

    signIn(USER_A)
    await waitFor(() => getRuntimeSnapshot().sync.phase === 'offline' && !getRuntimeSnapshot().sync.busy, {
      timeout: 3000,
      label: 'offline sync state',
    })
    expect(getRuntimeSnapshot().migration.phase).toBe('complete')
    expect(getRuntimeSnapshot().sync).toMatchObject({ phase: 'offline', pending: 1, busy: false, syncEnabled: true })
    expect(getRuntimeSnapshot().sync.message).toMatch(/1 session is saved on this device/)
    expect(server.gameSessions).toHaveLength(0)
    expect(readAccountCache(USER_A)).toBeNull()

    server.networkDown = false
    ;(browser.window as { dispatchEvent: (event: { type: string }) => boolean }).dispatchEvent({ type: 'online' })

    await waitFor(() => getRuntimeSnapshot().sync.phase === 'synced' && !getRuntimeSnapshot().sync.busy, {
      timeout: 3000,
      label: 'sync after online event',
    })
    expect(getRuntimeSnapshot().sync.pending).toBe(0)
    expect(getRuntimeSnapshot().sync.lastSyncedAt).toBeTruthy()
    expect(server.gameSessions.map((s) => s.client_id)).toEqual([uuid(2001)])
    expect(readAccountCache(USER_A)?.sessions).toHaveLength(1)
  })

  it('surfaces an expired session as auth_required and recovers after manual sync', async () => {
    seedLocalSessions([claimedSession(2101, USER_A)])
    const server = createFakeSupabase(USER_A)
    server.sessionsReadError = { message: 'JWT expired' }
    hoisted.client = server.client

    signIn(USER_A)
    await waitFor(() => getRuntimeSnapshot().sync.phase === 'auth_required' && !getRuntimeSnapshot().sync.busy, {
      timeout: 3000,
      label: 'auth_required sync state',
    })
    expect(getRuntimeSnapshot().sync).toMatchObject({ phase: 'auth_required', pending: 1 })
    expect(getRuntimeSnapshot().sync.message).toBe('Your session expired. Sign in again to keep syncing.')

    // A manual retry while the session is still invalid stays auth_required.
    await requestSync('manual')
    expect(getRuntimeSnapshot().sync.phase).toBe('auth_required')
    expect(getRuntimeSnapshot().sync.pending).toBe(1)
    expect(server.gameSessions).toHaveLength(0)

    server.sessionsReadError = null
    await requestSync('manual')
    const snap = getRuntimeSnapshot().sync
    expect(snap.phase).toBe('synced')
    expect(snap.pending).toBe(0)
    expect(server.gameSessions.map((s) => s.client_id)).toEqual([uuid(2101)])
  })

  it('reports generic sync errors with the pending count and recovers on retry', async () => {
    seedLocalSessions([claimedSession(2201, USER_A), claimedSession(2202, USER_A)])
    const server = createFakeSupabase(USER_A)
    server.progressReadError = { message: 'upstream database exploded' }
    hoisted.client = server.client

    signIn(USER_A)
    await waitFor(() => getRuntimeSnapshot().sync.phase === 'error' && !getRuntimeSnapshot().sync.busy, {
      timeout: 3000,
      label: 'error sync state',
    })
    expect(getRuntimeSnapshot().sync).toMatchObject({ phase: 'error', pending: 2, busy: false })
    expect(getRuntimeSnapshot().sync.message).toBe(
      'Sync could not finish. 2 sessions are kept on this device and will retry.',
    )
    expect(readAccountCache(USER_A)).toBeNull()

    server.progressReadError = null
    await requestSync('manual')
    expect(getRuntimeSnapshot().sync).toMatchObject({ phase: 'synced', pending: 0, busy: false })
    expect(server.gameSessions).toHaveLength(2)
    expect(readAccountCache(USER_A)?.sessions).toHaveLength(2)
  })

  it('respects a paused account, and toggling off/on persists in settings and syncs', async () => {
    seedLocalSessions([claimedSession(2301, USER_A)])
    const server = createFakeSupabase(USER_A)
    server.userSettings.push({ user_id: USER_A, settings: { sync_enabled: false } })
    hoisted.client = server.client

    signIn(USER_A)
    await waitFor(() => getRuntimeSnapshot().sync.phase === 'paused' && !getRuntimeSnapshot().sync.busy, {
      timeout: 3000,
      label: 'paused sync state',
    })
    expect(getRuntimeSnapshot().sync).toMatchObject({
      phase: 'paused',
      syncEnabled: false,
      pending: 1,
      busy: false,
    })
    // The account copy was pulled and cached even though pushing is paused.
    expect(getRuntimeSnapshot().sync.lastSyncedAt).toBeTruthy()
    expect(readAccountCache(USER_A)?.settings).toEqual({ sync_enabled: false })
    expect(server.gameSessions).toHaveLength(0)

    // Manual sync does not push while paused.
    await requestSync('manual')
    expect(getRuntimeSnapshot().sync.phase).toBe('paused')
    expect(server.gameSessions).toHaveLength(0)

    const enabled = await toggleCloudSync(true)
    expect(enabled).toEqual({
      ok: true,
      message: 'Cloud sync enabled. Pending progress will sync now.',
      settings: { sync_enabled: true },
    })
    expect(server.userSettings.find((r) => r.user_id === USER_A)?.settings).toEqual({ sync_enabled: true })
    expect(getRuntimeSnapshot().toggleBusy).toBe(false)
    expect(getRuntimeSnapshot().sync.syncEnabled).toBe(true)

    await waitFor(() => getRuntimeSnapshot().sync.phase === 'synced' && !getRuntimeSnapshot().sync.busy, {
      timeout: 3000,
      label: 'sync after enabling',
    })
    expect(getRuntimeSnapshot().sync.pending).toBe(0)
    expect(server.gameSessions.map((s) => s.client_id)).toEqual([uuid(2301)])
    expect(readAccountCache(USER_A)?.settings).toEqual({ sync_enabled: true })

    const disabled = await toggleCloudSync(false)
    expect(disabled).toEqual({
      ok: true,
      message: 'Cloud sync paused. Progress stays on this device until you turn it back on.',
      settings: { sync_enabled: false },
    })
    expect(getRuntimeSnapshot().toggleBusy).toBe(false)
    expect(getRuntimeSnapshot().sync).toMatchObject({ phase: 'paused', syncEnabled: false, pending: 0 })
    expect(server.userSettings.find((r) => r.user_id === USER_A)?.settings).toEqual({ sync_enabled: false })
    expect(readAccountCache(USER_A)?.settings).toEqual({ sync_enabled: false })
  })

  it('ignores a concurrent toggle while a settings change is in flight', async () => {
    const server = createFakeSupabase(USER_A)
    hoisted.client = server.client
    signIn(USER_A)
    await waitFor(() => getRuntimeSnapshot().sync.phase === 'synced' && !getRuntimeSnapshot().sync.busy, {
      timeout: 3000,
      label: 'initial empty account sync',
    })

    const [first, second] = await Promise.all([toggleCloudSync(false), toggleCloudSync(true)])
    expect(first.ok).toBe(true)
    expect(second).toEqual({ ok: false, message: 'Please wait…' })
    expect(server.calls.upserts.filter((u) => u.table === 'user_settings')).toHaveLength(1)
    expect(getRuntimeSnapshot().toggleBusy).toBe(false)
    expect(getRuntimeSnapshot().sync).toMatchObject({ phase: 'paused', syncEnabled: false })
  })
})
