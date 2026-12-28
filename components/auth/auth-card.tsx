import Link from 'next/link'
import type { ReactNode } from 'react'

export function AuthCard({
  title,
  lead,
  children,
  footer,
}: {
  title: ReactNode
  lead: ReactNode
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div className="au-screen">
      <div className="au-intro">
        <h1 className="au-title" id="auth-title">
          {title}
        </h1>
        <p className="au-lead">{lead}</p>
      </div>
      <section className="cut au-card" aria-labelledby="auth-title">
        <div className="in">
          <div className="au-body">{children}</div>
        </div>
      </section>
      {footer && <div className="au-alt">{footer}</div>}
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
