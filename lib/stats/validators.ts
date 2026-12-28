import {
  GAME_IDS,
  GAME_ID_SET,
  SESSION_LIMITS,
  SESSION_MODES,
  SESSION_OUTCOMES,
  type FrozenBaseline,
  type GameBaselines,
  type GameId,
  type GameSession,
  type JsonObject,
  type JsonValue,
  type LocalGameSession,
  type SessionMode,
  type SessionOutcome,
  type StatBaseline,
} from './types'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const METRIC_KEY_RE = /^[A-Za-z0-9_.]{1,64}$/
const OUTCOME_SET: ReadonlySet<string> = new Set(SESSION_OUTCOMES)
const MODE_SET: ReadonlySet<string> = new Set(SESSION_MODES)
const MAX_BASELINE_KEYS = 128
const MAX_BASELINE_VALUE = 1_000_000_000_000_000

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value)
}

export function isGameId(value: unknown): value is GameId {
  return typeof value === 'string' && GAME_ID_SET.has(value)
}

export function isSessionOutcome(value: unknown): value is SessionOutcome {
  return typeof value === 'string' && OUTCOME_SET.has(value)
}

export function isSessionMode(value: unknown): value is SessionMode {
  return typeof value === 'string' && MODE_SET.has(value)
}

function isBaselineNumber(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= MAX_BASELINE_VALUE
  )
}

export function isValidBaselineMap(value: unknown): value is Record<string, number> {
  if (!isPlainObject(value)) return false
  const keys = Object.keys(value)
  if (keys.length > MAX_BASELINE_KEYS) return false
  for (const key of keys) {
    if (!METRIC_KEY_RE.test(key)) return false
    if (!isBaselineNumber(value[key])) return false
  }
  return true
}

export function isValidBaseline(value: unknown): value is StatBaseline {
  if (!isPlainObject(value)) return false
  const keys = Object.keys(value)
  if (keys.length !== 3) return false
  return (
    isValidBaselineMap(value.max) &&
    isValidBaselineMap(value.min) &&
    isValidBaselineMap(value.sum)
  )
}

export function isValidGameIdList(value: unknown): value is GameId[] {
  return Array.isArray(value) && value.every(isGameId) && new Set(value).size === value.length
}

export function isValidGameBaselines(value: unknown): value is GameBaselines {
  if (!isPlainObject(value)) return false
  const keys = Object.keys(value)
  if (keys.length > GAME_IDS.length) return false
  for (const key of keys) {
    if (!isGameId(key)) return false
    if (!isValidBaseline(value[key])) return false
  }
  return true
}

export function isValidFrozenBaseline(value: unknown): value is FrozenBaseline {
  if (!isPlainObject(value)) return false
  return (
    value.version === 1 &&
    isUuid(value.baselineId) &&
    isUuid(value.deviceId) &&
    typeof value.capturedAt === 'string' &&
    !Number.isNaN(Date.parse(value.capturedAt)) &&
    isValidGameBaselines(value.games)
  )
}

// --- Session validation / sanitisation -------------------------------------

function sanitizeJsonValue(value: unknown, depth: number, budget: { keys: number }): JsonValue | undefined {
  if (value === null || typeof value === 'boolean') return value
  if (typeof value === 'string') {
    return value.length > SESSION_LIMITS.maxStringLength
      ? value.slice(0, SESSION_LIMITS.maxStringLength)
      : value
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined
  }
  if (Array.isArray(value)) {
    if (depth >= SESSION_LIMITS.maxDetailDepth) return undefined
    return value
      .slice(0, SESSION_LIMITS.maxArrayLength)
      .map((item) => sanitizeJsonValue(item, depth + 1, budget))
      .filter((item): item is JsonValue => item !== undefined)
  }
  if (isPlainObject(value)) {
    if (depth >= SESSION_LIMITS.maxDetailDepth) return undefined
    const out: JsonObject = {}
    for (const [key, item] of Object.entries(value)) {
      if (budget.keys <= 0) break
      if (!/^[A-Za-z0-9_.-]{1,48}$/.test(key)) continue
      const clean = sanitizeJsonValue(item, depth + 1, budget)
      if (clean === undefined) continue
      budget.keys -= 1
      out[key] = clean
    }
    return out
  }
  return undefined
}

export function sanitizeDetails(raw: unknown): JsonObject {
  if (!isPlainObject(raw)) return {}
  const clean = sanitizeJsonValue(raw, 0, { keys: SESSION_LIMITS.maxDetailKeys })
  if (!isPlainObject(clean)) return {}
  const object = clean as JsonObject
  const bytes = new TextEncoder().encode(JSON.stringify(object)).length
  if (bytes <= SESSION_LIMITS.maxDetailBytes) return object
  // Drop detail keys until it fits rather than rejecting an otherwise valid result.
  const out: JsonObject = {}
  for (const [key, value] of Object.entries(object)) {
    out[key] = value
    const size = new TextEncoder().encode(JSON.stringify(out)).length
    if (size > SESSION_LIMITS.maxDetailBytes) {
      delete out[key]
      break
    }
  }
  return out
}

export interface SessionInput {
  gameId: string
  outcome: string
  mode: string
  score?: number | null
  durationMs?: number | null
  endedAt?: string | Date
  details?: Record<string, unknown>
  clientId?: string
}

export type SessionNormalizeResult =
  | { ok: true; session: GameSession }
  | { ok: false; error: string }

/** Validates a game-emitted result and produces a clean GameSession. */
export function normalizeSessionInput(input: SessionInput, newId?: () => string): SessionNormalizeResult {
  if (!isPlainObject(input)) return { ok: false, error: 'Session must be an object.' }
  if (!isGameId(input.gameId)) return { ok: false, error: 'Unknown game id.' }
  if (!isSessionOutcome(input.outcome)) return { ok: false, error: 'Unknown session outcome.' }
  if (!isSessionMode(input.mode)) return { ok: false, error: 'Unknown session mode.' }

  const clientId = input.clientId ?? newId?.() ?? crypto.randomUUID()
  if (!isUuid(clientId)) return { ok: false, error: 'Session client id must be a UUID.' }

  let score: number | null = null
  if (input.score !== undefined && input.score !== null) {
    if (
      typeof input.score !== 'number' ||
      !Number.isFinite(input.score) ||
      input.score < 0 ||
      input.score > SESSION_LIMITS.maxScore
    ) {
      return { ok: false, error: 'Invalid session score.' }
    }
    score = Math.round(input.score * 100) / 100
  }

  let durationMs: number | null = null
  if (input.durationMs !== undefined && input.durationMs !== null) {
    if (
      typeof input.durationMs !== 'number' ||
      !Number.isFinite(input.durationMs) ||
      input.durationMs < 0 ||
      input.durationMs > SESSION_LIMITS.maxDurationMs
    ) {
      return { ok: false, error: 'Invalid session duration.' }
    }
    durationMs = Math.round(input.durationMs)
  }

  const rawEnded = input.endedAt ?? new Date().toISOString()
  const endedDate = rawEnded instanceof Date ? rawEnded : new Date(rawEnded)
  const endedMs = endedDate.getTime()
  if (
    Number.isNaN(endedMs) ||
    endedMs < SESSION_LIMITS.minEndedAtMs ||
    endedMs > SESSION_LIMITS.maxEndedAtMs
  ) {
    return { ok: false, error: 'Invalid session end time.' }
  }

  return {
    ok: true,
    session: {
      clientId: clientId.toLowerCase(),
      gameId: input.gameId,
      outcome: input.outcome,
      mode: input.mode,
      score,
      durationMs,
      endedAt: endedDate.toISOString(),
      details: sanitizeDetails(input.details),
    },
  }
}

/** Structural validation for sessions read back from storage or Supabase. */
export function isValidGameSession(value: unknown): value is GameSession {
  if (!isPlainObject(value)) return false
  if (!isUuid(value.clientId)) return false
  if (!isGameId(value.gameId)) return false
  if (!isSessionOutcome(value.outcome)) return false
  if (!isSessionMode(value.mode)) return false
  if (value.score !== null && (typeof value.score !== 'number' || !Number.isFinite(value.score) || value.score < 0)) return false
  if (
    value.durationMs !== null &&
    (typeof value.durationMs !== 'number' || !Number.isInteger(value.durationMs) || value.durationMs < 0)
  ) {
    return false
  }
  if (typeof value.endedAt !== 'string' || Number.isNaN(Date.parse(value.endedAt))) return false
  if (!isPlainObject(value.details)) return false
  return true
}

export function isValidLocalGameSession(value: unknown): value is LocalGameSession {
  if (!isValidGameSession(value)) return false
  const candidate = value as unknown as Record<string, unknown>
  if (typeof candidate.recordedAt !== 'string' || Number.isNaN(Date.parse(candidate.recordedAt))) return false
  if (candidate.claimedBy !== null && !isUuid(candidate.claimedBy)) return false
  return true
}

/** Shape stored in the local per-user cloud cache / sessions table. */
export interface StoredCloudSession extends GameSession {
  /** Server-side created_at when available (kept for ordering only). */
  syncedAt?: string
}

export function isValidCloudSession(value: unknown): value is StoredCloudSession {
  return isValidGameSession(value)
}
