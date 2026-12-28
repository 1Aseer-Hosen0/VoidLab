import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthCard, NotConfiguredNote } from '@/components/auth/auth-card'
import { ResetPasswordForm } from '@/components/auth/auth-forms'
import { getSupabaseConfig } from '@/lib/supabase/config'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Choose a new password | VoidLab' }
export const dynamic = 'force-dynamic'

export default async function ResetPasswordPage() {
  const configured = getSupabaseConfig().configured
  let hasRecoverySession = false
  if (configured) {
    const supabase = await createSupabaseServerClient()
    if (supabase) {
      try {
        const { data, error } = await supabase.auth.getClaims()
        hasRecoverySession = !error && typeof data?.claims?.sub === 'string'
      } catch {
        hasRecoverySession = false
      }
    }
  }

  let body
  if (!configured) {
    body = <NotConfiguredNote />
  } else if (!hasRecoverySession) {
    body = (
      <div className="au-done">
        <p className="au-alert bad" role="alert">
          This reset link is invalid or has expired. Request a new one to continue.
        </p>
        <Link className="btn pri au-submit" href="/forgot-password">
          Request a new link
        </Link>
      </div>
    )
  } else {
    body = <ResetPasswordForm />
  }

  return (
    <AuthCard
      title="Choose a new password"
      lead="Your reset link signed you in for this step only. Pick a password you’ll remember."
      footer={
        <p>
          <Link className="au-link" href="/login">
            Back to sign in
          </Link>
        </p>
      }
    >
      {body}
    </AuthCard>
  )
}
