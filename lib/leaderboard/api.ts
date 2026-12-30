import { getSupabaseBrowserClient } from '@/lib/supabase/client'
import {
  LEADERBOARD_LIMIT,
  parseLeaderboardResponse,
  type GameId,
  type LeaderboardBoard,
} from './model'

export type LeaderboardErrorKind = 'unavailable' | 'error'

export type LeaderboardLoadResult =
  | { status: 'ok'; board: LeaderboardBoard }
  | { status: 'unavailable' }
  | { status: 'error' }
  | { status: 'aborted' }

type RpcResponse = { data: unknown; error: unknown }

/** Minimal slice of the Supabase client used by the leaderboard, easy to fake in tests. */
export interface LeaderboardClient {
  rpc(
    fn: 'get_leaderboard',
    args: { p_game_id: string; p_limit: number },
  ): PromiseLike<RpcResponse> & {
    abortSignal?: (signal: AbortSignal) => PromiseLike<RpcResponse>
  }
}

const UNAVAILABLE_CODES = new Set(['PGRST202', 'PGRST205', '42883', '42P01'])
const UNAVAILABLE_MESSAGE = /could not find the function|function .* does not exist|schema cache/i

/**
 * Missing function or table means this deployment has not applied the
 * leaderboard migration; everything else (network, permissions, bad gateway)
 * is a transient failure worth retrying.
 */
export function classifyLeaderboardError(error: unknown): LeaderboardErrorKind {
  if (error && typeof error === 'object') {
    const { code, message } = error as { code?: unknown; message?: unknown }
    if (typeof code === 'string' && UNAVAILABLE_CODES.has(code)) return 'unavailable'
    if (typeof message === 'string' && UNAVAILABLE_MESSAGE.test(message)) return 'unavailable'
  }
  return 'error'
}

function isAbortError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && (error as { name?: unknown }).name === 'AbortError')
}

export async function loadLeaderboard(
  client: LeaderboardClient | null,
  gameId: GameId,
  signal?: AbortSignal,
): Promise<LeaderboardLoadResult> {
  if (!client) return { status: 'unavailable' }
  try {
    const base = client.rpc('get_leaderboard', { p_game_id: gameId, p_limit: LEADERBOARD_LIMIT })
    const request = signal && base.abortSignal ? base.abortSignal(signal) : base
    const { data, error } = await request
    if (error) {
      if (signal?.aborted) return { status: 'aborted' }
      return { status: classifyLeaderboardError(error) }
    }
    const board = parseLeaderboardResponse(gameId, data)
    return board ? { status: 'ok', board } : { status: 'error' }
  } catch (error) {
    if (signal?.aborted || isAbortError(error)) return { status: 'aborted' }
    return { status: 'error' }
  }
}

/** Reads the public top-50 board for one game, plus the caller's own standing when signed in. */
export function fetchLeaderboard(gameId: GameId, signal?: AbortSignal): Promise<LeaderboardLoadResult> {
  const client = getSupabaseBrowserClient() as unknown as LeaderboardClient | null
  return loadLeaderboard(client, gameId, signal)
}
