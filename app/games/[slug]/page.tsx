import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { games, gamesBySlug } from '@/games/registry/game-registry'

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
