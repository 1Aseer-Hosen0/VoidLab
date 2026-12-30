import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { games } from '@/games/registry/game-registry'
import { sanitizeNextPath } from '@/lib/auth/validation'
import {
  classifyLeaderboardError,
  loadLeaderboard,
  type LeaderboardClient,
} from '@/lib/leaderboard/api'
import {
  LEADERBOARD_BATCH,
  LEADERBOARD_GAMES,
  LEADERBOARD_LIMIT,
  LEADERBOARD_METRICS,
  formatMetric,
  isGameId,
  metricFor,
  nextShownCount,
  parseLeaderboardResponse,
  percentileFor,
  progressLabel,
  revealLabel,
  standingText,
  totalLabel,
  type LeaderboardBoard,
} from '@/lib/leaderboard/model'
import { GAME_IDS, type GameId } from '@/lib/stats/types'

const ROOT = process.cwd()

function read(rel: string): string {
  return readFileSync(join(ROOT, rel), 'utf8')
}

// ---------------------------------------------------------------------------
// Metrics & formatting
// ---------------------------------------------------------------------------

describe('leaderboard metrics', () => {
  it('defines a metric for every game and lists games in library order', () => {
    expect(Object.keys(LEADERBOARD_METRICS).sort()).toEqual([...GAME_IDS].sort())
    expect(LEADERBOARD_GAMES).toEqual(games.map((g) => ({ id: g.slug, name: g.name })))
    expect(LEADERBOARD_GAMES).toHaveLength(11)
    expect(LEADERBOARD_LIMIT).toBe(50)
    expect(LEADERBOARD_BATCH).toBe(10)
  })

  it('recognises only real game ids', () => {
    for (const id of GAME_IDS) expect(isGameId(id)).toBe(true)
    for (const bad of ['', 'bogus', 'toString', 'constructor', '__proto__', '2048 ']) {
      expect(isGameId(bad), bad).toBe(false)
    }
  })

  it('writes sentence-case labels and basis captions', () => {
    for (const id of GAME_IDS) {
      const metric = metricFor(id)
      expect(metric.label.length, id).toBeGreaterThan(0)
      expect(metric.basis.length, id).toBeGreaterThan(0)
      expect(metric.label[0], id).toBe(metric.label[0]!.toUpperCase())
      expect(metric.basis[0], id).toBe(metric.basis[0]!.toUpperCase())
      // No shouting or tracked eyebrows.
      expect(metric.label, id).not.toBe(metric.label.toUpperCase())
      expect(metric.basis, id).not.toBe(metric.basis.toUpperCase())
    }
  })

  it('formats each metric with its natural unit', () => {
    expect(formatMetric('2048', 8192)).toEqual({ value: '8,192', unit: 'pts' })
    expect(formatMetric('verbal-memory', 42)).toEqual({ value: '42', unit: 'pts' })
    expect(formatMetric('sudoku', 12500)).toEqual({ value: '12,500', unit: 'pts' })
    expect(formatMetric('blackjack', 3100)).toEqual({ value: '$3,100', unit: null })
    expect(formatMetric('blackjack', 12.5)).toEqual({ value: '$12.5', unit: null })
    expect(formatMetric('wordle', 1)).toEqual({ value: '1', unit: 'day' })
    expect(formatMetric('wordle', 7)).toEqual({ value: '7', unit: 'days' })
    expect(formatMetric('number-memory', 1)).toEqual({ value: '1', unit: 'digit' })
    expect(formatMetric('number-memory', 12)).toEqual({ value: '12', unit: 'digits' })
    expect(formatMetric('visual-memory', 9)).toEqual({ value: 'Level 9', unit: null })
    expect(formatMetric('echo', 16)).toEqual({ value: 'Level 16', unit: null })
    expect(formatMetric('minesweeper', 1.5)).toEqual({ value: '1.50', unit: null })
    expect(formatMetric('minesweeper', 3.125)).toEqual({ value: '3.13', unit: null })
    expect(formatMetric('signal', 1)).toEqual({ value: '1', unit: 'solve' })
    expect(formatMetric('signal', 4)).toEqual({ value: '4', unit: 'solves' })
    expect(formatMetric('dropfour', 1)).toEqual({ value: '1', unit: 'win' })
    expect(formatMetric('dropfour', 9)).toEqual({ value: '9', unit: 'wins' })
  })

  it('renders a placeholder instead of bogus values', () => {
    expect(formatMetric('2048', 0)).toEqual({ value: '–', unit: null })
    expect(formatMetric('2048', -5)).toEqual({ value: '–', unit: null })
    expect(formatMetric('2048', Number.NaN)).toEqual({ value: '–', unit: null })
    expect(formatMetric('2048', Number.POSITIVE_INFINITY)).toEqual({ value: '–', unit: null })
  })
})

// ---------------------------------------------------------------------------
// Percentile, standing and batch copy
// ---------------------------------------------------------------------------

describe('standing and percentile copy', () => {
  it('rounds the percentile up and clamps it to 1–100', () => {
    expect(percentileFor(1, 100)).toBe(1)
    expect(percentileFor(1, 2)).toBe(50)
    expect(percentileFor(1, 3)).toBe(34)
    expect(percentileFor(2, 3)).toBe(67)
    expect(percentileFor(3, 3)).toBe(100)
    expect(percentileFor(25, 50)).toBe(50)
    expect(percentileFor(37, 50)).toBe(74)
    expect(percentileFor(51, 100)).toBe(51)
    expect(percentileFor(60, 50)).toBe(100)
    expect(percentileFor(0, 10)).toBe(100)
    expect(percentileFor(1, 0)).toBe(100)
    expect(percentileFor(Number.NaN, 10)).toBe(100)
  })

  it('states a player standing in percentage form', () => {
    expect(standingText(10)).toBe('Top 10% globally')
    expect(standingText(100)).toBe('Top 100% globally')
    expect(standingText(percentileFor(4, 40))).toBe('Top 10% globally')
  })

  it('describes how many players the board holds', () => {
    expect(totalLabel(50, 120)).toBe('Top 50 of 120 players')
    expect(totalLabel(12, 12)).toBe('12 players')
    expect(totalLabel(50, 50)).toBe('50 players')
    expect(totalLabel(1, 1)).toBe('1 player')
  })

  it('tracks reveal progress honestly', () => {
    expect(progressLabel(10, 50, 120)).toBe('Showing 10 of 50 players')
    expect(progressLabel(20, 50, 120)).toBe('Showing 20 of 50 players')
    expect(progressLabel(50, 50, 120)).toBe('Showing the top 50 players')
    expect(progressLabel(10, 37, 37)).toBe('Showing 10 of 37 players')
    expect(progressLabel(37, 37, 37)).toBe('Showing all 37 players')
    expect(progressLabel(1, 1, 1)).toBe('Showing 1 player')
    expect(progressLabel(99, 12, 12)).toBe('Showing all 12 players')
    expect(progressLabel(99, 50, 120)).toBe('Showing the top 50 players')
  })

  it('uses bespoke reveal copy that names the batch size', () => {
    expect(revealLabel(40)).toBe('Uncover 10 more players')
    expect(revealLabel(11)).toBe('Uncover 10 more players')
    expect(revealLabel(10)).toBe('Uncover the last 10 players')
    expect(revealLabel(7)).toBe('Uncover the last 7 players')
    expect(revealLabel(1)).toBe('Uncover the last player')
    expect(revealLabel(0)).toBe('')
    for (const hidden of [42, 10, 7, 1]) {
      expect(revealLabel(hidden).toLowerCase()).not.toMatch(/see more|load more|show more|view more/)
    }
  })

  it('uncover labels walk every board size from 11 to 50 in tens, ending on the exact remainder', () => {
    for (let total = 11; total <= 50; total += 1) {
      let shown = LEADERBOARD_BATCH
      const labels: string[] = []
      const steps: number[] = [shown]
      while (shown < total) {
        const hidden = total - shown
        const label = revealLabel(hidden)
        labels.push(label)
        if (total - shown > LEADERBOARD_BATCH) {
          expect(label, `total ${total}`).toBe('Uncover 10 more players')
        } else if (total - shown === 1) {
          expect(label, `total ${total}`).toBe('Uncover the last player')
        } else {
          expect(label, `total ${total}`).toBe(`Uncover the last ${total - shown} players`)
        }
        shown = nextShownCount(shown, total)
        steps.push(shown)
      }
      expect(shown, `total ${total}`).toBe(total)
      expect(labels.length, `total ${total}`).toBe(Math.ceil((total - 10) / 10))
      expect(steps[0]).toBe(10)
      for (let i = 1; i < steps.length; i += 1) {
        expect(steps[i]! - steps[i - 1]!).toBeLessThanOrEqual(LEADERBOARD_BATCH)
      }
    }
    expect(nextShownCount(10, 50)).toBe(20)
    expect(nextShownCount(40, 50)).toBe(50)
    expect(nextShownCount(45, 50)).toBe(50)
  })

  it('keeps auth return paths on the selected board', () => {
    expect(sanitizeNextPath('/leaderboard?game=wordle', '/account')).toBe('/leaderboard?game=wordle')
    expect(sanitizeNextPath('/leaderboard', '/account')).toBe('/leaderboard')
  })
})

// ---------------------------------------------------------------------------
// Response validation
// ---------------------------------------------------------------------------

interface RawRow {
  position: number
  place: number
  username: string
  value: number
  percentile: number
  is_me: boolean
}

function rawRow(overrides: Partial<RawRow> = {}): RawRow {
  return { position: 1, place: 1, username: 'pixel_pilot', value: 2048, percentile: 10, is_me: false, ...overrides }
}

function payload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { game_id: '2048', total_players: 10, rows: [rawRow()], me: null, ...overrides }
}

/** Distinct-place board for positions 1..count out of `total` players. */
function boardRows(count: number, total: number, mePosition: number | null = null): RawRow[] {
  return Array.from({ length: count }, (_, index) => {
    const position = index + 1
    return rawRow({
      position,
      place: position,
      username: `player_${position}`,
      value: 10_000 - position,
      percentile: percentileFor(position, total),
      is_me: position === mePosition,
    })
  })
}

describe('get_leaderboard response validation', () => {
  it('accepts an empty board for a game nobody has played', () => {
    const board = parseLeaderboardResponse('wordle', {
      game_id: 'wordle',
      total_players: 0,
      rows: [],
      me: null,
    })
    expect(board).toEqual({ gameId: 'wordle', totalPlayers: 0, rows: [], me: null })
  })

  it('maps snake_case rows, shared places and the caller standing', () => {
    const rows: RawRow[] = [
      rawRow({ position: 1, place: 1, username: 'alice', value: 8192, percentile: 13 }),
      rawRow({ position: 2, place: 1, username: 'bob', value: 8192, percentile: 13, is_me: true }),
      rawRow({ position: 3, place: 3, username: 'cara', value: 4096, percentile: 38 }),
    ]
    const me = { position: 2, place: 1, username: 'bob', value: 8192, percentile: 13 }
    const board = parseLeaderboardResponse('2048', {
      game_id: '2048',
      total_players: 8,
      rows,
      me,
    })
    expect(board).toEqual({
      gameId: '2048',
      totalPlayers: 8,
      rows: [
        { position: 1, place: 1, username: 'alice', value: 8192, percentile: 13, isMe: false },
        { position: 2, place: 1, username: 'bob', value: 8192, percentile: 13, isMe: true },
        { position: 3, place: 3, username: 'cara', value: 4096, percentile: 38, isMe: false },
      ],
      me: { position: 2, place: 1, username: 'bob', value: 8192, percentile: 13 },
    })
  })

  it('accepts a guest board with no me, and a signed-in player outside the top 50', () => {
    const guest = parseLeaderboardResponse('2048', payload({ total_players: 1, rows: [rawRow({ percentile: 100 })] }))
    expect(guest?.me).toBeNull()

    const rows = boardRows(50, 80, null)
    const me = { position: 63, place: 63, username: 'player_63', value: 500, percentile: percentileFor(63, 80) }
    const board = parseLeaderboardResponse('2048', payload({ total_players: 80, rows, me }))
    expect(board?.rows).toHaveLength(50)
    expect(board?.totalPlayers).toBe(80)
    expect(board?.me).toEqual(me)
    expect(board?.rows.some((row) => row.isMe)).toBe(false)
  })

  it('rejects payloads for the wrong game or the wrong shape', () => {
    expect(parseLeaderboardResponse('wordle', payload())).toBeNull()
    for (const bad of [null, undefined, 42, 'nope', [], [payload()]]) {
      expect(parseLeaderboardResponse('2048', bad)).toBeNull()
    }
  })

  it('rejects inconsistent totals and row counts', () => {
    expect(parseLeaderboardResponse('2048', payload({ total_players: -1, rows: [] }))).toBeNull()
    expect(parseLeaderboardResponse('2048', payload({ total_players: 1.5, rows: [rawRow()] }))).toBeNull()
    expect(parseLeaderboardResponse('2048', payload({ total_players: '10' }))).toBeNull()
    expect(parseLeaderboardResponse('2048', payload({ rows: 'nope' }))).toBeNull()
    // More rows than players.
    expect(parseLeaderboardResponse('2048', payload({ total_players: 0, rows: [rawRow()] }))).toBeNull()
    expect(
      parseLeaderboardResponse('2048', payload({ total_players: 1, rows: [rawRow(), rawRow({ position: 2, place: 2 })] })),
    ).toBeNull()
    // Never more than the top 50, even if the server ignores p_limit.
    const rows = boardRows(51, 60)
    expect(parseLeaderboardResponse('2048', payload({ total_players: 60, rows }))).toBeNull()
    expect(parseLeaderboardResponse('2048', payload({ total_players: 60, rows: rows.slice(0, 50) }))).not.toBeNull()
  })

  it('rejects rows whose positions, places or percentiles are tampered with', () => {
    const two = (a: Partial<RawRow>, b: Partial<RawRow>) => payload({ rows: [rawRow(a), rawRow(b)] })

    // Positions must be contiguous starting at 1.
    expect(parseLeaderboardResponse('2048', payload({ rows: [rawRow({ position: 2, place: 1 })] }))).toBeNull()
    expect(
      parseLeaderboardResponse(
        '2048',
        payload({ rows: [rawRow(), rawRow({ position: 3, place: 2 })] }),
      ),
    ).toBeNull()
    // Place can never be ahead of position or fall back.
    expect(parseLeaderboardResponse('2048', payload({ rows: [rawRow({ place: 2 })] }))).toBeNull()
    expect(parseLeaderboardResponse('2048', two({ place: 2, percentile: 20 }, { position: 2, place: 1, percentile: 10 }))).toBeNull()
    // Percentile must be the rounded share for that place.
    expect(parseLeaderboardResponse('2048', payload({ rows: [rawRow({ percentile: 9 })] }))).toBeNull()
    expect(parseLeaderboardResponse('2048', payload({ rows: [rawRow({ percentile: 0 })] }))).toBeNull()
    expect(parseLeaderboardResponse('2048', payload({ rows: [rawRow({ percentile: 101 })] }))).toBeNull()
    expect(parseLeaderboardResponse('2048', payload({ rows: [rawRow({ percentile: 10.5 })] }))).toBeNull()
  })

  it('rejects malformed player names and values', () => {
    const row = (overrides: Record<string, unknown>) => payload({ rows: [{ ...rawRow(), ...overrides }] })
    expect(parseLeaderboardResponse('2048', row({ username: '' }))).toBeNull()
    expect(parseLeaderboardResponse('2048', row({ username: '   ' }))).toBeNull()
    expect(parseLeaderboardResponse('2048', row({ username: 'x'.repeat(65) }))).toBeNull()
    expect(parseLeaderboardResponse('2048', row({ username: 'bad\nname' }))).toBeNull()
    expect(parseLeaderboardResponse('2048', row({ username: 42 }))).toBeNull()
    expect(parseLeaderboardResponse('2048', row({ value: 0 }))).toBeNull()
    expect(parseLeaderboardResponse('2048', row({ value: -10 }))).toBeNull()
    expect(parseLeaderboardResponse('2048', row({ value: '2048' }))).toBeNull()
    expect(parseLeaderboardResponse('2048', row({ is_me: 'false' }))).toBeNull()
    expect(parseLeaderboardResponse('2048', row({ is_me: undefined }))).toBeNull()
  })

  it('requires the caller row and the me block to agree', () => {
    const okMe = { position: 1, place: 1, username: 'pixel_pilot', value: 2048, percentile: 10 }
    // is_me row without a me block.
    expect(parseLeaderboardResponse('2048', payload({ rows: [rawRow({ is_me: true })] }))).toBeNull()
    // me block without any is_me row.
    expect(parseLeaderboardResponse('2048', payload({ me: okMe }))).toBeNull()
    // An is_me row must match every field of me.
    expect(
      parseLeaderboardResponse('2048', payload({ rows: [rawRow({ is_me: true, value: 4096 })], me: okMe })),
    ).toBeNull()
    expect(
      parseLeaderboardResponse('2048', payload({ rows: [rawRow({ is_me: true })], me: { ...okMe, username: 'other' } })),
    ).toBeNull()
    // A me position inside the returned rows must be the flagged row.
    const rows = boardRows(10, 20, null)
    const me = { position: 6, place: 6, username: 'player_6', value: 10_000 - 6, percentile: percentileFor(6, 20) }
    expect(parseLeaderboardResponse('2048', payload({ total_players: 20, rows, me }))).toBeNull()
    const flagged = boardRows(10, 20, 6)
    expect(parseLeaderboardResponse('2048', payload({ total_players: 20, rows: flagged, me }))).not.toBeNull()
  })

  it('rejects a malformed me block', () => {
    const badMe = { position: 0, place: 1, username: 'pixel_pilot', value: 2048, percentile: 10 }
    expect(parseLeaderboardResponse('2048', payload({ me: badMe }))).toBeNull()
    expect(parseLeaderboardResponse('2048', payload({ me: 'nope' }))).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// RPC client
// ---------------------------------------------------------------------------

type RpcResult = { data: unknown; error: unknown }

function fakeClient(
  handler: (args: { p_game_id: string; p_limit: number }, signal?: AbortSignal) => RpcResult | Promise<RpcResult>,
) {
  const calls: { fn: string; args: { p_game_id: string; p_limit: number }; signal?: AbortSignal }[] = []
  const client: LeaderboardClient = {
    rpc(fn, args) {
      const call: { fn: string; args: { p_game_id: string; p_limit: number }; signal?: AbortSignal } = {
        fn,
        args,
      }
      calls.push(call)
      const thenable = {
        then<T1 = RpcResult, T2 = never>(
          onfulfilled?: ((value: RpcResult) => T1 | PromiseLike<T1>) | null,
          onrejected?: ((reason: unknown) => T2 | PromiseLike<T2>) | null,
        ) {
          return Promise.resolve()
            .then(() => handler(args, call.signal))
            .then(onfulfilled, onrejected)
        },
      }
      return Object.assign(thenable, {
        abortSignal(signal: AbortSignal) {
          call.signal = signal
          return thenable
        },
      }) as unknown as ReturnType<LeaderboardClient['rpc']>
    },
  }
  return { client, calls }
}

const VALID_BOARD = payload({ game_id: 'wordle', total_players: 10, rows: [rawRow()], me: null })

describe('leaderboard RPC client', () => {
  it('requests the top 50 for the chosen game and parses the board', async () => {
    const { client, calls } = fakeClient(() => ({ data: VALID_BOARD, error: null }))
    const controller = new AbortController()
    const result = await loadLeaderboard(client, 'wordle', controller.signal)
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ fn: 'get_leaderboard', args: { p_game_id: 'wordle', p_limit: 50 } })
    expect(calls[0]!.signal).toBe(controller.signal)
    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.board.gameId).toBe('wordle')
      expect(result.board.rows).toHaveLength(1)
    }
  })

  it('treats a missing client as an unavailable deployment', async () => {
    expect(await loadLeaderboard(null, '2048')).toEqual({ status: 'unavailable' })
  })

  it('classifies a missing RPC or index as unavailable and everything else as retryable', () => {
    expect(classifyLeaderboardError({ code: 'PGRST202', message: 'Could not find the function' })).toBe('unavailable')
    expect(classifyLeaderboardError({ code: '42883', message: 'function does not exist' })).toBe('unavailable')
    expect(classifyLeaderboardError({ message: 'Could not find the function public.get_leaderboard in the schema cache' })).toBe(
      'unavailable',
    )
    expect(classifyLeaderboardError({ code: '42501', message: 'permission denied for function' })).toBe('error')
    expect(classifyLeaderboardError({ message: 'TypeError: Failed to fetch' })).toBe('error')
    expect(classifyLeaderboardError(new Error('boom'))).toBe('error')
    expect(classifyLeaderboardError(null)).toBe('error')
  })

  it('maps RPC errors to unavailable or error states', async () => {
    const missing = fakeClient(() => ({
      data: null,
      error: { code: 'PGRST202', message: 'Could not find the function public.get_leaderboard' },
    }))
    expect(await loadLeaderboard(missing.client, '2048')).toEqual({ status: 'unavailable' })

    const offline = fakeClient(() => ({ data: null, error: { message: 'TypeError: Failed to fetch' } }))
    expect(await loadLeaderboard(offline.client, '2048')).toEqual({ status: 'error' })

    const thrown = fakeClient(() => {
      throw new Error('offline')
    })
    expect(await loadLeaderboard(thrown.client, '2048')).toEqual({ status: 'error' })
  })

  it('treats invalid payloads as errors instead of rendering them', async () => {
    const wrongGame = fakeClient(() => ({ data: VALID_BOARD, error: null }))
    expect(await loadLeaderboard(wrongGame.client, '2048')).toEqual({ status: 'error' })

    const garbage = fakeClient(() => ({ data: { nope: true }, error: null }))
    expect(await loadLeaderboard(garbage.client, '2048')).toEqual({ status: 'error' })
  })

  it('reports aborted requests distinctly so a stale game never overwrites the board', async () => {
    const controller = new AbortController()
    controller.abort()
    const aborted = fakeClient(
      (_args, signal) =>
        new Promise<RpcResult>((_resolve, reject) => {
          const fail = () => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
          if (!signal || signal.aborted) fail()
          else signal.addEventListener('abort', fail)
        }),
    )
    expect(await loadLeaderboard(aborted.client, 'wordle', controller.signal)).toEqual({ status: 'aborted' })

    const errorAfterAbort = fakeClient(() => ({ data: null, error: { message: 'TypeError: Failed to fetch' } }))
    expect(await loadLeaderboard(errorAfterAbort.client, 'wordle', controller.signal)).toEqual({ status: 'aborted' })

    const noAbortHook = {
      rpc: () => {
        throw Object.assign(new Error('Aborted'), { name: 'AbortError' })
      },
    } as unknown as LeaderboardClient
    expect(await loadLeaderboard(noAbortHook, 'wordle')).toEqual({ status: 'aborted' })
  })

  it('passes parsed boards through with typed fields only', async () => {
    const full = payload({
      game_id: 'blackjack',
      total_players: 2,
      rows: [
        rawRow({ position: 1, place: 1, username: 'dealer_dan', value: 3100, percentile: 50, is_me: false }),
        rawRow({ position: 2, place: 2, username: 'chip_lead', value: 2400, percentile: 100, is_me: true }),
      ],
      me: { position: 2, place: 2, username: 'chip_lead', value: 2400, percentile: 100 },
    })
    const { client } = fakeClient(() => ({ data: full, error: null }))
    const result = await loadLeaderboard(client, 'blackjack')
    expect(result.status).toBe('ok')
    const board = (result as { status: 'ok'; board: LeaderboardBoard }).board
    expect(board.me?.value).toBe(2400)
    expect(board.rows.map((r) => r.value)).toEqual([3100, 2400])
    expect(Object.keys(board.rows[0]!).sort()).toEqual(['isMe', 'percentile', 'place', 'position', 'username', 'value'])
  })
})

// ---------------------------------------------------------------------------
// Migration 3 contract
// ---------------------------------------------------------------------------

const MIGRATION_3 = read('supabase/migrations/0003_global_leaderboard.sql')
const SQL_3 = MIGRATION_3.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').trim()

describe('get_leaderboard migration contract', () => {
  it('adds the covering index and a locked-down security definer function', () => {
    expect(SQL_3).toContain(
      'create index if not exists game_sessions_game_user_idx on public.game_sessions (game_id, user_id)',
    )
    expect(SQL_3).toMatch(
      /create or replace function public\.get_leaderboard\(p_game_id text, p_limit integer default 50\) returns jsonb language sql stable security definer set search_path = ''/i,
    )
    expect(SQL_3.match(/security definer/gi)).toHaveLength(1)
    expect(SQL_3).toContain(
      'revoke all on function public.get_leaderboard(text, integer) from public, anon, authenticated',
    )
    expect(SQL_3).toContain('grant execute on function public.get_leaderboard(text, integer) to anon, authenticated')
  })

  it('adds no policies or table grants', () => {
    expect(SQL_3).not.toMatch(/create policy/i)
    expect(SQL_3).not.toMatch(/on table/i)
    expect(SQL_3).not.toMatch(/grant[^;]*\b(all|delete|truncate|insert|update|select)\b[^;]*on table/i)
  })

  it('caps the limit at 50 and computes shared places, ordering and percentile as specified', () => {
    expect(SQL_3).toContain('least(greatest(coalesce(p_limit, 50), 1), 50) as lim')
    expect(SQL_3).toContain('where position <= (select lim from params)')
    expect(SQL_3).toContain('rank() over (order by value desc) as place')
    expect(SQL_3).toContain(
      'row_number() over ( order by value desc, ended_at asc, lower(username) asc, user_id asc ) as position',
    )
    expect(SQL_3).toContain("ceil(v.place * 100.0 / v.total_players)::integer")
    expect(SQL_3).toContain("ceil(m.place * 100.0 / m.total_players)::integer")
    expect(SQL_3).toContain("coalesce((select max(total_players) from ranked), 0)")
  })

  it('scopes is_me and me to auth.uid() and exposes no private columns', () => {
    expect(SQL_3).toContain("'is_me', coalesce(v.user_id = auth.uid(), false)")
    expect(SQL_3).toContain('from ranked m where m.user_id = auth.uid()')
    expect(SQL_3).toContain('coalesce( nullif(p.username, \'\'), \'player_\' || substr(replace(b.user_id::text, \'-\', \'\'), 1, 13) )')
    expect(SQL_3).not.toMatch(/'user_id'|'email'|'created_at'|'client_id'|'mode'|'details'|'percentile_rank'/)
    // No wildcard reads from base tables: every projected column is named.
    expect(SQL_3).not.toMatch(
      /select\s+\*\s+from\s+(?:public\.|auth\.|profiles|game_sessions|game_progress|legacy_imports|achievements)/i,
    )
    // Function takes only a game id and a limit — no caller-supplied identity.
    expect(SQL_3).not.toMatch(/p_user_id|p_uid/)
  })

  it('covers all 11 games with their agreed filters', () => {
    for (const id of GAME_IDS) {
      expect(SQL_3, id).toContain(`'${id}'`)
    }
    const has = (fragment: string) => expect(SQL_3, fragment).toContain(fragment)
    has("where game_id = '2048' and score is not null and score > 0")
    has("where s.game_id = 'blackjack' and v.val > 0")
    has("jsonb_typeof(s.details->'bank') = 'number'")
    has("where game_id = 'verbal-memory' and score is not null and score > 0")
    has("where game_id = 'number-memory' and score is not null and score > 0")
    has("where game_id = 'visual-memory' and score is not null and score > 0")
    has("where game_id = 'sudoku' and outcome = 'win' and score is not null and score > 0")
    has("where s.game_id = 'minesweeper' and s.outcome = 'win' and v.val > 0")
    has("jsonb_typeof(s.details->'rate') = 'number'")
    has("where s.game_id = 'echo' and s.outcome = 'win' and s.mode in ('campaign', 'endless') and v.val > 0")
    has("s.mode = 'daily' and s.outcome = 'win'")
    has("where s.game_id = 'dropfour' and s.mode = 'practice' and s.outcome = 'win'")
    has("coalesce(s.details->>'assisted', 'false') <> 'true'")
    has("where s.game_id = 'signal' and s.outcome = 'win' and r.rating >= 3")
    has('day - (row_number() over (partition by user_id order by day))::integer as grp')
  })

  it('only ever writes allowlisted output keys in jsonb_build_object', () => {
    const allowed = new Set([
      'game_id',
      'total_players',
      'rows',
      'position',
      'place',
      'username',
      'value',
      'percentile',
      'is_me',
      'me',
    ])
    const calls = [...SQL_3.matchAll(/jsonb_build_object\(/g)]
    expect(calls.length).toBeGreaterThanOrEqual(3)
    // Output keys are the quoted literals immediately following "(" or "," inside a build call.
    const keys = [...SQL_3.matchAll(/(?:jsonb_build_object\(|,\s*)'([a-z_]+)',/g)].map((m) => m[1]!)
    expect(keys.length).toBeGreaterThan(10)
    for (const key of keys) expect(allowed.has(key), key).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// Page & navigation wiring
// ---------------------------------------------------------------------------

describe('leaderboard page wiring', () => {
  it('places the Leaderboard link directly after Stats in the sidebar', () => {
    const sidebar = read('components/layout/sidebar.tsx')
    const ids = [...sidebar.matchAll(/\{ id: '([a-z-]+)', label:/g)].map((m) => m[1])
    expect(ids).toEqual(['void', 'day-up', 'lab', 'stats', 'leaderboard', 'settings'])
    expect(sidebar).toContain("{ id: 'leaderboard', label: 'Leaderboard', href: '/leaderboard', icon: 'cup' }")
    expect(sidebar).toContain("'leaderboard'")
    expect(read('components/shared/icons.tsx')).toContain('id="i-cup"')
  })

  it('ships the route with its own metadata and page-scoped styles', () => {
    const page = read('app/leaderboard/page.tsx')
    expect(page).toContain("title: 'Leaderboard | VoidLab'")
    expect(page).toContain("import '../platform.css'")
    expect(page).toContain("import './leaderboard.css'")
    expect(page).toContain('<LeaderboardView />')
  })

  it('uses the shell game list panel, reveal controls and honest states', () => {
    const view = read('components/leaderboard/leaderboard-view.tsx')
    const games = read('components/leaderboard/leaderboard-games.tsx')
    expect(view).toContain('active="leaderboard"')
    expect(view).toContain('panelName="game list"')
    expect(view).toContain('aria-busy="true"')
    expect(view).toContain('aria-controls="lb-list"')
    expect(view).toContain('aria-describedby="lb-showing"')
    expect(view).toContain('role="status"')
    expect(view).toContain('target="_blank"')
    expect(view).toContain('rel="noopener"')
    expect(view).toContain('Only rounds played while signed in count.')
    expect(view).toContain('Try again')
    expect(view).not.toMatch(/load more|see more|gradient|box-shadow|backdrop-filter/i)
    expect(games).toContain('aria-current={on ? \'true\' : undefined}')
    expect(games).toContain('aria-label="Game list"')
    expect(games).not.toMatch(/gradient|box-shadow|backdrop-filter/i)
    const css = read('app/leaderboard/leaderboard.css')
    expect(css).not.toMatch(/gradient|box-shadow|backdrop-filter|drop-shadow|glow/i)
    expect(css).not.toMatch(/text-transform\s*:\s*uppercase/i)
    expect(css).not.toMatch(/letter-spacing/i)
    expect(css).not.toMatch(/@keyframes|animation\s*:/i)
  })
})
