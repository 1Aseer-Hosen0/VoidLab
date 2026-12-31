import Link from 'next/link'
import type { ReactNode } from 'react'

export function AuthCard({
  title,
  lead,
  children,
  footer,
  mode,
  switchHref,
}: {
  title: ReactNode
  lead: ReactNode
  children: ReactNode
  footer?: ReactNode
  /** Renders the Sign in / Create account segmented switcher inside the card header. */
  mode?: 'login' | 'register'
  /** Target URL for the opposite mode tab (preserves sanitized `?next=`). */
  switchHref?: string
}) {
  const loginHref = mode === 'register' && switchHref ? switchHref : '/login'
  const registerHref = mode === 'login' && switchHref ? switchHref : '/register'

  return (
    <div className="au-screen">
      <section className="cut au-card" aria-labelledby="auth-title">
        <div className="in">
          <div className="au-body">
            {mode && (
              <nav className="au-switch" aria-label="Authentication mode">
                <Link
                  href={loginHref}
                  className="au-switch-tab"
                  aria-current={mode === 'login' ? 'page' : undefined}
                >
                  Sign in
                </Link>
                <Link
                  href={registerHref}
                  className="au-switch-tab"
                  aria-current={mode === 'register' ? 'page' : undefined}
                >
                  Create account
                </Link>
              </nav>
            )}
            <div className="au-intro">
              <h1 className="au-title" id="auth-title">
                {title}
              </h1>
              <p className="au-lead">{lead}</p>
            </div>
            <div className="au-content">{children}</div>
          </div>
        </div>
      </section>
      <div className="au-alt">
        {footer}
        <p className="au-guest-line">
          Just want to play?{' '}
          <Link className="au-link-quiet" href="/">
            Continue as guest
          </Link>
        </p>
      </div>
    </div>
  )
}

export function NotConfiguredNote() {
  return (
    <div className="au-done">
      <p className="au-alert info">
        Accounts are not set up on this deployment yet. Keep playing as a guest; your stats and saves stay in this browser.
      </p>
      <Link className="btn pri au-submit" href="/">
        Continue as guest
      </Link>
    </div>
  )
}
