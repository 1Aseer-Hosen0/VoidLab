import { getSupabaseConfig } from '@/lib/supabase/config'

export interface AuthProviders {
  email: boolean
  google: boolean
}

const FALLBACK: AuthProviders = { email: true, google: false }

/** Reads the public `/auth/v1/settings` payload from Supabase Auth. */
export function parseAuthProviders(payload: unknown): AuthProviders {
  if (!payload || typeof payload !== 'object') return FALLBACK
  const external = (payload as { external?: unknown }).external
  if (!external || typeof external !== 'object') return FALLBACK
  const record = external as Record<string, unknown>
  return {
    email: record.email !== false,
    google: record.google === true,
  }
}

/**
 * Returns which sign-in providers are switched on for this project. Social
 * buttons are only rendered when their provider is actually configured, so
 * users never hit a dead-end "provider not enabled" screen.
 */
export async function getAuthProviders(): Promise<AuthProviders> {
  const { url, publishableKey, configured } = getSupabaseConfig()
  if (!configured) return { email: false, google: false }

  try {
    const response = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: publishableKey, Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    })
    if (!response.ok) return FALLBACK
    return parseAuthProviders(await response.json())
  } catch {
    // Auth settings are an enhancement: fall back to email/password only.
    return FALLBACK
  }
}
