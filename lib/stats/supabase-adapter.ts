import type { GameSession, JsonObject, StatBaseline, GameId, GameBaselines } from './types'
import type { CachedAchievement } from './store'
import type { CloudSnapshot } from './cloud-adapter'
import { isPlainObject, isValidBaseline, isValidCloudSession } from './validators'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'

const GAME_IDS = [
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

function isGameId(value: string): value is GameId {
  return (GAME_IDS as readonly string[]).includes(value)
}

/**
 * Supabase implementation of `CloudAdapter`. Every query constraints rows to
 * the signed-in user; RLS independently enforces ownership on the server.
 */
export function createSupabaseStatsAdapter(
  supabase: SupabaseClient<Database>,
): import('./cloud-adapter').CloudAdapter {
  return {
    async fetchAccount(userId: string): Promise<{ data: CloudSnapshot | null; error: unknown }> {
      try {
        const [progressRes, sessionsRes, achievementsRes, settingsRes] = await Promise.all([
          supabase.from('game_progress').select('game_id, baseline').eq('user_id', userId),
          supabase
            .from('game_sessions')
            .select('client_id, game_id, outcome, mode, score, duration_ms, ended_at, details, created_at')
            .eq('user_id', userId)
            .order('ended_at', { ascending: true }),
          supabase.from('achievements').select('achievement_id, unlocked_at, progress').eq('user_id', userId),
          supabase.from('user_settings').select('settings').eq('user_id', userId).maybeSingle(),
        ])

        const firstError =
          progressRes.error ?? sessionsRes.error ?? achievementsRes.error ?? settingsRes.error
        if (firstError) return { data: null, error: firstError }

        const baseline: GameBaselines = {}
        for (const row of progressRes.data ?? []) {
          if (typeof row.game_id !== 'string' || !isGameId(row.game_id)) continue
          if (isValidBaseline(row.baseline)) {
            baseline[row.game_id] = row.baseline as unknown as StatBaseline
          }
        }

        const sessions = []
        for (const row of sessionsRes.data ?? []) {
          const candidate = {
            clientId: row.client_id,
            gameId: row.game_id,
            outcome: row.outcome,
            mode: row.mode,
            score: row.score === null || row.score === undefined ? null : Number(row.score),
            durationMs: row.duration_ms,
            endedAt: row.ended_at,
            details: isPlainObject(row.details) ? (row.details as JsonObject) : {},
            syncedAt: row.created_at ?? undefined,
          }
          if (isValidCloudSession(candidate)) sessions.push(candidate)
        }

        const achievements: CachedAchievement[] = []
        for (const row of achievementsRes.data ?? []) {
          if (typeof row.achievement_id !== 'string' || typeof row.unlocked_at !== 'string') continue
          achievements.push({
            achievementId: row.achievement_id,
            unlockedAt: row.unlocked_at,
            progress: isPlainObject(row.progress) ? (row.progress as JsonObject) : {},
          })
        }

        const rawSettings = settingsRes.data?.settings
        const settings = {
          sync_enabled: !(isPlainObject(rawSettings) && rawSettings.sync_enabled === false),
        }

        return { data: { baseline, sessions, achievements, settings }, error: null }
      } catch (error) {
        return { data: null, error }
      }
    },

    async pushSessions(userId: string, sessions: GameSession[]) {
      try {
        const rows = sessions.map((s) => ({
          user_id: userId,
          client_id: s.clientId,
          game_id: s.gameId,
          outcome: s.outcome,
          mode: s.mode,
          score: s.score,
          duration_ms: s.durationMs,
          ended_at: s.endedAt,
          details: s.details,
        }))
        const { error } = await supabase
          .from('game_sessions')
          .upsert(rows, { onConflict: 'user_id,client_id', ignoreDuplicates: true })
        return { error: error ?? null }
      } catch (error) {
        return { error }
      }
    },

    async pushAchievements(
      userId: string,
      achievements: { achievementId: string; progress: JsonObject }[],
    ) {
      try {
        const rows = achievements.map((a) => ({
          user_id: userId,
          achievement_id: a.achievementId,
          progress: a.progress,
        }))
        const { error } = await supabase
          .from('achievements')
          .upsert(rows, { onConflict: 'user_id,achievement_id', ignoreDuplicates: true })
        return { error: error ?? null }
      } catch (error) {
        return { error }
      }
    },

    async updateSettings(userId: string, settings: { sync_enabled: boolean }) {
      try {
        const payload = { sync_enabled: settings.sync_enabled } as JsonObject
        const { error } = await supabase
          .from('user_settings')
          .upsert({ user_id: userId, settings: payload }, { onConflict: 'user_id' })
        return { error: error ?? null }
      } catch (error) {
        return { error }
      }
    },
  }
}
