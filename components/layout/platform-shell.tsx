'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { GameDefinition } from '@/games/registry/game-types'
import { gameHref, games } from '@/games/registry/game-registry'
import { IconSprite } from '@/components/shared/icons'
import { Sidebar, type PlatformSection } from './sidebar'
import { TopBar } from './top-bar'
import { ProfilePanel } from './profile-panel'

export interface ShellSearch {
  query: string
  onChange: (value: string) => void
  inputRef: RefObject<HTMLInputElement | null>
}

export interface ShellTools {
  message: string
  announce: (message: string) => void
  openGame: (pool: GameDefinition[]) => string | null
}

export interface ShellPanelState {
  open: boolean
  onClose: () => void
  closeRef: RefObject<HTMLButtonElement | null>
}

interface PlatformShellProps {
  active: PlatformSection
  search?: ShellSearch
  /** Custom right-hand panel; rendered instead of the profile panel. */
  panel?: (state: ShellPanelState) => ReactNode
  /** Extra class on the shell root, for page-specific layout tweaks. */
  shellClass?: string
  /** Panel name used in the mobile avatar button label (default: profile). */
  panelName?: string
  children: (tools: ShellTools) => ReactNode
}

export function openPick(pool: GameDefinition[], navigate?: (href: string) => void) {
  if (!pool.length) return null
  const g = pool[(Math.random() * pool.length) | 0]
  const href = gameHref(g.slug)
  if (navigate) navigate(href)
  else window.location.assign(href)
  return `Opening ${g.name}…`
}

function isTypingTarget(el: Element | null) {
  if (!el) return false
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    (el as HTMLElement).isContentEditable
  )
}

export function PlatformShell({ active, search, panel, shellClass, panelName, children }: PlatformShellProps) {
  const router = useRouter()
  const [message, setMessage] = useState('')
  const [drawerOpen, setDrawerOpen] = useState(false)

  const fallbackSearchRef = useRef<HTMLInputElement>(null)
  const searchRef = search?.inputRef ?? fallbackSearchRef
  const avatarRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const drawerTouched = useRef(false)

  const announce = (text: string) => setMessage(text)

  const openGame = (pool: GameDefinition[]) => openPick(pool, (href) => router.push(href))

  const surprise = () => {
    const msg = openGame(games)
    if (msg) announce(msg)
  }

  const setDrawer = (open: boolean) => {
    drawerTouched.current = true
    setDrawerOpen(open)
  }

  // Landing on /lab?focus=search (top bar link or the "/" shortcut) focuses the field once.
  useEffect(() => {
    if (!search) return
    const url = new URL(window.location.href)
    if (url.searchParams.get('focus') !== 'search') return
    url.searchParams.delete('focus')
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
    search.inputRef.current?.focus()
    // Run on mount only: the focus flag is consumed once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!drawerTouched.current) return
    let inner = 0
    const frame = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => {
        ;(drawerOpen ? closeRef.current : avatarRef.current)?.focus()
      })
    })
    return () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(inner)
    }
  }, [drawerOpen])

  useEffect(() => {
    if (!drawerOpen) return
    const mq = window.matchMedia('(min-width: 1180px)')
    const onChange = () => {
      if (!mq.matches) return
      // Desktop shows the profile inline: drop the slide-over without moving focus to the hidden avatar.
      drawerTouched.current = false
      setDrawerOpen(false)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [drawerOpen])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement
      if (e.key === '/' && !isTypingTarget(el) && !drawerOpen) {
        e.preventDefault()
        if (search) search.inputRef.current?.focus()
        else router.push('/lab?focus=search')
      }
      if (e.key === 'Tab' && drawerOpen) {
        e.preventDefault()
        closeRef.current?.focus()
      }
      if (e.key === 'Escape') {
        if (search && el === search.inputRef.current && search.query) search.onChange('')
        else if (drawerOpen) setDrawer(false)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [drawerOpen, router, search])

  return (
    <>
      <IconSprite />
      <div className={shellClass ? `shell ${shellClass}` : 'shell'}>
        <Sidebar active={active} inert={drawerOpen} />
        <main inert={drawerOpen}>
          <TopBar
            query={search?.query}
            onQueryChange={search?.onChange}
            onSurprise={surprise}
            onOpenProfile={() => setDrawer(true)}
            profileOpen={drawerOpen}
            searchRef={searchRef}
            avatarRef={avatarRef}
            panelName={panelName}
          />
          <div className="scroll" tabIndex={-1}>
            <div className="wrap">{children({ message, announce, openGame })}</div>
          </div>
        </main>
        {panel ? (
          panel({ open: drawerOpen, onClose: () => setDrawer(false), closeRef })
        ) : (
          <ProfilePanel active={active} open={drawerOpen} onClose={() => setDrawer(false)} closeRef={closeRef} />
        )}
        <div className="scrim" hidden={!drawerOpen} onClick={() => setDrawer(false)} aria-hidden="true" />
      </div>
      <p className="sr" role="status" aria-live="polite">
        {message}
      </p>
    </>
  )
}
