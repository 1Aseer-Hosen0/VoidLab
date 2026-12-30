import { HISTORY_CLEARED_KEY } from '@/lib/settings/prefs'
import {
  emptyBaselines,
  type FrozenBaseline,
  type GameBaselines,
  type JsonObject,
  type LocalGameSession,
} from './types'
import {
  isPlainObject,
  isUuid,
  isValidCloudSession,
  isValidFrozenBaseline,
  isValidGameBaselines,
  isValidLocalGameSession,
  type StoredCloudSession,
} from './validators'

/**
 * Local-first storage for the statistics pipeline. Every read tolerates
 * missing/corrupt storage and returns a safe fallback instead of throwing.
 */

export const STATS_CHANGE_EVENT = 'voidlab:stats:change'

export const STATS_KEYS = {
  baseline: 'voidlab:stats:baseline',
  device: 'voidlab:stats:device',
  owner: 'voidlab:stats:owner',
  sessions: 'voidlab:stats:sessions',
  cache: (userId: string) => `voidlab:stats:cache:${userId}`,
  importState: (userId: string) => `voidlab:stats:import:${userId}`,
} as const

export interface AccountSettings {
  sync_enabled: boolean
}

export interface CachedAchievement {
  achievementId: string
  unlockedAt: string
  progress: JsonObject
}

export interface AccountCache {
  version: 1
  fetchedAt: string
  baseline: GameBaselines
  sessions: StoredCloudSession[]
  achievements: CachedAchievement[]
  settings: AccountSettings
}

export type ImportStatus = 'pending' | 'complete' | 'failed'

export interface ImportState {
  baselineId: string
  deviceId: string
  status: ImportStatus
  at: string
  message?: string
  verifiedAt?: string
}

export const DEFAULT_ACCOUNT_SETTINGS: AccountSettings = { sync_enabled: true }

function hasWindow(): boolean {
  return typeof window !== 'undefined'
}

export function readJson<T>(key: string, fallback: T): T {
  if (!hasWindow()) return fallback
  try {
    const raw = window.localStorage.getItem(key)
    if (raw === null) return fallback
    const parsed: unknown = JSON.parse(raw)
    return (parsed as T) ?? fallback
  } catch {
    return fallback
  }
}

export function writeJson(key: string, value: unknown): boolean {
  if (!hasWindow()) return false
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function removeKey(key: string): void {
  if (!hasWindow()) return
  try {
    window.localStorage.removeItem(key)
  } catch {
    // Ignore unavailable storage.
  }
}

export function notifyStatsChange(): void {
  if (!hasWindow()) return
  try {
    window.dispatchEvent(new Event(STATS_CHANGE_EVENT))
  } catch {
    // Ignore dispatch failures in unusual environments.
  }
}

/** Subscribes to stats mutations in this tab and in other tabs. */
export function subscribeStatsChanges(listener: () => void): () => void {
  if (!hasWindow()) return () => {}
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith('voidlab:stats:') || event.key === HISTORY_CLEARED_KEY) {
      listener()
    }
  }
  window.addEventListener(STATS_CHANGE_EVENT, listener)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(STATS_CHANGE_EVENT, listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  // RFC 4122 v4 fallback for older engines.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export function getOrCreateDeviceId(): string {
  const existing = readJson<unknown>(STATS_KEYS.device, null)
  if (isUuid(existing)) return existing
  const id = newUuid()
  writeJson(STATS_KEYS.device, id)
  return id
}

/**
 * The account that first migrated this browser's guest data. Other accounts
 * signing in on the same browser need explicit confirmation before claiming
 * anything.
 */
export function readDeviceOwner(): string | null {
  const raw = readJson<unknown>(STATS_KEYS.owner, null)
  return isUuid(raw) ? raw : null
}

export function setDeviceOwner(userId: string): void {
  if (!isUuid(userId)) return
  if (readDeviceOwner() === userId) return
  if (writeJson(STATS_KEYS.owner, userId)) notifyStatsChange()
}

// --- Frozen legacy baseline -------------------------------------------------

export function readFrozenBaseline(): FrozenBaseline | null {
  const raw = readJson<unknown>(STATS_KEYS.baseline, null)
  return isValidFrozenBaseline(raw) ? raw : null
}

export function writeFrozenBaseline(baseline: FrozenBaseline): boolean {
  const ok = writeJson(STATS_KEYS.baseline, baseline)
  if (ok) notifyStatsChange()
  return ok
}

// --- Local session log ------------------------------------------------------

export function readLocalSessions(): LocalGameSession[] {
  const raw = readJson<unknown>(STATS_KEYS.sessions, null)
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: LocalGameSession[] = []
  for (const entry of raw) {
    if (!isValidLocalGameSession(entry)) continue
    const key = entry.clientId.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(entry)
  }
  return out
}

function writeLocalSessions(sessions: LocalGameSession[]): boolean {
  return writeJson(STATS_KEYS.sessions, sessions)
}

/** Appends a session once (duplicates by clientId are ignored). */
export function addLocalSession(session: LocalGameSession): boolean {
  const existing = readLocalSessions()
  if (existing.some((s) => s.clientId.toLowerCase() === session.clientId.toLowerCase())) {
    return false
  }
  const ok = writeLocalSessions([...existing, session])
  if (ok) notifyStatsChange()
  return ok
}

/** Assigns guest sessions on this device to an account (never reassigns claimed ones). */
export function claimGuestSessions(userId: string): number {
  if (!isUuid(userId)) return 0
  const existing = readLocalSessions()
  let changed = 0
  const next = existing.map((session) => {
    if (session.claimedBy !== null) return session
    changed += 1
    return { ...session, claimedBy: userId }
  })
  if (changed === 0) return 0
  if (!writeLocalSessions(next)) return 0
  notifyStatsChange()
  return changed
}

// --- Per-account cloud cache ------------------------------------------------

export function readAccountCache(userId: string): AccountCache | null {
  if (!isUuid(userId)) return null
  const raw = readJson<unknown>(STATS_KEYS.cache(userId), null)
  if (!isPlainObject(raw) || raw.version !== 1) return null
  if (typeof raw.fetchedAt !== 'string' || Number.isNaN(Date.parse(raw.fetchedAt))) return null

  const baseline = isValidGameBaselines(raw.baseline) ? raw.baseline : null
  if (!baseline) return null

  const sessions: StoredCloudSession[] = []
  if (Array.isArray(raw.sessions)) {
    const seen = new Set<string>()
    for (const entry of raw.sessions) {
      if (!isValidCloudSession(entry)) continue
      const id = entry.clientId.toLowerCase()
      if (seen.has(id)) continue
      seen.add(id)
      sessions.push(entry)
    }
  }

  const achievements: CachedAchievement[] = []
  if (Array.isArray(raw.achievements)) {
    for (const entry of raw.achievements) {
      if (!isPlainObject(entry)) continue
      if (typeof entry.achievementId !== 'string' || entry.achievementId.length === 0) continue
      if (typeof entry.unlockedAt !== 'string') continue
      achievements.push({
        achievementId: entry.achievementId,
        unlockedAt: entry.unlockedAt,
        progress: isPlainObject(entry.progress) ? (entry.progress as JsonObject) : {},
      })
    }
  }

  const rawSettings = isPlainObject(raw.settings) ? raw.settings : {}
  const settings: AccountSettings = {
    sync_enabled: rawSettings.sync_enabled !== false,
  }

  return {
    version: 1,
    fetchedAt: raw.fetchedAt,
    baseline,
    sessions,
    achievements,
    settings,
  }
}

export function writeAccountCache(userId: string, cache: AccountCache): boolean {
  if (!isUuid(userId)) return false
  const ok = writeJson(STATS_KEYS.cache(userId), cache)
  if (ok) notifyStatsChange()
  return ok
}

/**
 * Removes everything derived from the cloud for this user (called on logout).
 * Local session records stay so unsynced results are not lost; they remain
 * claimed by this user and are never shown to guests or other accounts.
 */
export function clearAccountCache(userId: string): void {
  if (!isUuid(userId)) return
  removeKey(STATS_KEYS.cache(userId))
  notifyStatsChange()
}

/**
 * Removes this browser's footprint for a permanently deleted account: the
 * cloud cache, import journal, sessions claimed by that account, and the
 * device-owner marker when it points at the account. Guest sessions, other
 * accounts' sessions, and the frozen legacy baseline stay on the device.
 */
export function purgeDeletedAccountData(userId: string): void {
  if (!isUuid(userId)) return
  removeKey(STATS_KEYS.cache(userId))
  removeKey(STATS_KEYS.importState(userId))
  if (readDeviceOwner() === userId) removeKey(STATS_KEYS.owner)
  const sessions = readLocalSessions()
  const remaining = sessions.filter((session) => session.claimedBy !== userId)
  if (remaining.length !== sessions.length) writeLocalSessions(remaining)
  notifyStatsChange()
}

// --- Legacy import journal --------------------------------------------------

export function readImportState(userId: string): ImportState | null {
  if (!isUuid(userId)) return null
  const raw = readJson<unknown>(STATS_KEYS.importState(userId), null)
  if (!isPlainObject(raw)) return null
  if (!isUuid(raw.baselineId) || !isUuid(raw.deviceId)) return null
  if (raw.status !== 'pending' && raw.status !== 'complete' && raw.status !== 'failed') return null
  if (typeof raw.at !== 'string') return null
  return {
    baselineId: raw.baselineId,
    deviceId: raw.deviceId,
    status: raw.status,
    at: raw.at,
    message: typeof raw.message === 'string' ? raw.message : undefined,
    verifiedAt: typeof raw.verifiedAt === 'string' ? raw.verifiedAt : undefined,
  }
}

export function writeImportState(userId: string, state: ImportState): boolean {
  if (!isUuid(userId)) return false
  const ok = writeJson(STATS_KEYS.importState(userId), state)
  if (ok) notifyStatsChange()
  return ok
}

export function emptyCache(now = new Date()): AccountCache {
  return {
    version: 1,
    fetchedAt: now.toISOString(),
    baseline: emptyBaselines(),
    sessions: [],
    achievements: [],
    settings: { ...DEFAULT_ACCOUNT_SETTINGS },
  }
}
