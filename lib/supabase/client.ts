import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getSupabaseConfig } from './config'
import type { Database } from './database.types'

let browserClient: SupabaseClient<Database> | null = null

/**
 * Cookie-backed browser client. Returns null when Supabase is not configured
 * so guest-only mode keeps working without env vars.
 */
export function getSupabaseBrowserClient(): SupabaseClient<Database> | null {
  const { url, publishableKey, configured } = getSupabaseConfig()
  if (!configured) return null
  if (!browserClient) {
    browserClient = createBrowserClient<Database>(url, publishableKey)
  }
  return browserClient
}

/** Test helper: clears the cached browser client. */
export function resetSupabaseBrowserClient(): void {
  browserClient = null
}
