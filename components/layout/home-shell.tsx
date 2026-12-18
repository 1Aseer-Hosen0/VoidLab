'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { GameDefinition } from '@/games/registry/game-types'
import { gameHref, games } from '@/games/registry/game-registry'
import { IconSprite } from '@/components/shared/icons'
import { Hero } from '@/components/dashboard/hero'
import { ResumeSection } from '@/components/dashboard/resume-section'
import { Library } from '@/components/games/library'
import { Sidebar, type SectionId } from './sidebar'
import { TopBar } from './top-bar'
import { ProfilePanel } from './profile-panel'

const sectionIds: SectionId[] = ['top', 'resume', 'library']

function openGame(game: GameDefinition) {
  window.open(gameHref(game.slug), '_blank', 'noopener')
}

export function HomeShell() {
  const [query, setQuery] = useState('')
  const [genre, setGenre] = useState('All')
  const [max, setMax] = useState(99)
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
    const g = pool[(Math.random() * pool.length) | 0]
    openGame(g)
    setMessage(`Opened ${g.name} in a new tab. Not feeling it? Press again for another.`)
  }

  const reset = () => {
    setQuery('')
    setGenre('All')
    setMax(99)
    searchRef.current?.focus()
  }

  useEffect(() => {
    if (!drawerTouched.current) return
    ;(drawerOpen ? closeRef.current : avatarRef.current)?.focus()
  }, [drawerOpen])

  const setDrawer = (open: boolean) => {
    drawerTouched.current = true
    setDrawerOpen(open)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement
      if (e.key === '/' && !(el && /INPUT|TEXTAREA/.test(el.tagName))) {
        e.preventDefault()
        searchRef.current?.focus()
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
      <Sidebar active={active} />
      <main>
        <TopBar
          query={query}
          onQueryChange={setQuery}
          onSurprise={() => pick(games)}
          onOpenProfile={() => setDrawer(true)}
          profileOpen={drawerOpen}
          searchRef={searchRef}
          avatarRef={avatarRef}
        />
        <div className="scroll" ref={scrollRef}>
          <div className="wrap">
            <Hero
              hidden={searching}
              message={message}
              onQuickStart={(lo, hi) => pick(games.filter((g) => g.mins >= lo && g.mins <= hi))}
            />
            <ResumeSection hidden={searching} />
            <Library query={query} genre={genre} max={max} list={list} onGenre={setGenre} onMax={setMax} onReset={reset} />
          </div>
        </div>
      </main>
      <ProfilePanel open={drawerOpen} onClose={() => setDrawer(false)} closeRef={closeRef} />
      <div className="scrim" hidden={!drawerOpen} onClick={() => setDrawer(false)} />
    </>
  )
}
