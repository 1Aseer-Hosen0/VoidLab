import { classifySyncError, type CloudAdapter, type CloudErrorKind } from './cloud-adapter'
import {
  emptyCache,
  readAccountCache,
  readLocalSessions,
  writeAccountCache,
  type AccountCache,
  type AccountSettings,
  type CachedAchievement,
} from './store'
import {
  achievementsPendingUpload,
  evaluateAchievementsFromRecords,
  mergeAchievements,
} from './selectors'
import type { GameSession, LocalGameSession } from './types'
import { isUuid, type StoredCloudSession } from './validators'

/**
 * Synchronization service. Local session records are the source of truth for
 * this device's pending work; the per-account cloud cache mirrors what the
 * server is known to hold. A sync pulls first, then pushes only sessions the
 * cloud copy does not contain yet (idempotent by client_id).
 */

const CHUNK_SIZE = 100

export interface SyncOutcome {
  status: 'synced' | 'paused' | 'offline' | 'auth_required' | 'error'
  pending: number
  pushed: number
  message: string
  at: string
  settings: AccountSettings | null
  cache: AccountCache | null
}

export interface SyncDeps {
  adapter: CloudAdapter
  now?: () => Date
  online?: () => boolean
  readLocalSessions?: () => LocalGameSession[]
  readCache?: (userId: string) => AccountCache | null
  writeCache?: (userId: string, cache: AccountCache) => boolean
}

function defaultOnline(): boolean {
  if (typeof navigator === 'undefined') return true
  return navigator.onLine !== false
}

function pluralSessions(n: number): string {
  return `${n} ${n === 1 ? 'session' : 'sessions'}`
}

/** Local sessions claimed by this account that the cached cloud copy does not contain. */
export function pendingOutbox(
  userId: string,
  localSessions: LocalGameSession[],
  cacheSessions: StoredCloudSession[],
): LocalGameSession[] {
  const known = new Set(cacheSessions.map((s) => s.clientId.toLowerCase()))
  return localSessions
    .filter((s) => s.claimedBy === userId && !known.has(s.clientId.toLowerCase()))
    .sort((a, b) => Date.parse(a.endedAt) - Date.parse(b.endedAt))
}

export function countPending(
  userId: string,
  localSessions: LocalGameSession[],
  cache: AccountCache | null,
): number {
  return pendingOutbox(userId, localSessions, cache?.sessions ?? []).length
}

function mergeSessions(
  base: StoredCloudSession[],
  extra: GameSession[],
): { sessions: StoredCloudSession[]; added: number } {
  const seen = new Map<string, StoredCloudSession>()
  for (const s of base) seen.set(s.clientId.toLowerCase(), s)
  let added = 0
  for (const s of extra) {
    const key = s.clientId.toLowerCase()
    if (seen.has(key)) continue
    seen.set(key, {
      clientId: s.clientId,
      gameId: s.gameId,
      outcome: s.outcome,
      mode: s.mode,
      score: s.score,
      durationMs: s.durationMs,
      endedAt: s.endedAt,
      details: s.details,
    })
    added += 1
  }
  const sessions = [...seen.values()].sort((a, b) => Date.parse(a.endedAt) - Date.parse(b.endedAt))
  return { sessions, added }
}

function failureStatus(kind: CloudErrorKind): SyncOutcome['status'] {
  if (kind === 'auth') return 'auth_required'
  if (kind === 'offline') return 'offline'
  return 'error'
}

function failureMessage(kind: CloudErrorKind, pending: number, existing: boolean): string {
  if (kind === 'auth') return 'Your session expired. Sign in again to keep syncing.'
  if (kind === 'offline') {
    return pending > 0
      ? `You appear to be offline. ${pluralSessions(pending)} ${pending === 1 ? 'is' : 'are'} saved on this device and will sync when you reconnect.`
      : 'You appear to be offline. Cloud sync will resume when you reconnect.'
  }
  if (pending > 0) {
    return `Sync could not finish. ${pluralSessions(pending)} ${pending === 1 ? 'is' : 'are'} kept on this device and will retry.`
  }
  return existing
    ? 'Cloud sync failed. Showing the copy saved on this device; it will retry.'
    : 'Cloud sync failed. Your progress is still saved on this device.'
}

function sameAchievements(a: CachedAchievement[], b: CachedAchievement[]): boolean {
  if (a.length !== b.length) return false
  const map = new Map(b.map((x) => [x.achievementId, x.unlockedAt]))
  return a.every((x) => map.get(x.achievementId) === x.unlockedAt)
}

export async function syncAccount(userId: string, deps: SyncDeps): Promise<SyncOutcome> {
  const now = deps.now ?? (() => new Date())
  const online = deps.online ?? defaultOnline
  const readLocal = deps.readLocalSessions ?? readLocalSessions
  const readCache = deps.readCache ?? readAccountCache
  const writeCache = deps.writeCache ?? writeAccountCache
  const at = now().toISOString()

  if (!isUuid(userId)) {
    return {
      status: 'auth_required',
      pending: 0,
      pushed: 0,
      message: 'Sign in to sync your progress.',
      at,
      settings: null,
      cache: null,
    }
  }

  const before = readCache(userId)
  const local = readLocal()

  if (!online()) {
    const pending = countPending(userId, local, before)
    return {
      status: 'offline',
      pending,
      pushed: 0,
      message: failureMessage('offline', pending, Boolean(before)),
      at,
      settings: before?.settings ?? null,
      cache: before,
    }
  }

  // 1. Pull the cloud snapshot first so outbox derivation sees remote sessions.
  let fetched: Awaited<ReturnType<CloudAdapter['fetchAccount']>>
  try {
    fetched = await deps.adapter.fetchAccount(userId)
  } catch (error) {
    fetched = { data: null, error }
  }
  if (fetched.error || !fetched.data) {
    const kind = classifySyncError(fetched.error, online())
    const pending = countPending(userId, local, before)
    return {
      status: failureStatus(kind),
      pending,
      pushed: 0,
      message: failureMessage(kind, pending, Boolean(before)),
      at,
      settings: before?.settings ?? null,
      cache: before,
    }
  }

  const cloud = fetched.data
  let cloudSessions: StoredCloudSession[] = [...cloud.sessions]
  let cache: AccountCache = {
    version: 1,
    fetchedAt: at,
    baseline: cloud.baseline,
    sessions: cloudSessions,
    achievements: cloud.achievements,
    settings: cloud.settings,
  }
  // Persist the pulled copy immediately so other views see cloud data even if push fails.
  if (before || cloudSessions.length > 0 || Object.keys(cloud.baseline).length > 0) {
    writeCache(userId, cache)
  }

  // 2. Respect the account's sync toggle.
  if (!cloud.settings.sync_enabled) {
    writeCache(userId, cache)
    const pending = pendingOutbox(userId, local, cloudSessions).length
    return {
      status: 'paused',
      pending,
      pushed: 0,
      message: 'Cloud sync is paused for this account. Progress stays on this device.',
      at,
      settings: cloud.settings,
      cache,
    }
  }

  // 3. Push sessions the cloud copy is missing, in chunks.
  const outbox = pendingOutbox(userId, local, cloudSessions)
  let pushed = 0
  for (let i = 0; i < outbox.length; i += CHUNK_SIZE) {
    const chunk = outbox.slice(i, i + CHUNK_SIZE)
    let result: { error: unknown }
    try {
      result = await deps.adapter.pushSessions(userId, chunk)
    } catch (error) {
      result = { error }
    }
    if (result.error) {
      const kind = classifySyncError(result.error, online())
      const merged = mergeSessions(cloudSessions, outbox.slice(0, pushed))
      cloudSessions = merged.sessions
      cache = { ...cache, fetchedAt: now().toISOString(), sessions: cloudSessions }
      writeCache(userId, cache)
      const pending = outbox.length - pushed
      return {
        status: failureStatus(kind),
        pending,
        pushed,
        message: failureMessage(kind, pending, true),
        at: now().toISOString(),
        settings: cloud.settings,
        cache,
      }
    }
    pushed += chunk.length
  }
  const mergedAll = mergeSessions(cloudSessions, outbox)
  cloudSessions = mergedAll.sessions

  // 4. Evaluate achievements over baseline + all known sessions and upload new unlocks.
  const at2 = now().toISOString()
  const evaluated = evaluateAchievementsFromRecords(cloud.baseline, cloudSessions, cloud.achievements, now())
  const pendingAch = achievementsPendingUpload(evaluated, cloud.achievements)
  if (pendingAch.length > 0) {
    let result: { error: unknown }
    try {
      result = await deps.adapter.pushAchievements(
        userId,
        pendingAch.map((a) => ({
          achievementId: a.id,
          progress: { current: a.current, target: a.target },
        })),
      )
    } catch (error) {
      result = { error }
    }
    // Achievement upload failures never discard synced progress; the next sync retries.
    if (result.error) {
      console.warn('[stats] achievement upload failed', result.error)
    }
  }

  const finalAchievements = mergeAchievements(cloud.achievements, evaluated, at2)
  const finalCache: AccountCache = {
    version: 1,
    fetchedAt: at2,
    baseline: cloud.baseline,
    sessions: cloudSessions,
    achievements: sameAchievements(finalAchievements, cache.achievements)
      ? cache.achievements
      : finalAchievements,
    settings: cloud.settings,
  }
  writeCache(userId, finalCache)

  return {
    status: 'synced',
    pending: 0,
    pushed,
    message:
      pushed > 0
        ? `Synced ${pluralSessions(pushed)} to your account.`
        : 'Your account progress is up to date.',
    at: at2,
    settings: cloud.settings,
    cache: finalCache,
  }
}

/** Persists the account's sync toggle in user_settings and the local cache. */
export async function updateSyncEnabled(
  userId: string,
  enabled: boolean,
  deps: { adapter: CloudAdapter; online?: () => boolean; now?: () => Date },
): Promise<{ ok: boolean; message: string; settings?: AccountSettings }> {
  const online = deps.online ?? defaultOnline
  if (!online()) {
    return { ok: false, message: 'You are offline. Reconnect to change cloud sync settings.' }
  }
  let result: { error: unknown }
  try {
    result = await deps.adapter.updateSettings(userId, { sync_enabled: enabled })
  } catch (error) {
    result = { error }
  }
  if (result.error) {
    const kind = classifySyncError(result.error, true)
    return {
      ok: false,
      message:
        kind === 'auth'
          ? 'Your session expired. Sign in again to change sync settings.'
          : 'Could not save the sync setting. Check your connection and try again.',
    }
  }
  const now = deps.now ?? (() => new Date())
  const existing = readAccountCache(userId) ?? emptyCache(now())
  writeAccountCache(userId, { ...existing, settings: { sync_enabled: enabled } })
  return {
    ok: true,
    message: enabled
      ? 'Cloud sync enabled. Pending progress will sync now.'
      : 'Cloud sync paused. Progress stays on this device until you turn it back on.',
    settings: { sync_enabled: enabled },
  }
}
