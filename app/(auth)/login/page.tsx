import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthCard, NotConfiguredNote } from '@/components/auth/auth-card'
import { LoginForm } from '@/components/auth/auth-forms'
import { AuthDivider, GoogleSignInButton } from '@/components/auth/google-button'
import { callbackErrorMessage } from '@/lib/auth/errors'
import { getAuthProviders } from '@/lib/auth/providers'
import { sanitizeNextPath } from '@/lib/auth/validation'
import { getSupabaseConfig } from '@/lib/supabase/config'

export const metadata: Metadata = { title: 'Sign in | VoidLab' }
export const dynamic = 'force-dynamic'

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function first(value: string | string[] | undefined): string | null {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value[0] ?? null
  return null
}

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const next = sanitizeNextPath(first(sp.next), '/account')
  const initialError = callbackErrorMessage(first(sp.error))
  const configured = getSupabaseConfig().configured
  const providers = configured ? await getAuthProviders() : { email: false, google: false }
  const registerHref = next && next !== '/account' ? `/register?next=${encodeURIComponent(next)}` : '/register'

  return (
    <AuthCard
      mode="login"
      switchHref={registerHref}
      title="Welcome back"
      lead="Sign in to pick up your stats, streaks, and progress on any device."
      footer={
        <p>
          New to VoidLab?{' '}
          <Link className="au-link" href={registerHref}>
            Create an account
          </Link>
        </p>
      }
    >
      {configured ? (
        <>
          {providers.google && (
            <div className="au-oauth-stack">
              <GoogleSignInButton next={next} />
              <AuthDivider label="or continue with email" />
            </div>
          )}
          <LoginForm next={next} initialError={initialError} />
        </>
      ) : (
        <NotConfiguredNote />
      )}
    </AuthCard>
  )
}
