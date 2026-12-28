import { ensureFrozenBaseline } from './bootstrap'
import { createSupabaseStatsAdapter } from './supabase-adapter'
import { recordResult, setActiveUserId, type RecordResult } from './service'
import {
  getMigrationSummary,
  runLegacyImport,
  type MigrationResult,
  type MigrationSummary,
} from './migration'
import {
  readAccountCache,
  readDeviceOwner,
  readFrozenBaseline,
  readLocalSessions,
  setDeviceOwner,
  subscribeStatsChanges,
  writeAccountCache,
  type AccountCache,
} from './store'
import { countPending, syncAccount, updateSyncEnabled, type SyncOutcome } from './sync'
import type { SessionInput } from './validators'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

/**
 * Client-side runtime that wires the statistics service, the guest-to-account
 * migration, and the background synchronization service together.
 *
 * It is an external store (subscribe/getSnapshot) so React components can read
 * migration and sync status with `useSyncExternalStore` without prop drilling.
 */

export type MigrationPhase =
  | 'idle'
  | 'importing'
  | 'confirm'
  | 'complete'
  | 'pending'
  | 'failed'
  | 'skipped'

export interface MigrationSnapshot {
  phase: MigrationPhase
  message: string
  baselineGames: number
  unclaimedSessions: number
  needsConfirm: boolean
  retryable: boolean
  busy: boolean
  updatedAt: number
}

export type SyncPhase = 'idle' | 'syncing' | 'synced' | 'offline' | 'auth_required' | 'error' | 'paused'

export interface SyncSnapshot {
  phase: SyncPhase
  message: string
  pending: number
  syncEnabled: boolean
  lastSyncedAt: string | null
  busy: boolean
  updatedAt: number
}

export interface RuntimeSnapshot {
  migration: MigrationSnapshot
  sync: SyncSnapshot
  toggleBusy: boolean
}

interface RuntimeAuth {
  configured: boolean
  loading: boolean
  userId: string | null
}

function makeInitialMigration(): MigrationSnapshot {
  return {
    phase: 'idle',
    message: '',
    baselineGames: 0,
    unclaimedSessions: 0,
    needsConfirm: false,
    retryable: false,
    busy: false,
    updatedAt: 0,
  }
}

function makeInitialSync(): SyncSnapshot {
  return {
    phase: 'idle',
    message: '',
    pending: 0,
    syncEnabled: true,
    lastSyncedAt: null,
    busy: false,
    updatedAt: 0,
  }
}

const SERVER_SNAPSHOT: RuntimeSnapshot = {
  migration: makeInitialMigration(),
  sync: makeInitialSync(),
  toggleBusy: false,
}

let snapshot: RuntimeSnapshot = {
  migration: makeInitialMigration(),
  sync: makeInitialSync(),
  toggleBusy: false,
}

let authState: RuntimeAuth = { configured: false, loading: true, userId: null }
let authGeneration = 0
let baselineBootstrapped = false
let globalsInstalled = false
let migrationRun: Promise<void> | null = null
let syncRun: Promise<void> | null = null
let syncQueued = false
let lastSyncAttempt = 0
let statsDebounce: ReturnType<typeof setTimeout> | null = null
let runtimeCleanup: (() => void) | null = null
const listeners = new Set<() => void>()

function emit(next: RuntimeSnapshot): void {
  snapshot = next
  for (const listener of listeners) {
    try {
      listener()
    } catch {
      // Ignore subscriber errors.
    }
  }
}

function patch(partial: Partial<RuntimeSnapshot>): void {
  emit({ ...snapshot, ...partial })
}

export function subscribeRuntime(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getRuntimeSnapshot(): RuntimeSnapshot {
  return snapshot
}

export function getServerRuntimeSnapshot(): RuntimeSnapshot {
  return SERVER_SNAPSHOT
}

function hasWindow(): boolean {
  return typeof window !== 'undefined'
}

/** Captures the frozen legacy baseline once per page load. Safe to call repeatedly. */
export function bootstrapStats(): void {
  if (baselineBootstrapped) return
  baselineBootstrapped = true
  try {
    ensureFrozenBaseline()
  } catch {
    // Storage unavailable: guest mode falls back to live local reads.
  }
}

function deriveMigrationSnapshot(userId: string, summary: MigrationSummary): MigrationSnapshot {
  const base = {
    baselineGames: summary.baselineGameIds.length,
    unclaimedSessions: summary.unclaimedSessions,
    needsConfirm: false,
    retryable: false,
    busy: false,
    updatedAt: Date.now(),
  }
  // Nothing left to import or claim for this account: complete, even when the
  // device was originally linked to a different account (explicitly confirmed
  // accounts must not be asked to confirm again on every hydrate).
  if (!summary.needsAction) {
    return {
      ...base,
      phase: 'complete',
      message: summary.importedForCurrentBaseline
        ? 'Guest progress from this device is saved to your account.'
        : 'No guest progress is waiting to be imported on this device.',
    }
  }
  const owner = summary.ownerId
  const ownedByOther = Boolean(owner && owner !== userId)
  if (ownedByOther) {
    return {
      ...base,
      phase: 'confirm',
      needsConfirm: true,
      retryable: false,
      message:
        'Guest progress recorded on this device is linked to another account. You can choose to link it to this account as well.',
    }
  }
  const st = summary.importState
  const baseline = summary.baseline
  const sameBaseline = Boolean(
    st && baseline && st.baselineId === baseline.baselineId && st.deviceId === baseline.deviceId,
  )
  if (sameBaseline && st?.status === 'failed') {
    return {
      ...base,
      phase: 'failed',
      retryable: false,
      message: st.message ?? 'Guest progress on this device could not be imported. Your local data is untouched.',
    }
  }
  if (sameBaseline && st?.status === 'pending') {
    return {
      ...base,
      phase: 'pending',
      retryable: true,
      message: st.message ?? 'Guest progress is waiting to finish importing.',
    }
  }
  return {
    ...base,
    phase: 'idle',
    retryable: true,
    message: 'Guest progress on this device can be linked to your account.',
  }
}

function deriveSyncSnapshot(userId: string, previous: SyncSnapshot, cache: AccountCache | null): SyncSnapshot {
  const pending = countPending(userId, readLocalSessions(), cache)
  const syncEnabled = cache ? cache.settings.sync_enabled : true
  const lastSyncedAt = cache?.fetchedAt ?? null
  const now = Date.now()
  if (!syncEnabled) {
    return {
      phase: 'paused',
      message: 'Cloud sync is paused for this account. Progress stays on this device.',
      pending,
      syncEnabled,
      lastSyncedAt,
      busy: false,
      updatedAt: now,
    }
  }
  const keepFailure =
    previous.phase === 'offline' || previous.phase === 'auth_required' || previous.phase === 'error'
  if (keepFailure) {
    return { ...previous, pending, syncEnabled, lastSyncedAt, updatedAt: now }
  }
  if (pending > 0) {
    return {
      phase: 'idle',
      message: `${pending} ${pending === 1 ? 'session is' : 'sessions are'} waiting to sync.`,
      pending,
      syncEnabled,
      lastSyncedAt,
      busy: false,
      updatedAt: now,
    }
  }
  if (cache) {
    return {
      phase: 'synced',
      message: previous.phase === 'synced' && previous.message ? previous.message : 'Your account progress is up to date.',
      pending: 0,
      syncEnabled,
      lastSyncedAt,
      busy: false,
      updatedAt: now,
    }
  }
  return {
    phase: 'idle',
    message: 'Not synced yet.',
    pending: 0,
    syncEnabled,
    lastSyncedAt: null,
    busy: false,
    updatedAt: now,
  }
}

/** Recomputes migration/sync status from local storage without starting network work. */
export function hydrateRuntime(): void {
  const userId = authState.userId
  if (!userId || authState.loading) return
  bootstrapStats()
  const summary = getMigrationSummary(userId)
  const migration = migrationRun ? snapshot.migration : deriveMigrationSnapshot(userId, summary)
  const cache = readAccountCache(userId)
  const sync = syncRun ? snapshot.sync : deriveSyncSnapshot(userId, snapshot.sync, cache)
  patch({ migration, sync })
}

function setAuthInternal(next: RuntimeAuth): void {
  const prev = authState
  if (
    prev.configured === next.configured &&
    prev.loading === next.loading &&
    prev.userId === next.userId
  ) {
    return
  }
  const userChanged = prev.userId !== next.userId
  authState = next
  if (userChanged) {
    authGeneration += 1
    migrationRun = null
    syncRun = null
    syncQueued = false
  }
  setActiveUserId(next.loading ? null : next.userId)
  if (hasWindow()) installGlobals()
  bootstrapStats()

  if (userChanged) {
    if (!next.userId || !next.configured) {
      patch({ migration: makeInitialMigration(), sync: makeInitialSync(), toggleBusy: false })
    } else {
      patch({
        migration: makeInitialMigration(),
        sync: makeInitialSync(),
        toggleBusy: false,
      })
      hydrateRuntime()
    }
  } else if (!authState.loading) {
    hydrateRuntime()
  }

  if (next.configured && !next.loading && next.userId) {
    const gen = authGeneration
    const phase = snapshot.migration.phase
    const owner = readDeviceOwner()
    const shouldAutoRun =
      phase === 'idle' || (phase === 'pending' && snapshot.migration.retryable && owner === next.userId)
    if (shouldAutoRun) {
      void runMigrationInternal(next.userId, 'auto', gen)
    } else {
      requestSync('auth')
    }
  }
}

/** Called by the `<StatsRuntime />` bridge whenever auth state changes. */
export function syncRuntimeAuth(next: RuntimeAuth): void {
  setAuthInternal(next)
}

function runMigrationInternal(
  userId: string,
  mode: 'auto' | 'confirm' | 'retry',
  gen: number,
): Promise<void> {
  if (migrationRun) return migrationRun
  const supabase = getSupabaseBrowserClient()
  if (!supabase) return Promise.resolve()

  bootstrapStats()
  const summary = getMigrationSummary(userId)
  const base = {
    baselineGames: summary.baselineGameIds.length,
    unclaimedSessions: summary.unclaimedSessions,
    updatedAt: Date.now(),
    busy: false,
    needsConfirm: false,
    retryable: false,
  }

  if (!summary.baseline) {
    patch({ migration: { ...base, phase: 'skipped', message: 'No guest records were found on this device.' } })
    return Promise.resolve()
  }
  if (!summary.needsAction) {
    patch({
      migration: {
        ...base,
        phase: 'complete',
        message: summary.importedForCurrentBaseline
          ? 'Guest progress from this device is saved to your account.'
          : 'No guest progress is waiting to be imported on this device.',
      },
    })
    return Promise.resolve()
  }

  if (mode === 'auto') {
    const owner = readDeviceOwner()
    if (owner && owner !== userId) {
      patch({
        migration: {
          ...base,
          phase: 'confirm',
          needsConfirm: true,
          message:
            'Guest progress recorded on this device is linked to another account. You can choose to link it to this account as well.',
        },
      })
      return Promise.resolve()
    }
  }
  if (!readDeviceOwner()) setDeviceOwner(userId)

  patch({
    migration: {
      ...base,
      phase: 'importing',
      busy: true,
      message:
        summary.baselineGameIds.length > 0
          ? `Linking guest progress for ${summary.baselineGameIds.length} ${summary.baselineGameIds.length === 1 ? 'game' : 'games'} to your account…`
          : 'Linking guest sessions on this device to your account…',
    },
  })

  const task = (async () => {
    let result: MigrationResult
    try {
      result = await runLegacyImport(supabase, userId, { baseline: summary.baseline })
    } catch {
      result = {
        status: 'pending',
        message: 'Could not reach the server. Guest stats are still saved on this device.',
        retryable: true,
      }
    }
    if (gen !== authGeneration) return
    const fresh = getMigrationSummary(userId)
    const freshBase = {
      baselineGames: fresh.baselineGameIds.length,
      unclaimedSessions: fresh.unclaimedSessions,
      updatedAt: Date.now(),
      busy: false,
      needsConfirm: false,
    }
    if (result.status === 'complete' || result.status === 'already_complete') {
      patch({ migration: { ...freshBase, phase: 'complete', message: result.message, retryable: false } })
    } else if (result.status === 'pending') {
      patch({ migration: { ...freshBase, phase: 'pending', message: result.message, retryable: result.retryable !== false } })
    } else if (result.status === 'failed') {
      patch({ migration: { ...freshBase, phase: 'failed', message: result.message, retryable: false } })
    } else {
      patch({ migration: { ...freshBase, phase: 'skipped', message: result.message, retryable: false } })
    }
  })()

  migrationRun = task
  return task.finally(() => {
    if (migrationRun === task) migrationRun = null
    if (gen === authGeneration && authState.userId === userId) {
      hydrateRuntime()
      if (snapshot.migration.phase === 'complete') requestSync('migration')
    }
  })
}

/** Explicit user confirmation: link guest progress on this device to the signed-in account. */
export function confirmMigration(): Promise<void> {
  const userId = authState.userId
  if (!userId) return Promise.resolve()
  return runMigrationInternal(userId, 'confirm', authGeneration)
}

/** Manual retry for a pending import. */
export function retryMigration(): Promise<void> {
  const userId = authState.userId
  if (!userId) return Promise.resolve()
  return runMigrationInternal(userId, 'retry', authGeneration)
}

export function requestSync(trigger: string = 'manual'): Promise<void> {
  void trigger
  const userId = authState.userId
  if (!userId || !authState.configured) return Promise.resolve()
  if (syncRun) {
    syncQueued = true
    return syncRun
  }
  const supabase = getSupabaseBrowserClient()
  if (!supabase) return Promise.resolve()
  const gen = authGeneration
  const childGen = gen
  lastSyncAttempt = Date.now()
  patch({
    sync: {
      ...snapshot.sync,
      phase: 'syncing',
      busy: true,
      message: 'Syncing with your account…',
      updatedAt: Date.now(),
    },
  })

  const task = (async () => {
    let outcome: SyncOutcome
    try {
      outcome = await syncAccount(userId, {
        adapter: createSupabaseStatsAdapter(supabase),
        readCache: (uid) => {
          // Never leak a previous account's cache into a new session.
          return uid === userId ? readAccountCache(uid) : null
        },
        writeCache: (uid, cache) => {
          if (uid !== userId || gen !== authGeneration) return false
          return writeAccountCache(uid, cache)
        },
      })
    } catch {
      outcome = {
        status: 'error',
        pending: snapshot.sync.pending,
        pushed: 0,
        message: 'Cloud sync failed. Your progress is still saved on this device.',
        at: new Date().toISOString(),
        settings: null,
        cache: null,
      }
    }
    if (gen !== authGeneration) return
    const phase: SyncPhase =
      outcome.status === 'synced'
        ? 'synced'
        : outcome.status === 'paused'
          ? 'paused'
          : outcome.status === 'offline'
            ? 'offline'
            : outcome.status === 'auth_required'
              ? 'auth_required'
              : 'error'
    patch({
      sync: {
        phase,
        message: outcome.message,
        pending: outcome.pending,
        syncEnabled: outcome.settings?.sync_enabled ?? snapshot.sync.syncEnabled,
        lastSyncedAt:
          outcome.status === 'synced'
            ? outcome.at
            : (outcome.cache?.fetchedAt ?? snapshot.sync.lastSyncedAt),
        busy: false,
        updatedAt: Date.now(),
      },
    })
  })()

  syncRun = task
  void task.finally(() => {
    if (syncRun === task) syncRun = null
    if (childGen === authGeneration && syncQueued) {
      syncQueued = false
      const pending = snapshot.sync.pending
      const shouldRetry =
        pending > 0 &&
        snapshot.sync.phase !== 'auth_required' &&
        snapshot.sync.phase !== 'paused'
      if (shouldRetry) requestSync('queued')
    }
  })
  return task
}

/** Toggles cloud sync for the signed-in account (persists in user_settings). */
export async function toggleCloudSync(
  enabled: boolean,
): Promise<{ ok: boolean; message: string }> {
  const userId = authState.userId
  if (!userId) return { ok: false, message: 'Sign in to change cloud sync settings.' }
  const supabase = getSupabaseBrowserClient()
  if (!supabase) return { ok: false, message: 'Cloud sync is not configured on this deployment.' }
  if (snapshot.toggleBusy) return { ok: false, message: 'Please wait…' }
  const gen = authGeneration
  patch({ toggleBusy: true })
  let result: { ok: boolean; message: string }
  try {
    result = await updateSyncEnabled(userId, enabled, {
      adapter: createSupabaseStatsAdapter(supabase),
    })
  } catch {
    result = { ok: false, message: 'Could not save the sync setting. Check your connection and try again.' }
  }
  if (gen !== authGeneration) return result
  const cache = readAccountCache(userId)
  const syncPatch = result.ok
    ? {
        phase: (enabled && (cache?.settings.sync_enabled ?? true) ? 'syncing' : 'paused') as SyncPhase,
        message: result.message,
        syncEnabled: enabled,
        pending: countPending(userId, readLocalSessions(), cache),
        updatedAt: Date.now(),
      }
    : { message: snapshot.sync.message, updatedAt: Date.now() }
  patch({
    toggleBusy: false,
    sync: { ...snapshot.sync, ...syncPatch },
  })
  if (result.ok && enabled) requestSync('toggle')
  return result
}

/** Records a finished round through the statistics service and schedules sync. */
export function recordGameResult(input: SessionInput): RecordResult {
  const result = recordResult(input)
  if (result.ok && !result.duplicate) {
    const userId = authState.userId
    if (userId && result.session.claimedBy === userId && !syncRun) {
      scheduleSyncCheck()
    }
  }
  return result
}

function scheduleSyncCheck(): void {
  if (statsDebounce) clearTimeout(statsDebounce)
  statsDebounce = setTimeout(() => {
    statsDebounce = null
    if (!authState.userId || authState.loading || authState.configured === false) return
    if (migrationRun) return
    hydrateRuntime()
    if (syncRun) return
    const pending = snapshot.sync.pending
    const phase = snapshot.sync.phase
    if (pending > 0 && phase !== 'auth_required' && phase !== 'paused') {
      requestSync('stats')
    }
  }, 200)
}

function installGlobals(): void {
  if (globalsInstalled || !hasWindow()) return
  globalsInstalled = true

  const unsubStats = subscribeStatsChanges(() => {
    if (!authState.userId || authState.loading) return
    scheduleSyncCheck()
  })

  const onOnline = () => {
    if (!authState.userId || !authState.configured) return
    const gen = authGeneration
    const userId = authState.userId
    if (
      snapshot.migration.phase === 'pending' &&
      snapshot.migration.retryable &&
      readDeviceOwner() === userId
    ) {
      void runMigrationInternal(userId, 'retry', gen)
    } else {
      requestSync('online')
    }
  }
  window.addEventListener('online', onOnline)

  const refreshFromFocus = (source: string) => {
    if (!authState.userId || !authState.configured || authState.loading) return
    if (document.visibilityState === 'hidden' && source === 'visibility') return
    hydrateRuntime()
    const sync = snapshot.sync
    const needsSync =
      !sync.busy &&
      !syncRun &&
      sync.phase !== 'auth_required' &&
      sync.phase !== 'paused' &&
      sync.phase !== 'syncing' &&
      (sync.pending > 0 || sync.phase === 'offline' || sync.phase === 'error' || sync.phase === 'idle') &&
      Date.now() - lastSyncAttempt > 3000
    if (needsSync) requestSync(source)
    if (
      !migrationRun &&
      snapshot.migration.phase === 'pending' &&
      snapshot.migration.retryable &&
      readDeviceOwner() === authState.userId
    ) {
      void runMigrationInternal(authState.userId, 'retry', authGeneration)
    }
  }

  const onFocus = () => refreshFromFocus('focus')
  const onVisibility = () => {
    if (!document.hidden) refreshFromFocus('visibility')
  }
  window.addEventListener('focus', onFocus)
  document.addEventListener('visibilitychange', onVisibility)

  const interval = setInterval(() => {
    if (!authState.userId || authState.loading) return
    const sync = snapshot.sync
    const shouldRetry =
      !sync.busy &&
      !syncRun &&
      sync.phase !== 'auth_required' &&
      sync.phase !== 'paused' &&
      sync.phase !== 'syncing' &&
      (sync.pending > 0 || sync.phase === 'offline' || sync.phase === 'error')
    if (shouldRetry && Date.now() - lastSyncAttempt > 15000) requestSync('interval')
  }, 60_000)
  // Never keep non-browser test runners alive because of the retry timer.
  const maybeUnref = interval as unknown as { unref?: () => void }
  if (typeof maybeUnref.unref === 'function') maybeUnref.unref()

  runtimeCleanup = () => {
    unsubStats()
    window.removeEventListener('online', onOnline)
    window.removeEventListener('focus', onFocus)
    document.removeEventListener('visibilitychange', onVisibility)
    clearInterval(interval)
  }
}

/** Test helper: resets module state between unit tests. */
export function resetRuntimeForTests(): void {
  runtimeCleanup?.()
  runtimeCleanup = null
  authState = { configured: false, loading: true, userId: null }
  authGeneration = 0
  baselineBootstrapped = false
  globalsInstalled = false
  migrationRun = null
  syncRun = null
  syncQueued = false
  lastSyncAttempt = 0
  if (statsDebounce) clearTimeout(statsDebounce)
  statsDebounce = null
  setActiveUserId(null)
  snapshot = { migration: makeInitialMigration(), sync: makeInitialSync(), toggleBusy: false }
  listeners.clear()
}

/** Exposed for selectors/tests that need the current frozen baseline directly. */
export function currentFrozenBaseline() {
  return readFrozenBaseline()
}
