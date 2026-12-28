import { createServerClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { getSupabaseConfig } from './config'
import type { Database } from './database.types'

/**
 * Request-scoped server client (Server Components, Server Actions, Route
 * Handlers). Returns null when Supabase is not configured.
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient<Database> | null> {
  const { url, publishableKey, configured } = getSupabaseConfig()
  if (!configured) return null

  const cookieStore = await cookies()

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The proxy refreshes sessions on every request instead.
        }
      },
    },
  })
}
