import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { mergeBaselines } from '@/lib/stats/baseline'
import type { CloudAdapter, CloudSnapshot } from '@/lib/stats/cloud-adapter'
import type { AccountSettings, CachedAchievement } from '@/lib/stats/store'
import {
  GAME_IDS,
  type FrozenBaseline,
  type GameBaselines,
  type GameId,
  type GameSession,
  type JsonObject,
  type LocalGameSession,
  type StatBaseline,
} from '@/lib/stats/types'
import { isPlainObject, isValidBaseline, isValidGameBaselines } from '@/lib/stats/validators'

export const USER_A = '11111111-1111-4111-8111-111111111111'
export const USER_B = '22222222-2222-4222-8222-222222222222'
export const USER_C = '33333333-3333-4333-8333-333333333333'

export function uuid(n: number): string {
  return `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`
}

/** Local-time ISO string (month is 1-based) so date bucketing is timezone-safe in tests. */
export function localIso(year: number, month: number, day: number, hour = 12, minute = 0): string {
  return new Date(year, month - 1, day, hour, minute, 0, 0).toISOString()
}

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

// --- Session builders -------------------------------------------------------

let sessionCounter = 0

export function makeSession(overrides: Partial<GameSession> = {}): GameSession {
  sessionCounter += 1
  return {
    clientId: uuid(9000 + sessionCounter),
    gameId: 'wordle',
    outcome: 'win',
    mode: 'daily',
    score: null,
    durationMs: 60_000,
    endedAt: localIso(2026, 5, 20),
    details: {},
    ...overrides,
  }
}

export function makeLocalSession(
  session: GameSession,
  claimedBy: string | null = null,
  recordedAt?: string,
): LocalGameSession {
  return {
    ...session,
    recordedAt: recordedAt ?? session.endedAt,
    claimedBy,
  }
}

export function makeBaseline(overrides: Partial<StatBaseline> = {}): StatBaseline {
  return { max: {}, min: {}, sum: {}, ...overrides }
}

export function makeFrozenBaseline(overrides: Partial<FrozenBaseline> = {}): FrozenBaseline {
  return {
    version: 1,
    baselineId: uuid(700),
    deviceId: uuid(701),
    capturedAt: localIso(2026, 5, 1, 9),
    games: {
      wordle: {
        max: { has_data: 1, 'daily.best': 4, 'daily.streak': 2, 'daily.last_win': 20 },
        min: {},
        sum: { 'daily.played': 7, 'daily.won': 5, 'daily.total': 22, 'daily.dist.1': 2, 'daily.dist.2': 3 },
      },
      '2048': {
        max: { has_data: 1, best: 2048 },
        min: {},
        sum: { hist_len: 10 },
      },
    },
    ...overrides,
  }
}

// --- Fake cloud adapter -----------------------------------------------------

export interface FakeCloudCalls {
  fetch: number
  pushSessions: GameSession[][]
  pushAchievements: { achievementId: string; progress: JsonObject }[][]
  updateSettings: AccountSettings[]
}

type FailureSource<Args extends unknown[]> =
  | ((...args: Args) => unknown)
  | { message?: string; code?: string }
  | null

export interface FakeCloudFailures {
  fetch: unknown
  pushSessions: FailureSource<[GameSession[], number]>
  pushAchievements: FailureSource<[{ achievementId: string; progress: JsonObject }[], number]>
  updateSettings: FailureSource<[AccountSettings, number]>
}

/** A failure can be a plain error value or a function of the call arguments. */
function resolveFailure(failure: unknown, ...args: unknown[]): unknown {
  if (typeof failure === 'function') return (failure as (...a: unknown[]) => unknown)(...args)
  return failure ?? null
}

export interface FakeCloud {
  state: CloudSnapshot
  calls: FakeCloudCalls
  failures: FakeCloudFailures
  adapter: CloudAdapter
}

export function createFakeCloud(initial: Partial<CloudSnapshot> = {}): FakeCloud {
  const state: CloudSnapshot = {
    baseline: initial.baseline ?? {},
    sessions: initial.sessions ?? [],
    achievements: initial.achievements ?? [],
    settings: initial.settings ?? { sync_enabled: true },
  }
  const calls: FakeCloudCalls = { fetch: 0, pushSessions: [], pushAchievements: [], updateSettings: [] }
  const failures: FakeCloudFailures = {
    fetch: null,
    pushSessions: null,
    pushAchievements: null,
    updateSettings: null,
  }

  const adapter: CloudAdapter = {
    async fetchAccount(_userId) {
      calls.fetch += 1
      if (failures.fetch) return { data: null, error: failures.fetch }
      return { data: clone(state), error: null }
    },
    async pushSessions(_userId, sessions) {
      calls.pushSessions.push(clone(sessions))
      const error = resolveFailure(failures.pushSessions, sessions, calls.pushSessions.length)
      if (error) return { error }
      for (const s of sessions) {
        if (!state.sessions.some((x) => x.clientId.toLowerCase() === s.clientId.toLowerCase())) {
          state.sessions.push(clone(s))
        }
      }
      return { error: null }
    },
    async pushAchievements(_userId, achievements) {
      calls.pushAchievements.push(clone(achievements))
      const error = resolveFailure(failures.pushAchievements, achievements, calls.pushAchievements.length)
      if (error) return { error }
      const existing = new Set(state.achievements.map((a) => a.achievementId))
      for (const a of achievements) {
        if (!existing.has(a.achievementId)) {
          state.achievements.push({ achievementId: a.achievementId, unlockedAt: new Date().toISOString(), progress: a.progress })
          existing.add(a.achievementId)
        }
      }
      return { error: null }
    },
    async updateSettings(_userId, settings) {
      calls.updateSettings.push(clone(settings))
      const error = resolveFailure(failures.updateSettings, settings, calls.updateSettings.length)
      if (error) return { error }
      state.settings = clone(settings)
      return { error: null }
    },
  }

  return { state, calls, failures, adapter }
}

// --- Fake Supabase client ---------------------------------------------------

export interface FakeReceiptRow {
  user_id: string
  device_id: string
  baseline_id: string
  baseline: unknown
  imported_at: string
}

export interface FakeProgressRow {
  user_id: string
  game_id: string
  baseline: StatBaseline
}

export interface FakeServerSessionRow {
  user_id: string
  client_id: string
  game_id: GameId
  outcome: string
  mode: string
  score: number | null
  duration_ms: number | null
  ended_at: string
  details: JsonObject
  created_at: string
}

export interface FakeServerAchievementRow {
  user_id: string
  achievement_id: string
  unlocked_at: string
  progress: JsonObject
}

export interface FakeSupabaseCalls {
  rpc: { name: string; args: Record<string, unknown> }[]
  selects: { table: string; columns: string }[]
  upserts: { table: string; rows: Record<string, unknown>[]; options: Record<string, unknown> }[]
}

export interface FakeSupabaseControl {
  userId: string | null
  networkDown: boolean
  rpcError: unknown
  /** When set, the RPC waits for this promise before running. */
  rpcGate: Promise<void> | null
  receiptReadError: unknown
  receiptHidden: boolean
  receiptBaselineOverride: string | null
  progressReadError: unknown
  hiddenProgressGame: string | null
  downgradedProgressGame: string | null
  corruptProgressGame: string | null
  sessionsReadError: unknown
  achievementsReadError: unknown
  settingsReadError: unknown
  pushSessionsError: unknown | ((rows: Record<string, unknown>[]) => unknown)
  pushAchievementsError: unknown | ((rows: Record<string, unknown>[]) => unknown)
  updateSettingsError: unknown | ((row: Record<string, unknown>) => unknown)
  calls: FakeSupabaseCalls
  legacyImports: FakeReceiptRow[]
  gameProgress: FakeProgressRow[]
  gameSessions: FakeServerSessionRow[]
  achievements: FakeServerAchievementRow[]
  userSettings: { user_id: string; settings: JsonObject }[]
  client: SupabaseClient<Database>
}

interface Filter {
  kind: 'eq' | 'in'
  column: string
  value: unknown
}

const NETWORK_ERROR = { message: 'TypeError: Failed to fetch' }

function matches(row: Record<string, unknown>, filters: Filter[]): boolean {
  return filters.every((f) => {
    if (f.kind === 'eq') return row[f.column] === f.value
    return Array.isArray(f.value) && f.value.includes(row[f.column])
  })
}

function isUuidString(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}

/**
 * In-memory Supabase stand-in covering the queries used by `migration.ts` and
 * `supabase-adapter.ts`. The RPC mirrors the SQL function in 0002: validate
 * everything first, insert the receipt, merge baselines, idempotent per
 * (user, device).
 */
export function createFakeSupabase(userId: string | null = null): FakeSupabaseControl {
  const control: FakeSupabaseControl = {
    userId,
    networkDown: false,
    rpcError: null,
    rpcGate: null,
    receiptReadError: null,
    receiptHidden: false,
    receiptBaselineOverride: null,
    progressReadError: null,
    hiddenProgressGame: null,
    downgradedProgressGame: null,
    corruptProgressGame: null,
    sessionsReadError: null,
    achievementsReadError: null,
    settingsReadError: null,
    pushSessionsError: null,
    pushAchievementsError: null,
    updateSettingsError: null,
    calls: { rpc: [], selects: [], upserts: [] },
    legacyImports: [],
    gameProgress: [],
    gameSessions: [],
    achievements: [],
    userSettings: [],
    client: null as unknown as SupabaseClient<Database>,
  }

  const now = () => new Date().toISOString()

  async function runRpc(name: string, rawArgs: Record<string, unknown>) {
    control.calls.rpc.push({ name, args: clone(rawArgs) })
    if (control.rpcGate) await control.rpcGate
    if (control.networkDown) return { data: null, error: NETWORK_ERROR }
    if (control.rpcError) return { data: null, error: control.rpcError }
    if (name !== 'import_guest_progress') {
      return { data: null, error: { message: `unknown function ${name}` } }
    }

    const uid = control.userId
    if (!uid) return { data: null, error: { code: '42501', message: 'not_authenticated' } }

    const device = rawArgs.p_device_id
    const baselineId = rawArgs.p_baseline_id
    const games = rawArgs.p_games
    if (!isUuidString(device) || !isUuidString(baselineId)) {
      return { data: null, error: { code: '22023', message: 'invalid_arguments' } }
    }
    if (!isPlainObject(games)) {
      return { data: null, error: { code: '22023', message: 'invalid_games' } }
    }
    const keys = Object.keys(games)
    if (keys.length < 1 || keys.length > GAME_IDS.length) {
      return { data: null, error: { code: '22023', message: 'invalid_games' } }
    }
    for (const key of keys) {
      if (!(GAME_IDS as readonly string[]).includes(key) || !isValidBaseline(games[key])) {
        return { data: null, error: { code: '22023', message: 'invalid_games' } }
      }
    }

    // --- everything validated; writes below are all-or-nothing ---
    const existing = control.legacyImports.find((r) => r.user_id === uid && r.device_id === device)
    if (existing) {
      if (existing.baseline_id === baselineId) {
        return { data: { status: 'already_imported', baseline_id: existing.baseline_id }, error: null }
      }
      return { data: null, error: { code: 'VL002', message: 'baseline_mismatch' } }
    }

    const gamesInput = games as GameBaselines
    control.legacyImports.push({
      user_id: uid,
      device_id: device,
      baseline_id: baselineId,
      baseline: clone(gamesInput),
      imported_at: now(),
    })
    for (const key of keys) {
      const gameId = key as GameId
      const incoming = gamesInput[gameId]!
      const row = control.gameProgress.find((r) => r.user_id === uid && r.game_id === gameId)
      if (row) row.baseline = mergeBaselines(row.baseline, incoming)
      else control.gameProgress.push({ user_id: uid, game_id: gameId, baseline: clone(incoming) })
    }
    return {
      data: { status: 'imported', baseline_id: baselineId, games: keys },
      error: null,
    }
  }

  function executeUpsert(table: string, rows: Record<string, unknown>[], options: Record<string, unknown>) {
    control.calls.upserts.push({ table, rows: clone(rows), options: clone(options) })
    if (control.networkDown) return { data: null, error: NETWORK_ERROR }

    if (table === 'game_sessions') {
      const err = typeof control.pushSessionsError === 'function' ? control.pushSessionsError(rows) : control.pushSessionsError
      if (err) return { data: null, error: err }
      for (const row of rows) {
        const exists = control.gameSessions.some(
          (r) => r.user_id === row.user_id && r.client_id === row.client_id,
        )
        if (exists && options.ignoreDuplicates) continue
        const entry: FakeServerSessionRow = {
          user_id: String(row.user_id),
          client_id: String(row.client_id),
          game_id: row.game_id as GameId,
          outcome: String(row.outcome),
          mode: String(row.mode),
          score: (row.score as number | null) ?? null,
          duration_ms: (row.duration_ms as number | null) ?? null,
          ended_at: String(row.ended_at),
          details: clone((row.details as JsonObject) ?? {}),
          created_at: now(),
        }
        const idx = control.gameSessions.findIndex(
          (r) => r.user_id === entry.user_id && r.client_id === entry.client_id,
        )
        if (idx >= 0) control.gameSessions[idx] = entry
        else control.gameSessions.push(entry)
      }
      return { data: null, error: null }
    }

    if (table === 'achievements') {
      const err =
        typeof control.pushAchievementsError === 'function'
          ? control.pushAchievementsError(rows)
          : control.pushAchievementsError
      if (err) return { data: null, error: err }
      for (const row of rows) {
        const exists = control.achievements.some(
          (r) => r.user_id === row.user_id && r.achievement_id === row.achievement_id,
        )
        if (exists && options.ignoreDuplicates) continue
        control.achievements.push({
          user_id: String(row.user_id),
          achievement_id: String(row.achievement_id),
          unlocked_at: now(),
          progress: clone((row.progress as JsonObject) ?? {}),
        })
      }
      return { data: null, error: null }
    }

    if (table === 'user_settings') {
      const row = rows[0] ?? {}
      const err =
        typeof control.updateSettingsError === 'function'
          ? control.updateSettingsError(row)
          : control.updateSettingsError
      if (err) return { data: null, error: err }
      const existing = control.userSettings.find((r) => r.user_id === row.user_id)
      if (existing) existing.settings = clone((row.settings as JsonObject) ?? {})
      else control.userSettings.push({ user_id: String(row.user_id), settings: clone((row.settings as JsonObject) ?? {}) })
      return { data: null, error: null }
    }

    return { data: null, error: { message: `unexpected upsert on ${table}` } }
  }

  function executeSelect(table: string, columns: string, filters: Filter[], orders: { column: string; ascending: boolean }[]) {
    if (control.networkDown) return { data: null, error: NETWORK_ERROR }

    if (table === 'legacy_imports') {
      if (control.receiptReadError) return { data: null, error: control.receiptReadError }
      if (control.receiptHidden) return { data: [], error: null }
      let rows = control.legacyImports.filter((r) => matches(r as unknown as Record<string, unknown>, filters))
      if (control.receiptBaselineOverride) {
        rows = rows.map((r) => ({ ...r, baseline_id: control.receiptBaselineOverride! }))
      }
      return { data: clone(rows), error: null }
    }

    if (table === 'game_progress') {
      if (control.progressReadError) return { data: null, error: control.progressReadError }
      let rows: { user_id: string; game_id: string; baseline: unknown }[] = control.gameProgress.filter((r) =>
        matches(r as unknown as Record<string, unknown>, filters),
      )
      if (control.hiddenProgressGame) rows = rows.filter((r) => r.game_id !== control.hiddenProgressGame)
      const mappedRows = rows.map((r) => {
        if (r.game_id === control.corruptProgressGame) {
          return { user_id: r.user_id, game_id: r.game_id, baseline: { max: 'nope', min: {}, sum: {} } }
        }
        if (r.game_id === control.downgradedProgressGame) {
          return { user_id: r.user_id, game_id: r.game_id, baseline: { max: {}, min: {}, sum: {} } }
        }
        return r
      })
      return { data: clone(mappedRows), error: null }
    }

    if (table === 'game_sessions') {
      if (control.sessionsReadError) return { data: null, error: control.sessionsReadError }
      let rows = control.gameSessions.filter((r) => matches(r as unknown as Record<string, unknown>, filters))
      for (const order of [...orders].reverse()) {
        rows = [...rows].sort((a, b) => {
          const av = String((a as unknown as Record<string, unknown>)[order.column] ?? '')
          const bv = String((b as unknown as Record<string, unknown>)[order.column] ?? '')
          return order.ascending ? av.localeCompare(bv) : bv.localeCompare(av)
        })
      }
      const mapped = rows.map((r) => ({
        client_id: r.client_id,
        game_id: r.game_id,
        outcome: r.outcome,
        mode: r.mode,
        score: r.score,
        duration_ms: r.duration_ms,
        ended_at: r.ended_at,
        details: r.details,
        created_at: r.created_at,
      }))
      return { data: clone(mapped), error: null }
    }

    if (table === 'achievements') {
      if (control.achievementsReadError) return { data: null, error: control.achievementsReadError }
      const rows = control.achievements
        .filter((r) => matches(r as unknown as Record<string, unknown>, filters))
        .map((r) => ({ achievement_id: r.achievement_id, unlocked_at: r.unlocked_at, progress: r.progress }))
      return { data: clone(rows), error: null }
    }

    if (table === 'user_settings') {
      if (control.settingsReadError) return { data: null, error: control.settingsReadError }
      const rows = control.userSettings
        .filter((r) => matches(r as unknown as Record<string, unknown>, filters))
        .map((r) => ({ settings: r.settings }))
      return { data: clone(rows), error: null }
    }

    return { data: [], error: null }
  }

  function from(table: string) {
    return {
      select(columns: string) {
        control.calls.selects.push({ table, columns })
        const filters: Filter[] = []
        const orders: { column: string; ascending: boolean }[] = []
        const exec = () => executeSelect(table, columns, filters, orders)
        const builder = {
          eq(column: string, value: unknown) {
            filters.push({ kind: 'eq', column, value })
            return builder
          },
          in(column: string, values: unknown[]) {
            filters.push({ kind: 'in', column, value: values })
            return builder
          },
          order(column: string, opts: { ascending?: boolean } = {}) {
            orders.push({ column, ascending: opts.ascending !== false })
            return builder
          },
          limit() {
            return builder
          },
          async maybeSingle() {
            const result = exec()
            if (result.error) return { data: null, error: result.error }
            const rows = result.data ?? []
            return { data: rows.length > 0 ? rows[0] : null, error: null }
          },
          async single() {
            return builder.maybeSingle()
          },
          then<TResult1 = unknown, TResult2 = never>(
            onfulfilled?: ((value: { data: unknown; error: unknown }) => TResult1 | PromiseLike<TResult1>) | null,
            onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
          ) {
            return Promise.resolve().then(exec).then(onfulfilled, onrejected)
          },
        }
        return builder
      },
      upsert(rows: Record<string, unknown> | Record<string, unknown>[], options: Record<string, unknown> = {}) {
        const list = Array.isArray(rows) ? rows : [rows]
        const result = executeUpsert(table, list, options)
        return Promise.resolve(result)
      },
    }
  }

  const client = {
    from,
    rpc(name: string, args: Record<string, unknown>) {
      return runRpc(name, args ?? {})
    },
  }

  control.client = client as unknown as SupabaseClient<Database>
  return control
}

/** Parses a JSON-column payload submitted through the adapter. */
export function serverSnapshot(control: FakeSupabaseControl, userId: string): CloudSnapshot {
  const baseline: GameBaselines = {}
  for (const row of control.gameProgress) {
    if (row.user_id === userId && isValidGameBaselines({ [row.game_id]: row.baseline })) {
      baseline[row.game_id as GameId] = clone(row.baseline)
    }
  }
  const achievements: CachedAchievement[] = control.achievements
    .filter((a) => a.user_id === userId)
    .map((a) => ({ achievementId: a.achievement_id, unlockedAt: a.unlocked_at, progress: clone(a.progress) }))
  const settingsRow = control.userSettings.find((s) => s.user_id === userId)
  return {
    baseline,
    sessions: control.gameSessions
      .filter((s) => s.user_id === userId)
      .map((s) => ({
        clientId: s.client_id,
        gameId: s.game_id,
        outcome: s.outcome as GameSession['outcome'],
        mode: s.mode as GameSession['mode'],
        score: s.score,
        durationMs: s.duration_ms,
        endedAt: s.ended_at,
        details: clone(s.details),
        syncedAt: s.created_at,
      })),
    achievements,
    settings: {
      sync_enabled: !(settingsRow && settingsRow.settings.sync_enabled === false),
    },
  }
}
