import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthCard, NotConfiguredNote } from '@/components/auth/auth-card'
import { ForgotPasswordForm } from '@/components/auth/auth-forms'
import { getSupabaseConfig } from '@/lib/supabase/config'

export const metadata: Metadata = { title: 'Reset password | VoidLab' }
export const dynamic = 'force-dynamic'

export default function ForgotPasswordPage() {
  const configured = getSupabaseConfig().configured
  return (
    <AuthCard
      title="Reset your password"
      lead="Enter the email on your account and we’ll send a link to choose a new password."
      footer={
        <p>
          Remembered it?{' '}
          <Link className="au-link" href="/login">
            Sign in
          </Link>
        </p>
      }
    >
      {configured ? <ForgotPasswordForm /> : <NotConfiguredNote />}
    </AuthCard>
  )
}
