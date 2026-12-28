import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  countGamesInBaseline,
  getMigrationSummary,
  runLegacyImport,
} from '@/lib/stats/migration'
import {
  STATS_KEYS,
  readFrozenBaseline,
  readImportState,
  readLocalSessions,
  removeKey,
  writeFrozenBaseline,
} from '@/lib/stats/store'
import type { FrozenBaseline, LocalGameSession } from '@/lib/stats/types'
import {
  USER_A,
  USER_B,
  createFakeSupabase,
  installBrowserHelper,
  localIso,
  makeFrozenBaseline,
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
})

const GUEST_1 = uuid(201)
const GUEST_2 = uuid(202)
const OTHER_1 = uuid(203)

function seedDevice(): { baseline: FrozenBaseline; guestSessions: LocalGameSession[] } {
  const baseline = makeFrozenBaseline()
  writeFrozenBaseline(baseline)
  const guestSessions = [
    makeLocalSession(
      makeSession({ clientId: GUEST_1, gameId: 'wordle', endedAt: localIso(2026, 5, 19, 9) }),
      null,
    ),
    makeLocalSession(
      makeSession({ clientId: GUEST_2, gameId: 'sudoku', endedAt: localIso(2026, 5, 20, 9) }),
      null,
    ),
  ]
  const other = makeLocalSession(
    makeSession({ clientId: OTHER_1, gameId: '2048', outcome: 'score', mode: 'endless', endedAt: localIso(2026, 5, 18, 9) }),
    USER_B,
  )
  browser.storage.setItem(STATS_KEYS.sessions, JSON.stringify([...guestSessions, other]))
  return { baseline, guestSessions }
}

function wordleSum(server: ReturnType<typeof createFakeSupabase>): number | undefined {
  return server.gameProgress.find((r) => r.game_id === 'wordle')?.baseline.sum['daily.played']
}

describe('guest progress migration (runLegacyImport)', () => {
  it('imports the frozen baseline atomically, verifies the receipt, and only then claims guest sessions', async () => {
    const { baseline } = seedDevice()
    const server = createFakeSupabase(USER_A)

    const result = await runLegacyImport(server.client, USER_A)

    expect(result.status).toBe('complete')
    expect(result.games?.slice().sort()).toEqual(['2048', 'wordle'])
    expect(result.claimedSessions).toBe(2)
    expect(result.retryable).toBeUndefined()

    // One receipt keyed by (user, device) and progress merged for every game.
    expect(server.legacyImports).toHaveLength(1)
    expect(server.legacyImports[0]).toMatchObject({
      user_id: USER_A,
      device_id: baseline.deviceId,
      baseline_id: baseline.baselineId,
    })
    expect(server.calls.rpc).toHaveLength(1)
    expect(server.calls.rpc[0]!.args).toEqual({
      p_device_id: baseline.deviceId,
      p_baseline_id: baseline.baselineId,
      p_games: baseline.games,
    })
    expect(server.gameProgress.find((r) => r.game_id === 'wordle')?.baseline).toEqual(baseline.games.wordle)
    expect(server.gameProgress.find((r) => r.game_id === '2048')?.baseline).toEqual(baseline.games['2048'])

    // Journal is complete and verified.
    const state = readImportState(USER_A)
    expect(state).toMatchObject({
      baselineId: baseline.baselineId,
      deviceId: baseline.deviceId,
      status: 'complete',
    })
    expect(state?.verifiedAt).toBeTruthy()

    // Local baseline is untouched; only unclaimed sessions were claimed.
    expect(readFrozenBaseline()).toEqual(baseline)
    const sessions = readLocalSessions()
    expect(sessions.filter((s) => s.claimedBy === USER_A).map((s) => s.clientId).sort()).toEqual([GUEST_1, GUEST_2].sort())
    expect(sessions.find((s) => s.clientId === OTHER_1)?.claimedBy).toBe(USER_B)
    expect(sessions.some((s) => s.claimedBy === null)).toBe(false)
  })

  it('never calls the RPC again once the local journal is complete, but still claims newer guest sessions', async () => {
    seedDevice()
    const server = createFakeSupabase(USER_A)
    await runLegacyImport(server.client, USER_A)
    const progressAfterFirst = JSON.stringify(server.gameProgress)

    const extra = makeLocalSession(makeSession({ clientId: uuid(204), endedAt: localIso(2026, 5, 21, 9) }), null)
    const existing = JSON.parse(browser.storage.getItem(STATS_KEYS.sessions)!)
    browser.storage.setItem(STATS_KEYS.sessions, JSON.stringify([...existing, extra]))

    const second = await runLegacyImport(server.client, USER_A)
    expect(second.status).toBe('already_complete')
    expect(second.claimedSessions).toBe(1)
    expect(server.calls.rpc).toHaveLength(1)
    expect(JSON.stringify(server.gameProgress)).toBe(progressAfterFirst)
    expect(readImportState(USER_A)?.status).toBe('complete')

    const third = await runLegacyImport(server.client, USER_A)
    expect(third.status).toBe('already_complete')
    expect(third.claimedSessions).toBe(0)
    expect(server.calls.rpc).toHaveLength(1)
  })

  it('prevents duplicates server-side when the local journal is lost (already_imported is a no-op)', async () => {
    const { baseline } = seedDevice()
    const server = createFakeSupabase(USER_A)
    await runLegacyImport(server.client, USER_A)
    const playsAfterFirst = wordleSum(server)
    const progressAfterFirst = JSON.stringify(server.gameProgress)

    removeKey(STATS_KEYS.importState(USER_A))

    const replay = await runLegacyImport(server.client, USER_A)
    expect(replay.status).toBe('already_complete')
    expect(server.calls.rpc).toHaveLength(2)
    expect(server.legacyImports).toHaveLength(1)
    expect(wordleSum(server)).toBe(playsAfterFirst)
    expect(JSON.stringify(server.gameProgress)).toBe(progressAfterFirst)
    expect(readImportState(USER_A)).toMatchObject({
      baselineId: baseline.baselineId,
      deviceId: baseline.deviceId,
      status: 'complete',
    })
    expect(readLocalSessions().filter((s) => s.claimedBy === USER_A)).toHaveLength(2)
  })

  it('prevents duplicates when the same import is triggered twice concurrently', async () => {
    seedDevice()
    const server = createFakeSupabase(USER_A)

    const [a, b] = await Promise.all([runLegacyImport(server.client, USER_A), runLegacyImport(server.client, USER_A)])
    expect([a.status, b.status].sort()).toEqual(['already_complete', 'complete'])
    expect(server.calls.rpc).toHaveLength(2)
    expect(server.legacyImports).toHaveLength(1)
    expect(server.gameProgress.filter((r) => r.game_id === 'wordle')).toHaveLength(1)
    expect(wordleSum(server)).toBe(7)
    expect(readImportState(USER_A)?.status).toBe('complete')
    expect((a.claimedSessions ?? 0) + (b.claimedSessions ?? 0)).toBe(2)
    expect(readLocalSessions().filter((s) => s.claimedBy === null)).toHaveLength(0)
  })

  it('refuses a different baseline for a device that already has a receipt, leaving cloud and local data untouched', async () => {
    const { baseline } = seedDevice()
    const server = createFakeSupabase(USER_A)
    server.legacyImports.push({
      user_id: USER_A,
      device_id: baseline.deviceId,
      baseline_id: uuid(999),
      baseline: {},
      imported_at: new Date().toISOString(),
    })
    server.gameProgress.push({
      user_id: USER_A,
      game_id: 'wordle',
      baseline: { max: { 'daily.best': 99 }, min: {}, sum: { 'daily.played': 100 } },
    })
    const progressBefore = JSON.stringify(server.gameProgress)

    const result = await runLegacyImport(server.client, USER_A)

    expect(result.status).toBe('failed')
    expect(result.retryable).toBe(false)
    expect(result.message).toMatch(/different snapshot/i)
    expect(JSON.stringify(server.gameProgress)).toBe(progressBefore)
    expect(server.legacyImports).toHaveLength(1)
    expect(readImportState(USER_A)?.status).toBe('failed')
    expect(readLocalSessions().filter((s) => s.claimedBy === null)).toHaveLength(2)
    expect(readFrozenBaseline()).toEqual(baseline)
  })

  it('fails permanently when the server rejects the payload, leaving sessions unclaimed', async () => {
    const { baseline } = seedDevice()
    const server = createFakeSupabase(USER_A)
    server.rpcError = { code: '22023', message: 'invalid_games' }

    const result = await runLegacyImport(server.client, USER_A)
    expect(result.status).toBe('failed')
    expect(result.retryable).toBe(false)
    expect(result.message).toMatch(/failed validation/i)
    expect(server.gameProgress).toHaveLength(0)
    expect(server.legacyImports).toHaveLength(0)
    expect(readImportState(USER_A)?.status).toBe('failed')
    expect(readLocalSessions().filter((s) => s.claimedBy === USER_A)).toHaveLength(0)
    expect(readFrozenBaseline()).toEqual(baseline)
  })

  it('rejects a locally invalid frozen baseline before touching the network', async () => {
    seedDevice()
    const server = createFakeSupabase(USER_A)
    const broken: FrozenBaseline = {
      ...makeFrozenBaseline(),
      games: { wordle: { max: { 'daily.best': -5 }, min: {}, sum: {} } },
    }
    const result = await runLegacyImport(server.client, USER_A, { baseline: broken })
    expect(result.status).toBe('failed')
    expect(result.retryable).toBe(false)
    expect(server.calls.rpc).toHaveLength(0)
    expect(readImportState(USER_A)).toBeNull()
    expect(readLocalSessions().filter((s) => s.claimedBy === USER_A)).toHaveLength(0)
  })

  it('keeps the baseline pending on network failure and completes on retry with the same baseline id', async () => {
    const { baseline } = seedDevice()
    const server = createFakeSupabase(USER_A)
    server.networkDown = true

    const failed = await runLegacyImport(server.client, USER_A)
    expect(failed.status).toBe('pending')
    expect(failed.retryable).toBe(true)
    expect(failed.message).toMatch(/could not reach the server/i)
    expect(readImportState(USER_A)).toMatchObject({
      baselineId: baseline.baselineId,
      status: 'pending',
    })
    expect(readImportState(USER_A)?.message).toMatch(/still saved/i)
    expect(server.legacyImports).toHaveLength(0)
    expect(readLocalSessions().filter((s) => s.claimedBy === null)).toHaveLength(2)
    expect(readFrozenBaseline()).toEqual(baseline)

    server.networkDown = false
    const retried = await runLegacyImport(server.client, USER_A)
    expect(retried.status).toBe('complete')
    expect(retried.claimedSessions).toBe(2)
    expect(server.calls.rpc[1]!.args.p_baseline_id).toBe(baseline.baselineId)
    expect(readImportState(USER_A)).toMatchObject({ status: 'complete', baselineId: baseline.baselineId })
    expect(server.legacyImports).toHaveLength(1)
  })

  it('pauses as pending when the session has expired, then completes after re-authentication', async () => {
    seedDevice()
    const server = createFakeSupabase(USER_A)
    server.rpcError = { code: '42501', message: 'not_authenticated' }

    const expired = await runLegacyImport(server.client, USER_A)
    expect(expired.status).toBe('pending')
    expect(expired.retryable).toBe(true)
    expect(expired.message).toMatch(/session expired/i)
    expect(readImportState(USER_A)?.status).toBe('pending')
    expect(readLocalSessions().filter((s) => s.claimedBy === USER_A)).toHaveLength(0)

    server.rpcError = null
    const retried = await runLegacyImport(server.client, USER_A)
    expect(retried.status).toBe('complete')
    expect(retried.claimedSessions).toBe(2)
    expect(server.legacyImports).toHaveLength(1)
  })

  it('does not mark complete or claim sessions when the receipt cannot be verified, and recovers on retry', async () => {
    const { baseline } = seedDevice()
    const server = createFakeSupabase(USER_A)
    server.receiptHidden = true

    const result = await runLegacyImport(server.client, USER_A)
    expect(result.status).toBe('pending')
    expect(result.retryable).toBe(true)
    expect(result.message).toMatch(/receipt was not found/i)
    expect(result.message).toMatch(/still saved on this device/i)
    expect(readImportState(USER_A)?.status).toBe('pending')
    expect(readLocalSessions().filter((s) => s.claimedBy === USER_A)).toHaveLength(0)
    expect(readFrozenBaseline()).toEqual(baseline)
    // The server did apply the import; only verification failed.
    expect(server.legacyImports).toHaveLength(1)

    server.receiptHidden = false
    server.receiptBaselineOverride = uuid(4321)
    const stillWrong = await runLegacyImport(server.client, USER_A)
    expect(stillWrong.status).toBe('pending')
    expect(readLocalSessions().filter((s) => s.claimedBy === USER_A)).toHaveLength(0)

    server.receiptBaselineOverride = null
    const recovered = await runLegacyImport(server.client, USER_A)
    expect(recovered.status).toBe('already_complete')
    expect(recovered.claimedSessions).toBe(2)
    expect(readImportState(USER_A)?.status).toBe('complete')
    expect(wordleSum(server)).toBe(7)
    expect(server.legacyImports).toHaveLength(1)
  })

  it('treats missing, unreadable, or incomplete progress rows as unverified and recovers', async () => {
    seedDevice()
    const server = createFakeSupabase(USER_A)

    server.hiddenProgressGame = '2048'
    const missing = await runLegacyImport(server.client, USER_A)
    expect(missing.status).toBe('pending')
    expect(missing.message).toMatch(/No saved progress found for 2048/)
    expect(readImportState(USER_A)?.status).toBe('pending')
    expect(readLocalSessions().filter((s) => s.claimedBy === USER_A)).toHaveLength(0)

    server.hiddenProgressGame = null
    server.corruptProgressGame = 'wordle'
    const corrupt = await runLegacyImport(server.client, USER_A)
    expect(corrupt.status).toBe('pending')
    expect(corrupt.message).toMatch(/unreadable/)
    expect(readImportState(USER_A)?.status).toBe('pending')

    server.corruptProgressGame = null
    server.downgradedProgressGame = 'wordle'
    const downgraded = await runLegacyImport(server.client, USER_A)
    expect(downgraded.status).toBe('pending')
    expect(downgraded.message).toMatch(/did not include every metric/)
    expect(readImportState(USER_A)?.status).toBe('pending')
    expect(readLocalSessions().filter((s) => s.claimedBy === USER_A)).toHaveLength(0)

    server.downgradedProgressGame = null
    server.progressReadError = { message: 'progress read blew up' }
    const readError = await runLegacyImport(server.client, USER_A)
    expect(readError.status).toBe('pending')
    expect(readError.message).toMatch(/could not be read back/)
    expect(readImportState(USER_A)?.status).toBe('pending')

    server.progressReadError = null
    server.receiptReadError = { message: 'receipt read blew up' }
    const receiptError = await runLegacyImport(server.client, USER_A)
    expect(receiptError.status).toBe('pending')
    expect(receiptError.message).toMatch(/Receipt could not be read yet/)
    expect(readLocalSessions().filter((s) => s.claimedBy === USER_A)).toHaveLength(0)

    server.receiptReadError = null
    const recovered = await runLegacyImport(server.client, USER_A)
    expect(recovered.status).toBe('already_complete')
    expect(recovered.claimedSessions).toBe(2)
    expect(readImportState(USER_A)?.status).toBe('complete')
    // Server progress was only merged once despite all the retries.
    expect(wordleSum(server)).toBe(7)
  })

  it('marks an empty baseline complete without calling the RPC and claims guest sessions', async () => {
    const baseline = makeFrozenBaseline({ games: {} })
    writeFrozenBaseline(baseline)
    const guest = makeLocalSession(makeSession({ clientId: uuid(210) }), null)
    browser.storage.setItem(STATS_KEYS.sessions, JSON.stringify([guest]))
    const server = createFakeSupabase(USER_A)

    const result = await runLegacyImport(server.client, USER_A)
    expect(result.status).toBe('complete')
    expect(result.games).toEqual([])
    expect(result.claimedSessions).toBe(1)
    expect(result.message).toMatch(/Guest sessions/i)
    expect(server.calls.rpc).toHaveLength(0)
    expect(readImportState(USER_A)).toMatchObject({ baselineId: baseline.baselineId, status: 'complete' })
    expect(readImportState(USER_A)?.message).toMatch(/No legacy game records/)

    const again = await runLegacyImport(server.client, USER_A)
    expect(again.status).toBe('already_complete')
    expect(again.claimedSessions).toBe(0)
    expect(server.calls.rpc).toHaveLength(0)
  })

  it('skips cleanly when the device has no frozen baseline at all', async () => {
    const server = createFakeSupabase(USER_A)
    const result = await runLegacyImport(server.client, USER_A)
    expect(result.status).toBe('skipped')
    expect(result.message).toMatch(/No guest records/)
    expect(server.calls.rpc).toHaveLength(0)
    expect(readImportState(USER_A)).toBeNull()
  })
})

describe('migration summary', () => {
  it('reports what is waiting to be imported or claimed', async () => {
    const empty = getMigrationSummary(USER_A)
    expect(empty).toMatchObject({
      baseline: null,
      baselineGameIds: [],
      baselineHasData: false,
      importState: null,
      importedForCurrentBaseline: false,
      unclaimedSessions: 0,
      ownerId: null,
      hasGuestData: false,
      needsAction: false,
    })

    const { baseline } = seedDevice()
    const before = getMigrationSummary(USER_A)
    expect(before.baseline?.baselineId).toBe(baseline.baselineId)
    expect(before.baselineGameIds.slice().sort()).toEqual(['2048', 'wordle'])
    expect(before).toMatchObject({
      baselineHasData: true,
      importedForCurrentBaseline: false,
      unclaimedSessions: 2,
      hasGuestData: true,
      needsAction: true,
    })
    expect(countGamesInBaseline(baseline)).toBe(2)
    expect(countGamesInBaseline(null)).toBe(0)

    // A journal entry for a different baseline does not count as imported.
    browser.storage.setItem(
      STATS_KEYS.importState(USER_A),
      JSON.stringify({
        baselineId: uuid(999),
        deviceId: baseline.deviceId,
        status: 'complete',
        at: new Date().toISOString(),
      }),
    )
    expect(getMigrationSummary(USER_A).importedForCurrentBaseline).toBe(false)
    expect(getMigrationSummary(USER_A).needsAction).toBe(true)

    const server = createFakeSupabase(USER_A)
    await runLegacyImport(server.client, USER_A)
    const after = getMigrationSummary(USER_A)
    expect(after).toMatchObject({
      importedForCurrentBaseline: true,
      unclaimedSessions: 0,
      hasGuestData: true,
      needsAction: false,
    })
    expect(after.importState?.status).toBe('complete')

    // New guest rounds after migration still need claiming.
    const extra = makeLocalSession(makeSession({ clientId: uuid(220) }), null)
    const sessions = JSON.parse(browser.storage.getItem(STATS_KEYS.sessions)!)
    browser.storage.setItem(STATS_KEYS.sessions, JSON.stringify([...sessions, extra]))
    const later = getMigrationSummary(USER_A)
    expect(later).toMatchObject({ importedForCurrentBaseline: true, unclaimedSessions: 1, needsAction: true })
  })
})
