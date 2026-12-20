'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { GameDefinition } from '@/games/registry/game-types'
import { gameHref, games, lengthFilters } from '@/games/registry/game-registry'
import { IconSprite } from '@/components/shared/icons'
import { Hero } from '@/components/dashboard/hero'
import { Library } from '@/components/games/library'
import { Sidebar, type SectionId } from './sidebar'
import { TopBar } from './top-bar'
import { ProfilePanel } from './profile-panel'

const sectionIds: SectionId[] = ['top', 'library']
const ANY_LENGTH = lengthFilters[0].max

function openGame(game: GameDefinition) {
  window.open(gameHref(game.slug), '_blank', 'noopener')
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

export function HomeShell() {
  const [query, setQuery] = useState('')
  const [genre, setGenre] = useState('All')
  const [max, setMax] = useState<number>(ANY_LENGTH)
  const [message, setMessage] = useState('')
  const [active, setActive] = useState<SectionId>('top')
  const [drawerOpen, setDrawerOpen] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const avatarRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const drawerTouched = useRef(false)

  const searching = query.trim().length > 0

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return games.filter(
      (g) =>
        (genre === 'All' || g.genre === genre) &&
        g.mins <= max &&
        (!q || `${g.name} ${g.genre} ${g.desc} ${g.ai ? 'vs cpu ai' : ''}`.toLowerCase().includes(q)),
    )
  }, [query, genre, max])

  const pick = (pool: GameDefinition[]) => {
    if (!pool.length) return
    const g = pool[(Math.random() * pool.length) | 0]
    openGame(g)
    setMessage(`Opened ${g.name} in a new tab. Not feeling it? Press again for another.`)
  }

  const reset = () => {
    setQuery('')
    setGenre('All')
    setMax(ANY_LENGTH)
    searchRef.current?.focus()
  }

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

  const setDrawer = (open: boolean) => {
    drawerTouched.current = true
    setDrawerOpen(open)
  }

  useEffect(() => {
    if (!drawerOpen) return
    const mq = window.matchMedia('(min-width: 1180px)')
    const onChange = () => {
      if (mq.matches) setDrawer(false)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [drawerOpen])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement
      if (e.key === '/' && !isTypingTarget(el) && !drawerOpen) {
        e.preventDefault()
        searchRef.current?.focus()
      }
      if (e.key === 'Tab' && drawerOpen) {
        e.preventDefault()
        closeRef.current?.focus()
      }
      if (e.key === 'Escape') {
        if (el === searchRef.current && searchRef.current?.value) setQuery('')
        else if (drawerOpen) setDrawer(false)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [drawerOpen])

  useEffect(() => {
    const sc = scrollRef.current
    if (!sc) return
    const onScroll = () => {
      const y = sc.scrollTop + 140
      let k = 0
      sectionIds.forEach((id, i) => {
        const el = document.getElementById(id)
        if (el && el.offsetTop <= y && !el.hidden) k = i
      })
      setActive(sectionIds[k])
    }
    sc.addEventListener('scroll', onScroll, { passive: true })
    return () => sc.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <>
      <IconSprite />
      <div className="shell">
        <Sidebar active={active} inert={drawerOpen} />
        <main inert={drawerOpen}>
          <TopBar
            query={query}
            onQueryChange={setQuery}
            onSurprise={() => pick(games)}
            onOpenProfile={() => setDrawer(true)}
            profileOpen={drawerOpen}
            searchRef={searchRef}
            avatarRef={avatarRef}
          />
          <div className="scroll" ref={scrollRef} tabIndex={-1}>
            <div className="wrap">
              <Hero
                hidden={searching}
                message={message}
                onQuickStart={(lo, hi) => pick(games.filter((g) => g.mins >= lo && g.mins <= hi))}
              />
              <Library query={query} genre={genre} max={max} list={list} onGenre={setGenre} onMax={setMax} onReset={reset} />
            </div>
          </div>
        </main>
        <ProfilePanel open={drawerOpen} onClose={() => setDrawer(false)} closeRef={closeRef} />
        <div className="scrim" hidden={!drawerOpen} onClick={() => setDrawer(false)} aria-hidden="true" />
      </div>
      <p className="sr" role="status" aria-live="polite">
        {message}
      </p>
    </>
  )
}
