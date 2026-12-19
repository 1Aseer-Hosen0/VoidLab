import type { ComponentType } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { games, gamesBySlug } from '@/games/registry/game-registry'
import { BlackjackGame } from '@/components/play/blackjack-game'
import { MergeGame } from '@/components/play/merge-game'
import { NumberMemoryGame } from '@/components/play/number-memory-game'
import { VerbalMemoryGame } from '@/components/play/verbal-memory-game'
import '@/components/cards/cards.css'
import '@/components/play/game.css'

const playable: Record<string, ComponentType> = {
  '2048': MergeGame,
  'verbal-memory': VerbalMemoryGame,
  'number-memory': NumberMemoryGame,
  blackjack: BlackjackGame,
}

export function generateStaticParams() {
  return games.map((g) => ({ slug: g.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const game = gamesBySlug[slug]
  return { title: game ? `${game.name} | VoidLab` : 'VoidLab' }
}

export default async function GamePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const game = gamesBySlug[slug]
  if (!game) notFound()

  const Game = playable[slug]
  if (Game) return <Game />

  return (
    <main className="stub">
      <div>
        <h1>{game.name}</h1>
        This tab is where {game.name} will run.
        <br />
        <small>Game module not built yet. Prototype stub.</small>
      </div>
    </main>
  )
}
