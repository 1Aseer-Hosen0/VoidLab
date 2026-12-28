import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { oauthCallbackErrorCode } from '@/lib/auth/errors'
import { sanitizeNextPath } from '@/lib/auth/validation'
import { getSupabaseConfig } from '@/lib/supabase/config'
import type { Database } from '@/lib/supabase/database.types'

interface PendingCookie {
  name: string
  value: string
  options: CookieOptions
}

function applyPending(response: NextResponse, pending: PendingCookie[], headers: Record<string, string>): NextResponse {
  pending.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
  Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value))
  return response
}

/**
 * PKCE callback used by confirmation / recovery / OAuth email links:
 * /auth/callback?code=...&next=/account
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const code = searchParams.get('code')
  const next = sanitizeNextPath(searchParams.get('next'), '/account')
  const { url, publishableKey, configured } = getSupabaseConfig()

  if (!configured) {
    return NextResponse.redirect(new URL('/login?error=not_configured', origin))
  }

  // Supabase (or the OAuth provider) redirects here with `error` parameters
  // when the user cancels Google consent or the exchange cannot start.
  const providerError = searchParams.get('error')
  const errorCode = searchParams.get('error_code')
  const errorDescription = searchParams.get('error_description')
  if (providerError || errorCode) {
    const friendly = oauthCallbackErrorCode(providerError, errorCode, errorDescription)
    return NextResponse.redirect(new URL(`/login?error=${friendly}&next=${encodeURIComponent(next)}`, origin))
  }

  if (!code) {
    return NextResponse.redirect(new URL(`/login?error=missing_code&next=${encodeURIComponent(next)}`, origin))
  }

  const pending: PendingCookie[] = []
  let cacheHeaders: Record<string, string> = {}
  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value, options }) => pending.push({ name, value, options }))
        cacheHeaders = { ...cacheHeaders, ...headers }
      },
    },
  })

  let failed = false
  try {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    failed = Boolean(error)
  } catch {
    failed = true
  }

  if (failed) {
    const errorResponse = NextResponse.redirect(
      new URL(`/login?error=link_expired&next=${encodeURIComponent(next)}`, origin),
    )
    return applyPending(errorResponse, pending, cacheHeaders)
  }

  const response = NextResponse.redirect(new URL(next, origin))
  return applyPending(response, pending, cacheHeaders)
}
