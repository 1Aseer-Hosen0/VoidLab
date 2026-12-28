import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AccountView } from '@/components/account/account-view'
import { getSupabaseConfig } from '@/lib/supabase/config'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import '../platform.css'
import '../(auth)/auth.css'
import './account.css'

export const metadata: Metadata = {
  title: 'Account | VoidLab',
  description: 'Manage your VoidLab account, password, sync, and guest progress import.',
}
export const dynamic = 'force-dynamic'

export default async function AccountPage() {
  if (!getSupabaseConfig().configured) redirect('/login')
  const supabase = await createSupabaseServerClient()
  if (!supabase) redirect('/login?next=%2Faccount')

  let userId: string | null = null
  let email: string | null = null
  let username = ''
  let hasPassword = true
  try {
    const { data, error } = await supabase.auth.getClaims()
    const claims = !error ? data?.claims : null
    if (claims?.sub) {
      userId = claims.sub
      email = typeof claims.email === 'string' ? claims.email : null
      const meta = claims.user_metadata
      if (meta && typeof meta.username === 'string') username = meta.username
      const appMeta = claims.app_metadata as { providers?: unknown } | undefined
      if (Array.isArray(appMeta?.providers)) {
        hasPassword = appMeta.providers.includes('email')
      }
    }
  } catch {
    userId = null
  }
  if (!userId) redirect('/login?next=%2Faccount')

  try {
    const { data } = await supabase.from('profiles').select('username').eq('id', userId).maybeSingle()
    if (data?.username) username = data.username
  } catch {
    // Keep the username from the session claims if the profile cannot be read.
  }

  return <AccountView initialEmail={email} initialUsername={username} hasPassword={hasPassword} />
}
