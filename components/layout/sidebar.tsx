'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useAuth } from '@/components/auth/auth-provider'
import { Icon, type IconName } from '@/components/shared/icons'
import { avatarInitial } from '@/lib/auth/validation'

export type PlatformSection =
  | 'void'
  | 'day-up'
  | 'lab'
  | 'stats'
  | 'leaderboard'
  | 'settings'
  | 'account'
  | 'terms'
  | 'privacy'

const links: { id: PlatformSection; label: string; href: string; icon: IconName }[] = [
  { id: 'void', label: 'Void', href: '/', icon: 'void' },
  { id: 'day-up', label: 'Day Up', href: '/day-up', icon: 'sun' },
  { id: 'lab', label: 'Lab', href: '/lab', icon: 'grid' },
  { id: 'stats', label: 'Stats', href: '/stats', icon: 'chart' },
  { id: 'leaderboard', label: 'Leaderboard', href: '/leaderboard', icon: 'cup' },
  { id: 'settings', label: 'Settings', href: '/settings', icon: 'set' },
]

function NavAccount() {
  const { configured, loading, user, signOut } = useAuth()
  const [busy, setBusy] = useState(false)

  if (loading) {
    return <div className="nav-account nav-account-wait" aria-hidden="true" />
  }

  if (user) {
    const handleLogout = async () => {
      if (busy) return
      setBusy(true)
      try {
        await signOut()
      } finally {
        setBusy(false)
      }
    }

    return (
      <div className="nav-account">
        <Link className="nav-ac-user" href="/account">
          <span className="cut nav-ac-av" aria-hidden="true">
            <span className="in">{avatarInitial(user.username, 'P')}</span>
          </span>
          <span className="nav-ac-id">
            <b>{user.username}</b>
            <small>Account settings</small>
          </span>
        </Link>
        <button className="btn nav-ac-btn" type="button" onClick={handleLogout} disabled={busy}>
          {busy ? 'Logging out…' : 'Log out'}
        </button>
      </div>
    )
  }

  return (
    <div className="nav-account">
      <p className="nav-ac-status">Guest mode</p>
      <p className="nav-ac-note">Your stats and saves stay in this browser.</p>
      {configured ? (
        <div className="nav-ac-actions">
          <Link className="btn pri nav-ac-btn" href="/login">
            Sign in
          </Link>
          <Link className="btn nav-ac-btn" href="/register">
            Create account
          </Link>
        </div>
      ) : (
        <p className="nav-ac-note">Accounts are not set up on this deployment yet.</p>
      )}
    </div>
  )
}

export function Sidebar({ active, inert }: { active: PlatformSection; inert?: boolean }) {
  return (
    <aside className="nav" inert={inert || undefined}>
      <Link className="logo" href="/">
        <img src="/logo/voidlab-wordmark.png" alt="VoidLab" width={400} height={51} />
      </Link>
      <nav aria-label="Main">
        <ul>
          {links.map((l) => (
            <li key={l.id}>
              <Link href={l.href} aria-label={l.label} aria-current={active === l.id ? 'page' : undefined}>
                <Icon name={l.icon} />
                <span>{l.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <NavAccount />
      <div className="nav-foot">
        <nav className="nav-legal" aria-label="Legal">
          <Link href="/terms" aria-current={active === 'terms' ? 'page' : undefined}>
            Terms
          </Link>
          <Link href="/privacy" aria-current={active === 'privacy' ? 'page' : undefined}>
            Privacy
          </Link>
        </nav>
        <p className="tip">
          Press <kbd>/</kbd> to search
        </p>
      </div>
    </aside>
  )
}
