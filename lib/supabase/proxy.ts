import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { getSupabaseConfig } from './config'
import type { Database } from './database.types'

function copySession(source: NextResponse, target: NextResponse): NextResponse {
  source.cookies.getAll().forEach((cookie) => target.cookies.set(cookie))
  for (const header of ['cache-control', 'expires', 'pragma']) {
    const value = source.headers.get(header)
    if (value) target.headers.set(header, value)
  }
  return target
}

/**
 * Refreshes the Supabase auth cookies and applies optimistic route redirects.
 * Real authorization is enforced again in protected pages and by RLS.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const { url, publishableKey, configured } = getSupabaseConfig()
  if (!configured) return NextResponse.next({ request })

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        supabaseResponse = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => supabaseResponse.cookies.set(name, value, options))
        if (headers) {
          Object.entries(headers).forEach(([key, value]) => {
            if (typeof value === 'string') supabaseResponse.headers.set(key, value)
          })
        }
      },
    },
  })

  // Verify the JWT instead of trusting the cookie contents. getClaims also
  // refreshes an expired access token when a valid refresh token is present.
  const { data, error } = await supabase.auth.getClaims()
  const claims = !error ? data?.claims ?? null : null
  const path = request.nextUrl.pathname

  // Server actions (for example "delete account") validate the session
  // themselves and return a friendly error. Redirecting their POST to the
  // login page breaks the action response, so only redirect page loads.
  const isServerAction = request.method === 'POST' && request.headers.has('next-action')
  if (!claims && path.startsWith('/account') && !isServerAction) {
    const redirectUrl = request.nextUrl.clone()
    redirectUrl.pathname = '/login'
    redirectUrl.search = `?next=${encodeURIComponent(`${path}${request.nextUrl.search}`)}`
    return copySession(supabaseResponse, NextResponse.redirect(redirectUrl))
  }

  if (claims && (path === '/login' || path === '/register')) {
    const redirectUrl = request.nextUrl.clone()
    redirectUrl.pathname = '/'
    redirectUrl.search = ''
    return copySession(supabaseResponse, NextResponse.redirect(redirectUrl))
  }

  return supabaseResponse
}
