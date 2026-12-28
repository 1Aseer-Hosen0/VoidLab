import { addLocalSession, newUuid } from './store'
import type { LocalGameSession } from './types'
import { isUuid, normalizeSessionInput, type SessionInput } from './validators'

/**
 * Statistics service — the single entry point games use to report a finished
 * round. It validates and normalises the result, then persists it through the
 * local-first store. It never imports Supabase; the runtime's sync service
 * notices the new record and uploads it when an account is signed in.
 */

let activeUserId: string | null = null

/** Called by the stats runtime whenever auth state changes. */
export function setActiveUserId(userId: string | null): void {
  activeUserId = userId && isUuid(userId) ? userId : null
}

export function getActiveUserId(): string | null {
  return activeUserId
}

export type RecordResult =
  | { ok: true; session: LocalGameSession; duplicate: boolean }
  | { ok: false; error: string }

export function recordResult(
  input: SessionInput,
  options: { userId?: string | null; now?: Date } = {},
): RecordResult {
  let normalized: ReturnType<typeof normalizeSessionInput>
  try {
    normalized = normalizeSessionInput(input, newUuid)
  } catch {
    return { ok: false, error: 'Session could not be recorded.' }
  }
  if (!normalized.ok) {
    // Never let a malformed result break gameplay; keep a breadcrumb in development.
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[stats] dropped invalid session:', normalized.error, input)
    }
    return { ok: false, error: normalized.error }
  }

  const owner = options.userId === undefined ? activeUserId : options.userId
  const claimedBy = owner && isUuid(owner) ? owner : null
  const now = options.now ?? new Date()
  const local: LocalGameSession = {
    ...normalized.session,
    recordedAt: now.toISOString(),
    claimedBy,
  }
  const added = addLocalSession(local)
  return { ok: true, session: local, duplicate: !added }
}
