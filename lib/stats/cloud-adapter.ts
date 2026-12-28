import type { AccountSettings, CachedAchievement } from './store'
import type { GameBaselines, GameSession, JsonObject } from './types'
import type { StoredCloudSession } from './validators'
import { isPlainObject } from './validators'

/** Data pulled from the cloud for one verified account. */
export interface CloudSnapshot {
  baseline: GameBaselines
  sessions: StoredCloudSession[]
  achievements: CachedAchievement[]
  settings: AccountSettings
}

/**
 * Narrow persistence boundary between the synchronization service and
 * Supabase. The service never imports Supabase itself, so tests can inject a
 * fake adapter and verify failure, retry, and dedupe behaviour.
 */
export interface CloudAdapter {
  fetchAccount(userId: string): Promise<{ data: CloudSnapshot | null; error: unknown }>
  pushSessions(userId: string, sessions: GameSession[]): Promise<{ error: unknown }>
  pushAchievements(
    userId: string,
    achievements: { achievementId: string; progress: JsonObject }[],
  ): Promise<{ error: unknown }>
  updateSettings(userId: string, settings: AccountSettings): Promise<{ error: unknown }>
}

export type CloudErrorKind = 'auth' | 'offline' | 'error'

const AUTH_ERROR_RE =
  /(not_authenticated|authsessionmissing|invalid_grant|invalid claim|refresh token|jwt expired|jwt is expired|token is expired|session (expired|missing|not found)|unauthori[sz]ed|pgrst30[123]|\b401\b|\b403\b)/i

const NETWORK_ERROR_RE =
  /(failed to fetch|fetch failed|networkerror|network request failed|load failed|timed? ?out|offline|econn|enotfound|eai_again|err_internet_disconnected|socket|aborted|aborterror)/i

export function errorText(error: unknown): string {
  if (!error) return ''
  if (typeof error === 'string') return error
  if (error instanceof Error) {
    const extra = error as Error & { code?: unknown; status?: unknown; details?: unknown }
    return [error.name, error.message, extra.code, extra.status, extra.details]
      .filter((part) => typeof part === 'string' || typeof part === 'number')
      .join(' ')
  }
  if (isPlainObject(error)) {
    return [error.name, error.message, error.code, error.status, error.details, error.hint, error.error_description]
      .filter((part) => typeof part === 'string' || typeof part === 'number')
      .join(' ')
  }
  return ''
}

/** Classifies a failed cloud request so the UI can explain it and retry sensibly. */
export function classifySyncError(error: unknown, online = true): CloudErrorKind {
  if (!online) return 'offline'
  const text = errorText(error)
  if (text && AUTH_ERROR_RE.test(text)) return 'auth'
  if (!text || NETWORK_ERROR_RE.test(text)) return 'offline'
  return 'error'
}
