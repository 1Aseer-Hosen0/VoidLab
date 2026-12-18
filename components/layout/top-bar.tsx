import type { Ref } from 'react'
import { Icon } from '@/components/shared/icons'

interface TopBarProps {
  query: string
  onQueryChange: (value: string) => void
  onSurprise: () => void
  onOpenProfile: () => void
  profileOpen: boolean
  searchRef: Ref<HTMLInputElement>
  avatarRef: Ref<HTMLButtonElement>
}

export function TopBar({ query, onQueryChange, onSurprise, onOpenProfile, profileOpen, searchRef, avatarRef }: TopBarProps) {
  return (
    <header className="bar">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="mlogo" src="/logo/voidlab-wordmark.png" alt="VoidLab" width={400} height={51} />
      <div className="search" role="search">
        <Icon name="search" />
        <input
          ref={searchRef}
          id="q"
          type="search"
          placeholder={'Search games, genres, or \u201Cvs CPU\u201D'}
          aria-label="Search games"
          autoComplete="off"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
        />
        <kbd>/</kbd>
      </div>
      <button className="btn" type="button" onClick={onSurprise}>
        <Icon name="shuffle" />
        <span>Surprise me</span>
      </button>
      <button
        ref={avatarRef}
        className="cut av"
        type="button"
        aria-label="Open profile"
        aria-expanded={profileOpen}
        aria-controls="me"
        onClick={onOpenProfile}
      >
        <span className="in">P4</span>
      </button>
    </header>
  )
}
