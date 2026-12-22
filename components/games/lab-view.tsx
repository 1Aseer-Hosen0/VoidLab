'use client'

import { useMemo, useRef, useState } from 'react'
import { games, lengthFilters } from '@/games/registry/game-registry'
import { PlatformShell } from '@/components/layout/platform-shell'
import { Library } from './library'

const ANY_LENGTH = lengthFilters[0].max

export function LabView() {
  const [query, setQuery] = useState('')
  const [genre, setGenre] = useState('All')
  const [max, setMax] = useState<number>(ANY_LENGTH)
  const searchRef = useRef<HTMLInputElement>(null)

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return games.filter(
      (g) =>
        (genre === 'All' || g.genre === genre) &&
        g.mins <= max &&
        (!q || `${g.name} ${g.genre} ${g.desc} ${g.ai ? 'vs cpu ai' : ''}`.toLowerCase().includes(q)),
    )
  }, [query, genre, max])

  const reset = () => {
    setQuery('')
    setGenre('All')
    setMax(ANY_LENGTH)
    searchRef.current?.focus()
  }

  return (
    <PlatformShell active="lab" search={{ query, onChange: setQuery, inputRef: searchRef }}>
      {({ message }) => (
        <Library
          query={query}
          genre={genre}
          max={max}
          list={list}
          onGenre={setGenre}
          onMax={setMax}
          onReset={reset}
          message={message}
        />
      )}
    </PlatformShell>
  )
}
