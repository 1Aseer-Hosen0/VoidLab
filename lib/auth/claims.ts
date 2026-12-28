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
    profileMissing: overrides.profileMissing,
    createdAt: overrides.createdAt ?? (typeof c.created_at === 'string' ? c.created_at : null),
  }
}
