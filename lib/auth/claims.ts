import type { AuthUser } from './types'

export interface ClaimsLike {
  sub?: unknown
  email?: unknown
  email_verified?: unknown
  user_metadata?: unknown
  app_metadata?: unknown
  created_at?: unknown
}

interface UserOverrides {
  username?: string | null
  emailVerified?: boolean | null
  createdAt?: string | null
  profileMissing?: boolean
}

function readUsername(claims: ClaimsLike): string | null {
  const meta = claims.user_metadata
  if (meta && typeof meta === 'object') {
    const candidate = (meta as Record<string, unknown>).username
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim().slice(0, 32)
  }
  return null
}

/**
 * Supabase lists the linked identity providers in `app_metadata.providers`.
 * Only treat an account as OAuth-only when that list is present and excludes
 * `email`; missing metadata falls back to the safer "has a password" state.
 */
function readHasPassword(claims: ClaimsLike): boolean {
  const app = claims.app_metadata
  if (app && typeof app === 'object') {
    const meta = app as Record<string, unknown>
    if (Array.isArray(meta.providers)) return meta.providers.includes('email')
    if (typeof meta.provider === 'string') return meta.provider === 'email'
  }
  return true
}

/** Builds the client auth user from verified JWT claims plus optional profile data. */
export function userFromClaims(claims: unknown, overrides: UserOverrides = {}): AuthUser | null {
  if (!claims || typeof claims !== 'object') return null
  const c = claims as ClaimsLike
  if (typeof c.sub !== 'string' || !c.sub) return null

  const email = typeof c.email === 'string' && c.email ? c.email : null
  const emailVerified =
    typeof overrides.emailVerified === 'boolean'
      ? overrides.emailVerified
      : typeof c.email_verified === 'boolean'
        ? c.email_verified
        : false

  const username =
    (typeof overrides.username === 'string' && overrides.username.trim()) ||
    readUsername(c) ||
    (email ? email.split('@')[0]!.slice(0, 32) : 'Player')

  return {
    id: c.sub,
    email,
    username,
    emailVerified,
    hasPassword: readHasPassword(c),
    profileMissing: overrides.profileMissing,
    createdAt: overrides.createdAt ?? (typeof c.created_at === 'string' ? c.created_at : null),
  }
}
