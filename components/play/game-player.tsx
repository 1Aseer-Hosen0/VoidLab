'use client'

import dynamic from 'next/dynamic'
import type { ComponentType } from 'react'
import { isPlayable, type PlayableSlug } from '@/games/registry/playable-games'

// One lazy chunk per game keeps every game page from downloading the whole library.
const playable: Record<PlayableSlug, ComponentType> = {
  '2048': dynamic(() => import('./merge-game').then((m) => m.MergeGame)),
  'verbal-memory': dynamic(() => import('./verbal-memory-game').then((m) => m.VerbalMemoryGame)),
  'number-memory': dynamic(() => import('./number-memory-game').then((m) => m.NumberMemoryGame)),
  blackjack: dynamic(() => import('./blackjack-game').then((m) => m.BlackjackGame)),
}

export function GamePlayer({ slug }: { slug: string }) {
  if (!isPlayable(slug)) return null
  const Game = playable[slug]
  return <Game />
}
