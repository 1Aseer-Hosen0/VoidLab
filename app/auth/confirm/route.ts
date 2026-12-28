import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { sanitizeNextPath } from '@/lib/auth/validation'
import { getSupabaseConfig } from '@/lib/supabase/config'
import type { Database } from '@/lib/supabase/database.types'

interface PendingCookie {
  name: string
  value: string
  options: CookieOptions
}

const OTP_TYPES = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email'] as const
type OtpType = (typeof OTP_TYPES)[number]

function isOtpType(value: string | null): value is OtpType {
  return value !== null && (OTP_TYPES as readonly string[]).includes(value)
}

/**
 * Token-hash confirmation endpoint for email templates that link directly to
 * the app (works across devices, unlike the PKCE code flow):
 * /auth/confirm?token_hash=...&type=recovery&next=/reset-password
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const tokenHash = searchParams.get('token_hash')
  const typeParam = searchParams.get('type')
  const fallbackNext = typeParam === 'recovery' ? '/reset-password' : '/account'
  const next = sanitizeNextPath(searchParams.get('next'), fallbackNext)
  const { url, publishableKey, configured } = getSupabaseConfig()

  if (!configured) {
    return NextResponse.redirect(new URL('/login?error=not_configured', origin))
  }
  if (!tokenHash || !isOtpType(typeParam)) {
    return NextResponse.redirect(new URL('/login?error=link_expired', origin))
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
    const { error } = await supabase.auth.verifyOtp({ type: typeParam, token_hash: tokenHash })
    failed = Boolean(error)
  } catch {
    failed = true
  }

  const pendingApply = (response: NextResponse) => {
    pending.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
    Object.entries(cacheHeaders).forEach(([key, value]) => response.headers.set(key, value))
    return response
  }

  if (failed) {
    return pendingApply(
      NextResponse.redirect(new URL(`/login?error=link_expired&next=${encodeURIComponent(next)}`, origin)),
    )
  }

  return pendingApply(NextResponse.redirect(new URL(next, origin)))
}
