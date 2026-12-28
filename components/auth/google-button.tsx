'use client'

import { useState } from 'react'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'
import { getSupabaseConfig } from '@/lib/supabase/config'

function GoogleMark() {
  return (
    <svg className="au-gmark" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        fill="#EA4335"
        d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.7 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.5 13.4 17.8 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z"
      />
      <path
        fill="#FBBC05"
        d="M10.5 28.6c-.5-1.5-.8-3-.8-4.6s.3-3.1.8-4.6l-7.9-6.2C1 16.3 0 20 0 24s1 7.7 2.6 10.8l7.9-6.2z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.2 0 11.4-2 15.6-5.8l-7.7-6c-2.1 1.4-4.8 2.3-7.9 2.3-6.2 0-11.5-3.9-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z"
      />
    </svg>
  )
}

/**
 * Starts the Supabase Google OAuth (PKCE) flow in the browser. The code
 * verifier is stored in a cookie by the browser client and exchanged for a
 * session by /auth/callback.
 */
export function GoogleSignInButton({
  next,
  label = 'Continue with Google',
}: {
  next: string
  label?: string
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleClick = async () => {
    if (busy) return
    setBusy(true)
    setError(null)

    const supabase = getSupabaseBrowserClient()
    if (!supabase) {
      setError('Google sign-in is not available right now. Use your email and password instead.')
      setBusy(false)
      return
    }

    const { siteUrl } = getSupabaseConfig()
    const redirectTo = `${siteUrl}/auth/callback?next=${encodeURIComponent(next)}`
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: { prompt: 'select_account' },
        },
      })
      if (oauthError) {
        setError('Could not start Google sign-in. Try again, or use your email and password.')
        setBusy(false)
      }
      // On success the browser navigates to Google; leave the button pending.
    } catch {
      setError('Could not reach Google sign-in. Check your connection and try again.')
      setBusy(false)
    }
  }

  return (
    <div className="au-oauth">
      <button
        type="button"
        className="btn au-google"
        onClick={handleClick}
        disabled={busy}
        aria-busy={busy}
      >
        <GoogleMark />
        <span>{busy ? 'Opening Google…' : label}</span>
      </button>
      {error && (
        <p className="au-alert bad" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

export function AuthDivider({ label = 'or' }: { label?: string }) {
  return (
    <div className="au-divider" role="separator" aria-label={label}>
      <span>{label}</span>
    </div>
  )
}
