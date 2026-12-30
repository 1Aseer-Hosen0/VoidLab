import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { mapAuthError } from './errors'

export interface DeleteAccountResult {
  ok: boolean
  message?: string
}

const SESSION_EXPIRED = 'Your session has expired. Sign in again to delete your account.'
const GENERIC_FAILURE = 'Could not delete your account right now. Try again in a moment.'

/**
 * Permanently deletes the signed-in caller's account through the
 * `delete_account` RPC and clears the server-side auth session. Identity comes
 * from the verified session, never from user input.
 */
export async function deleteAccountForCurrentUser(
  supabase: SupabaseClient<Database> | null,
): Promise<DeleteAccountResult> {
  if (!supabase) {
    return { ok: false, message: mapAuthError('not_configured', 'deleteAccount').message ?? GENERIC_FAILURE }
  }

  let userId: string | null = null
  try {
    const { data, error } = await supabase.auth.getClaims()
    const sub = !error ? data?.claims?.sub : null
    if (typeof sub === 'string' && sub) userId = sub
  } catch {
    userId = null
  }
  if (!userId) return { ok: false, message: SESSION_EXPIRED }

  try {
    const { data, error } = await supabase.rpc('delete_account')
    if (error) {
      return { ok: false, message: mapAuthError(error, 'deleteAccount').message ?? GENERIC_FAILURE }
    }
    // A boolean response means the deletion transaction completed. `false`
    // means the auth user row was already gone, which is still a successful end.
    if (typeof data !== 'boolean') return { ok: false, message: GENERIC_FAILURE }
  } catch (error) {
    const info = error instanceof Error ? { message: error.message } : 'Failed to fetch'
    return { ok: false, message: mapAuthError(info, 'deleteAccount').message ?? GENERIC_FAILURE }
  }

  try {
    await supabase.auth.signOut({ scope: 'local' })
  } catch {
    // The account is deleted; the client clears any remaining local session on return.
  }
  return { ok: true }
}
