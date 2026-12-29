import Link from 'next/link'
import type { Ref, RefObject } from 'react'
import { useAuth } from '@/components/auth/auth-provider'
import { Icon } from '@/components/shared/icons'
import { avatarInitial } from '@/lib/auth/validation'

interface TopBarProps {
  query?: string
  onQueryChange?: (value: string) => void
  onSurprise: () => void
  onOpenProfile: () => void
  profileOpen: boolean
  searchRef: RefObject<HTMLInputElement | null>
  avatarRef: Ref<HTMLButtonElement>
  /** What the right-hand panel is called in the avatar button label (default: profile). */
  panelName?: string
}

export function TopBar({
  query,
  onQueryChange,
  onSurprise,
  onOpenProfile,
  profileOpen,
  searchRef,
  avatarRef,
  panelName = 'profile',
}: TopBarProps) {
  const { loading, user } = useAuth()
  const initial = loading ? '…' : avatarInitial(user?.username, 'P')
  const label = user ? `Open ${panelName} menu for ${user.username}` : `Open ${panelName}`

  return (
    <header className="bar">
      <img className="mlogo" src="/logo/voidlab-wordmark.png" alt="VoidLab" width={400} height={51} />
      {onQueryChange ? (
        <div className="search" role="search">
          <Icon name="search" />
          <input
            ref={searchRef}
            id="q"
            type="search"
            placeholder={'Search games, genres, or \u201Cvs CPU\u201D'}
            aria-label="Search games"
            autoComplete="off"
            value={query ?? ''}
            onChange={(e) => onQueryChange(e.target.value)}
          />
          <kbd>/</kbd>
        </div>
      ) : (
        <Link className="search slink" href="/lab?focus=search">
          <Icon name="search" />
          <span>Search games, genres, or “vs CPU”</span>
          <kbd aria-hidden="true">/</kbd>
        </Link>
      )}
      <button className="btn" type="button" aria-label="Surprise me" onClick={onSurprise}>
        <Icon name="shuffle" />
        <span>Surprise me</span>
      </button>
      <button
        ref={avatarRef}
        className="cut av"
        type="button"
        aria-label={label}
        aria-expanded={profileOpen}
        aria-controls="me"
        onClick={onOpenProfile}
      >
        <span className="in">{initial}</span>
      </button>
    </header>
  )
}
