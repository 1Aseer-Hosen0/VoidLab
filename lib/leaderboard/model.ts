/**
 * Pure leaderboard model: metric definitions, formatting, standing copy and
 * response validation. No React, DOM or Supabase imports so it can be shared
 * by the client wrapper and unit tests.
 */
import { games } from '@/games/registry/game-registry'
import type { GameId } from '@/lib/stats/types'

export const LEADERBOARD_LIMIT = 50
export const LEADERBOARD_BATCH = 10

export type { GameId }

export interface LeaderboardRow {
  /** Row order across the whole board (1-based). Unique; used to cap the top 50. */
  position: number
  /** Competition rank: tied results share the same place. */
  place: number
  username: string
  value: number
  /** Integer 1–100: the share of ranked players at or below this place. */
  percentile: number
  isMe: boolean
}

export interface LeaderboardStanding {
  position: number
  place: number
  username: string
  value: number
  percentile: number
}

export interface LeaderboardBoard {
  gameId: GameId
  totalPlayers: number
  rows: LeaderboardRow[]
  me: LeaderboardStanding | null
}

// ---------------------------------------------------------------------------
// Metrics
// ---------------------------------------------------------------------------

export interface MetricValue {
  value: string
  unit: string | null
}

export interface LeaderboardMetric {
  /** Short noun phrase for the ranked figure, e.g. "Best score". */
  label: string
  /** Caption under the game title, e.g. "Ranked by best score". */
  basis: string
  format: (value: number) => MetricValue
}

function group(value: number, fractionDigits = 2): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: fractionDigits })
}

function points(value: number): MetricValue {
  return { value: group(value), unit: 'pts' }
}

function counted(value: number, one: string, many: string): MetricValue {
  return { value: group(value), unit: value === 1 ? one : many }
}

function money(value: number): MetricValue {
  return { value: `$${group(value)}`, unit: null }
}

function level(value: number): MetricValue {
  return { value: `Level ${group(value)}`, unit: null }
}

function rate(value: number): MetricValue {
  return {
    value: value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    unit: null,
  }
}

/**
 * Higher is better for every board. These mirror the filters in
 * `supabase/migrations/0003_global_leaderboard.sql`.
 */
export const LEADERBOARD_METRICS: Record<GameId, LeaderboardMetric> = {
  '2048': { label: 'Best score', basis: 'Ranked by best score', format: points },
  'verbal-memory': { label: 'Best score', basis: 'Ranked by best score', format: points },
  'number-memory': {
    label: 'Most digits recalled',
    basis: 'Ranked by most digits recalled',
    format: (value) => counted(value, 'digit', 'digits'),
  },
  blackjack: { label: 'Peak bankroll', basis: 'Ranked by peak bankroll', format: money },
  wordle: {
    label: 'Longest daily streak',
    basis: 'Ranked by longest daily streak',
    format: (value) => counted(value, 'day', 'days'),
  },
  'visual-memory': { label: 'Highest level', basis: 'Ranked by highest level reached', format: level },
  sudoku: { label: 'Best banked score', basis: 'Ranked by best banked score', format: points },
  minesweeper: { label: 'Best 3BV/s', basis: 'Ranked by best 3BV/s', format: rate },
  signal: {
    label: 'Three-star solves',
    basis: 'Ranked by three-star solves',
    format: (value) => counted(value, 'solve', 'solves'),
  },
  dropfour: {
    label: 'Unaided wins',
    basis: 'Ranked by unaided wins vs computer',
    format: (value) => counted(value, 'win', 'wins'),
  },
  echo: { label: 'Highest level cleared', basis: 'Ranked by highest level cleared', format: level },
}

export function isGameId(value: string): value is GameId {
  return Object.prototype.hasOwnProperty.call(LEADERBOARD_METRICS, value)
}

/** Every game in library order, so the right-panel list matches the Lab. */
export const LEADERBOARD_GAMES: { id: GameId; name: string }[] = games.flatMap((game) =>
  isGameId(game.slug) ? [{ id: game.slug, name: game.name }] : [],
)

export function metricFor(gameId: GameId): LeaderboardMetric {
  return LEADERBOARD_METRICS[gameId]
}

export function formatMetric(gameId: GameId, value: number): MetricValue {
  if (!Number.isFinite(value) || value <= 0) return { value: '–', unit: null }
  return LEADERBOARD_METRICS[gameId].format(value)
}

// ---------------------------------------------------------------------------
// Standing, labels and batching
// ---------------------------------------------------------------------------

/** Percentile shown to players: the share of ranked players at or below this place. */
export function percentileFor(place: number, totalPlayers: number): number {
  if (!Number.isFinite(place) || !Number.isFinite(totalPlayers) || totalPlayers <= 0 || place <= 0) return 100
  return Math.min(100, Math.max(1, Math.ceil((place * 100) / totalPlayers)))
}

export function standingText(percentile: number): string {
  return `Top ${percentile}% globally`
}

export function totalLabel(loaded: number, totalPlayers: number): string {
  if (totalPlayers > loaded) return `Top ${loaded} of ${totalPlayers} players`
  return totalPlayers === 1 ? '1 player' : `${totalPlayers} players`
}

export function progressLabel(shown: number, loaded: number, totalPlayers: number): string {
  const visible = Math.max(0, Math.min(shown, loaded))
  if (visible < loaded) {
    return `Showing ${visible} of ${loaded} ${loaded === 1 ? 'player' : 'players'}`
  }
  if (totalPlayers > loaded) return `Showing the top ${loaded} players`
  if (loaded === 1) return 'Showing 1 player'
  return `Showing all ${loaded} players`
}

export function revealLabel(hidden: number): string {
  if (hidden <= 0) return ''
  if (hidden === 1) return 'Uncover the last player'
  if (hidden <= LEADERBOARD_BATCH) return `Uncover the last ${hidden} players`
  return `Uncover ${LEADERBOARD_BATCH} more players`
}

export function nextShownCount(shown: number, loaded: number): number {
  return Math.min(loaded, shown + LEADERBOARD_BATCH)
}

// ---------------------------------------------------------------------------
// Response validation
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1
}

function isFinitePositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

function isDisplayName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= 64 &&
    value.trim().length > 0 &&
    !/[\u0000-\u001f\u007f]/.test(value)
  )
}

interface ParsedStanding {
  position: number
  place: number
  username: string
  value: number
  percentile: number
  isMe: boolean
}

function parseStanding(raw: unknown, totalPlayers: number, withIsMe: boolean): ParsedStanding | null {
  if (!isRecord(raw)) return null
  const { position, place, username, value, percentile } = raw
  if (!isPositiveInt(position) || position > totalPlayers) return null
  if (!isPositiveInt(place) || place > position || place > totalPlayers) return null
  if (!isDisplayName(username)) return null
  if (!isFinitePositive(value)) return null
  if (!isPositiveInt(percentile) || percentile > 100) return null
  if (percentile !== percentileFor(place, totalPlayers)) return null
  let isMe = false
  if (withIsMe) {
    if (typeof raw.is_me !== 'boolean') return null
    isMe = raw.is_me
  }
  return { position, place, username, value, percentile, isMe }
}

/**
 * Validates the JSON returned by `public.get_leaderboard` and maps it to the
 * app model. Returns null on any inconsistency so callers show an honest error
 * instead of rendering half-trusted data.
 */
export function parseLeaderboardResponse(expectedGameId: GameId, payload: unknown): LeaderboardBoard | null {
  if (!isRecord(payload)) return null
  if (payload.game_id !== expectedGameId) return null

  const totalPlayers = payload.total_players
  if (typeof totalPlayers !== 'number' || !Number.isInteger(totalPlayers) || totalPlayers < 0) return null

  const rawRows = payload.rows
  if (!Array.isArray(rawRows) || rawRows.length > LEADERBOARD_LIMIT) return null
  if (rawRows.length > totalPlayers) return null
  if (totalPlayers === 0 && rawRows.length > 0) return null

  const rows: LeaderboardRow[] = []
  let previousPlace = 0
  for (let index = 0; index < rawRows.length; index += 1) {
    const parsed = parseStanding(rawRows[index], totalPlayers, true)
    if (!parsed) return null
    if (parsed.position !== index + 1) return null
    if (parsed.place < previousPlace) return null
    previousPlace = parsed.place
    rows.push({
      position: parsed.position,
      place: parsed.place,
      username: parsed.username,
      value: parsed.value,
      percentile: parsed.percentile,
      isMe: parsed.isMe,
    })
  }

  let me: LeaderboardStanding | null = null
  if (payload.me !== null && payload.me !== undefined) {
    const parsedMe = parseStanding(payload.me, totalPlayers, false)
    if (!parsedMe) return null
    me = {
      position: parsedMe.position,
      place: parsedMe.place,
      username: parsedMe.username,
      value: parsedMe.value,
      percentile: parsedMe.percentile,
    }
  }

  const myRowIndex = rows.findIndex((row) => row.isMe)
  if (myRowIndex >= 0) {
    if (!me) return null
    const row = rows[myRowIndex]!
    if (
      me.position !== row.position ||
      me.place !== row.place ||
      me.percentile !== row.percentile ||
      me.value !== row.value ||
      me.username !== row.username
    ) {
      return null
    }
  } else if (me && me.position <= rows.length) {
    // The board includes this position, so it must be the caller's row.
    return null
  }

  return { gameId: expectedGameId, totalPlayers, rows, me }
}
