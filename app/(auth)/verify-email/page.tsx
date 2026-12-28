import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthCard, NotConfiguredNote } from '@/components/auth/auth-card'
import { ResendVerificationForm } from '@/components/auth/auth-forms'
import { getSupabaseConfig } from '@/lib/supabase/config'

export const metadata: Metadata = { title: 'Verify your email | VoidLab' }
export const dynamic = 'force-dynamic'

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function first(value: string | string[] | undefined): string | null {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value[0] ?? null
  return null
}

export default async function VerifyEmailPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const email = first(sp.email)?.slice(0, 254) ?? ''
  const configured = getSupabaseConfig().configured

  return (
    <AuthCard
      title="Check your inbox"
      lead={
        email ? (
          <>
            We sent a verification link to <strong>{email}</strong>. Open it to activate your account, then sign in.
          </>
        ) : (
          'We sent a verification link to your email. Open it to activate your account, then sign in.'
        )
      }
      footer={
        <p>
          Already verified?{' '}
          <Link className="au-link" href="/login">
            Sign in
          </Link>
        </p>
      }
    >
      {configured ? (
        <>
          <ResendVerificationForm email={email} />
          <p className="au-note">The link can take a minute to arrive. Check spam or promotions folders if you don’t see it.</p>
        </>
      ) : (
        <NotConfiguredNote />
      )}
    </AuthCard>
  )
}
