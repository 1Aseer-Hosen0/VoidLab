import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '@/lib/supabase/database.types'
import { baselineCovers, countBaselineGames, isBaselineEmpty } from './baseline'
import {
  claimGuestSessions,
  readDeviceOwner,
  readFrozenBaseline,
  readImportState,
  readLocalSessions,
  writeImportState,
  type ImportState,
} from './store'
import type { FrozenBaseline, GameBaselines, GameId, StatBaseline } from './types'
import { isPlainObject, isValidBaseline, isValidGameBaselines } from './validators'

/**
 * Guest-to-account migration for aggregated legacy stats.
 *
 * Guarantees:
 *  - the frozen local baseline is never mutated or deleted;
 *  - the RPC is atomic and idempotent per (user, device);
 *  - the local journal is marked complete only after reading back the receipt
 *    and merged progress and confirming every metric was absorbed;
 *  - guest sessions are claimed only after the account owns the baseline (or
 *    when there is no legacy baseline to import).
 */

export type MigrationResultStatus =
  | 'complete'
  | 'already_complete'
  | 'pending'
  | 'skipped'
  | 'failed'

export interface MigrationResult {
  status: MigrationResultStatus
  message: string
  baselineId?: string
  games?: GameId[]
  claimedSessions?: number
  retryable?: boolean
}

export interface MigrationSummary {
  baseline: FrozenBaseline | null
  baselineGameIds: GameId[]
  baselineHasData: boolean
  importState: ImportState | null
  importedForCurrentBaseline: boolean
  unclaimedSessions: number
  ownerId: string | null
  /** True when there is guest data on this device that this account could claim. */
  hasGuestData: boolean
  /** True when something still needs importing/claiming. */
  needsAction: boolean
}

function errorText(error: unknown): string {
  if (!error) return ''
  if (typeof error === 'string') return error
  if (isPlainObject(error)) {
    return [error.message, error.details, error.code].filter((x) => typeof x === 'string').join(' ')
  }
  return ''
}

function isNetworkLike(error: unknown): boolean {
  const text = errorText(error).toLowerCase()
  if (!text) return true
  return /failed to fetch|network|fetch failed|load failed|timeout|offline|exception|econn|enotfound/.test(text)
}

function normalizeGames(baseline: FrozenBaseline): GameBaselines {
  const games: GameBaselines = {}
  for (const [gameId, gameBaseline] of Object.entries(baseline.games)) {
    if (!gameBaseline || isBaselineEmpty(gameBaseline)) continue
    games[gameId as GameId] = gameBaseline
  }
  return games
}

export function getMigrationSummary(userId: string): MigrationSummary {
  const baseline = readFrozenBaseline()
  const baselineGameIds = baseline ? (Object.keys(normalizeGames(baseline)) as GameId[]) : []
  const importState = readImportState(userId)
  const importedForCurrentBaseline = Boolean(
    baseline &&
      importState &&
      importState.status === 'complete' &&
      importState.baselineId === baseline.baselineId &&
      importState.deviceId === baseline.deviceId,
  )
  const unclaimedSessions = readLocalSessions().filter((s) => s.claimedBy === null).length
  const baselineHasData = baselineGameIds.length > 0
  const hasGuestData = baselineHasData || unclaimedSessions > 0
  const needsAction = hasGuestData && (!importedForCurrentBaseline || unclaimedSessions > 0)
  return {
    baseline,
    baselineGameIds,
    baselineHasData,
    importState,
    importedForCurrentBaseline,
    unclaimedSessions,
    ownerId: readDeviceOwner(),
    hasGuestData,
    needsAction,
  }
}

function persistState(userId: string, state: ImportState): void {
  writeImportState(userId, state)
}

async function verifyImport(
  supabase: SupabaseClient<Database>,
  userId: string,
  baseline: FrozenBaseline,
  games: GameBaselines,
): Promise<{ ok: true } | { ok: false; reason: string; permanent?: boolean }> {
  try {
    const receiptResult = await supabase
      .from('legacy_imports')
      .select('baseline_id, device_id')
      .eq('user_id', userId)
      .eq('device_id', baseline.deviceId)
      .maybeSingle()

    if (receiptResult.error) return { ok: false, reason: 'Receipt could not be read yet.' }
    if (!receiptResult.data || receiptResult.data.baseline_id !== baseline.baselineId) {
      return { ok: false, reason: 'Import receipt was not found yet.' }
    }

    const gameIds = Object.keys(games) as GameId[]
    const progressResult = await supabase
      .from('game_progress')
      .select('game_id, baseline')
      .eq('user_id', userId)
      .in('game_id', gameIds)

    if (progressResult.error) return { ok: false, reason: 'Imported stats could not be read back yet.' }
    const rows = progressResult.data ?? []
    for (const gameId of gameIds) {
      const row = rows.find((r) => r.game_id === gameId)
      if (!row) return { ok: false, reason: `No saved progress found for ${gameId}.` }
      if (!isValidBaseline(row.baseline)) return { ok: false, reason: `Saved progress for ${gameId} is unreadable.` }
      if (!baselineCovers(row.baseline as StatBaseline, games[gameId]!)) {
        return { ok: false, reason: `Saved progress for ${gameId} did not include every metric.` }
      }
    }
    return { ok: true }
  } catch (error) {
    return { ok: false, reason: errorText(error) || 'Verification request failed.' }
  }
}

/**
 * Imports this device's frozen legacy baseline into the signed-in account.
 * Safe to call repeatedly; retries reuse the same baselineId.
 */
export async function runLegacyImport(
  supabase: SupabaseClient<Database>,
  userId: string,
  options: { baseline?: FrozenBaseline | null } = {},
): Promise<MigrationResult> {
  const baseline = options.baseline ?? readFrozenBaseline()
  if (!baseline) {
    return { status: 'skipped', message: 'No guest records were found on this device yet.' }
  }
  if (!isValidGameBaselines(baseline.games)) {
    return {
      status: 'failed',
      message: 'Guest stats on this device could not be read. Nothing was changed.',
      retryable: false,
    }
  }

  const games = normalizeGames(baseline)
  const gameIds = Object.keys(games) as GameId[]

  const previous = readImportState(userId)
  const alreadyForBaseline = Boolean(
    previous &&
      previous.baselineId === baseline.baselineId &&
      previous.deviceId === baseline.deviceId,
  )
  if (alreadyForBaseline && previous?.status === 'complete') {
    const claimedSessions = claimGuestSessions(userId)
    return {
      status: 'already_complete',
      message: 'Guest stats are already linked to this account.',
      baselineId: baseline.baselineId,
      games: gameIds,
      claimedSessions,
    }
  }

  // Nothing aggregated to upload: the baseline is trivially complete and
  // guest sessions (if any) can be claimed directly.
  if (gameIds.length === 0) {
    const nowIso = new Date().toISOString()
    persistState(userId, {
      baselineId: baseline.baselineId,
      deviceId: baseline.deviceId,
      status: 'complete',
      at: nowIso,
      verifiedAt: nowIso,
      message: 'No legacy game records needed importing.',
    })
    const claimedSessions = claimGuestSessions(userId)
    return {
      status: 'complete',
      message: 'Guest sessions on this device will sync to this account.',
      baselineId: baseline.baselineId,
      games: [],
      claimedSessions,
    }
  }

  const nowIso = new Date().toISOString()
  persistState(userId, {
    baselineId: baseline.baselineId,
    deviceId: baseline.deviceId,
    status: 'pending',
    at: nowIso,
    message: 'Importing guest stats…',
  })

  let rpcData: unknown
  let rpcError: unknown = null
  try {
    const result = await supabase.rpc('import_guest_progress', {
      p_device_id: baseline.deviceId,
      p_baseline_id: baseline.baselineId,
      p_games: games as unknown as Json,
    })
    rpcData = result.data
    rpcError = result.error
  } catch (error) {
    rpcError = error
  }

  if (rpcError) {
    const text = errorText(rpcError)
    const lower = text.toLowerCase()
    const permanent =
      lower.includes('baseline_mismatch') ||
      lower.includes('vl002') ||
      lower.includes('invalid_games') ||
      lower.includes('invalid_arguments') ||
      lower.includes('22023')

    if (permanent) {
      const message = lower.includes('baseline_mismatch') || lower.includes('vl002')
        ? 'This device was already imported with a different snapshot. Your cloud stats were left unchanged.'
        : 'Guest stats failed validation and were not imported. Your local data is untouched.'
      persistState(userId, {
        baselineId: baseline.baselineId,
        deviceId: baseline.deviceId,
        status: 'failed',
        at: new Date().toISOString(),
        message,
      })
      return {
        status: 'failed',
        message,
        baselineId: baseline.baselineId,
        games: gameIds,
        retryable: false,
      }
    }

    if (lower.includes('not_authenticated') || lower.includes('42501') || lower.includes('jwt')) {
      const message = 'Your session expired. Sign in again to finish importing guest stats.'
      persistState(userId, {
        baselineId: baseline.baselineId,
        deviceId: baseline.deviceId,
        status: 'pending',
        at: new Date().toISOString(),
        message,
      })
      return { status: 'pending', message, baselineId: baseline.baselineId, games: gameIds, retryable: true }
    }

    const message = 'Could not reach the server. Guest stats are still saved on this device.'
    persistState(userId, {
      baselineId: baseline.baselineId,
      deviceId: baseline.deviceId,
      status: 'pending',
      at: new Date().toISOString(),
      message,
    })
    return { status: 'pending', message, baselineId: baseline.baselineId, games: gameIds, retryable: true }
  }

  const response = isPlainObject(rpcData) ? rpcData : null
  const responseStatus = response?.status
  const responseBaselineId = response?.baseline_id
  const accepted = responseStatus === 'imported' || responseStatus === 'already_imported'
  if (!response || !accepted || responseBaselineId !== baseline.baselineId) {
    const message = 'The import response could not be confirmed. Your local guest stats are still safe.'
    persistState(userId, {
      baselineId: baseline.baselineId,
      deviceId: baseline.deviceId,
      status: 'pending',
      at: new Date().toISOString(),
      message,
    })
    return { status: 'pending', message, baselineId: baseline.baselineId, games: gameIds, retryable: true }
  }

  const verified = await verifyImport(supabase, userId, baseline, games)
  if (!verified.ok) {
    const message = `${verified.reason} Your local guest stats are still saved on this device.`
    persistState(userId, {
      baselineId: baseline.baselineId,
      deviceId: baseline.deviceId,
      status: 'pending',
      at: new Date().toISOString(),
      message,
    })
    return { status: 'pending', message, baselineId: baseline.baselineId, games: gameIds, retryable: true }
  }

  const verifiedAt = new Date().toISOString()
  persistState(userId, {
    baselineId: baseline.baselineId,
    deviceId: baseline.deviceId,
    status: 'complete',
    at: nowIso,
    verifiedAt,
    message: `Imported guest stats for ${gameIds.length} ${gameIds.length === 1 ? 'game' : 'games'}.`,
  })
  const claimedSessions = claimGuestSessions(userId)

  return {
    status: responseStatus === 'already_imported' ? 'already_complete' : 'complete',
    message: `Guest stats for ${gameIds.length} ${gameIds.length === 1 ? 'game' : 'games'} ${responseStatus === 'already_imported' ? 'were already linked to this account' : 'are now linked to this account'}.`,
    baselineId: baseline.baselineId,
    games: gameIds,
    claimedSessions,
  }
}

export function countGamesInBaseline(baseline: FrozenBaseline | null): number {
  return baseline ? countBaselineGames(baseline.games) : 0
}
