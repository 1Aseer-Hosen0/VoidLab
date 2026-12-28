import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthCard, NotConfiguredNote } from '@/components/auth/auth-card'
import { RegisterForm } from '@/components/auth/auth-forms'
import { AuthDivider, GoogleSignInButton } from '@/components/auth/google-button'
import { getAuthProviders } from '@/lib/auth/providers'
import { sanitizeNextPath } from '@/lib/auth/validation'
import { getSupabaseConfig } from '@/lib/supabase/config'

export const metadata: Metadata = { title: 'Create account | VoidLab' }
export const dynamic = 'force-dynamic'

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function first(value: string | string[] | undefined): string | null {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value[0] ?? null
  return null
}

export default async function RegisterPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const next = sanitizeNextPath(first(sp.next), '/account')
  const configured = getSupabaseConfig().configured
  const providers = configured ? await getAuthProviders() : { email: false, google: false }
  const loginHref = next && next !== '/account' ? `/login?next=${encodeURIComponent(next)}` : '/login'

  return (
    <AuthCard
      title="Create an account"
      lead="Keep your stats, streaks, and saved games across devices. Guest progress from this browser can come with you."
      footer={
        <p>
          Already have an account?{' '}
          <Link className="au-link" href={loginHref}>
            Sign in
          </Link>
        </p>
      }
    >
      {configured ? (
        <>
          {providers.google && (
            <div className="au-oauth-stack">
              <GoogleSignInButton next={next} />
              <AuthDivider />
            </div>
          )}
          <RegisterForm next={next} />
        </>
      ) : (
        <NotConfiguredNote />
      )}
    </AuthCard>
  )
}
