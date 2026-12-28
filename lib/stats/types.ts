/**
 * Shared statistics domain model. Pure types and constants only, safe to
 * import from server, client, and tests.
 */

export const GAME_IDS = [
  'wordle',
  'sudoku',
  'minesweeper',
  'signal',
  'dropfour',
  'echo',
  '2048',
  'blackjack',
  'verbal-memory',
  'number-memory',
  'visual-memory',
] as const

export type GameId = (typeof GAME_IDS)[number]

export const GAME_ID_SET: ReadonlySet<string> = new Set(GAME_IDS)

export const SESSION_OUTCOMES = ['win', 'loss', 'draw', 'complete', 'score'] as const
export type SessionOutcome = (typeof SESSION_OUTCOMES)[number]

export const SESSION_MODES = ['daily', 'practice', 'campaign', 'endless', 'solo', 'free'] as const
export type SessionMode = (typeof SESSION_MODES)[number]

export type JsonPrimitive = string | number | boolean | null
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue }
export type JsonObject = { [key: string]: JsonValue }

/** A finished round as emitted by a game. `clientId` is generated once locally. */
export interface GameSession {
  clientId: string
  gameId: GameId
  outcome: SessionOutcome
  mode: SessionMode
  score: number | null
  durationMs: number | null
  endedAt: string
  details: JsonObject
}

/** Locally persisted session with ownership metadata for multi-account devices. */
export interface LocalGameSession extends GameSession {
  recordedAt: string
  /** Account that claimed this session; null while it belongs to the guest. */
  claimedBy: string | null
}

/** Flat, mergeable legacy aggregate maps. */
export interface StatBaseline {
  max: Record<string, number>
  min: Record<string, number>
  sum: Record<string, number>
}

export type GameBaselines = Partial<Record<GameId, StatBaseline>>

export interface FrozenBaseline {
  version: 1
  baselineId: string
  deviceId: string
  capturedAt: string
  games: GameBaselines
}

export const SESSION_LIMITS = {
  maxDetailBytes: 2048,
  maxDetailDepth: 4,
  maxDetailKeys: 32,
  maxStringLength: 200,
  maxArrayLength: 64,
  maxScore: 1_000_000_000_000,
  maxDurationMs: 86_400_000,
  minEndedAtMs: Date.UTC(2020, 0, 1),
  maxEndedAtMs: Date.UTC(2100, 0, 1),
} as const

export function emptyBaseline(): StatBaseline {
  return { max: {}, min: {}, sum: {} }
}

export function emptyBaselines(): GameBaselines {
  return {}
}
