import type { GameDefinition } from '@/games/registry/game-types'
import { games, genres, lengthFilters } from '@/games/registry/game-registry'
import { GameCard } from './game-card'

interface LibraryProps {
  query: string
  genre: string
  max: number
  list: GameDefinition[]
  onGenre: (genre: string) => void
  onMax: (max: number) => void
  onReset: () => void
}

export function Library({ query, genre, max, list, onGenre, onMax, onReset }: LibraryProps) {
  const q = query.trim()
  return (
    <section id="library">
      <div className="sh">
        <h2>Library</h2>
        <span aria-live="polite">{`${list.length} of ${games.length} games`}</span>
      </div>
      <div className="tools">
        <div className="chips" role="group" aria-label="Filter by genre">
          {genres.map((v) => (
            <button key={v} type="button" className="chip" aria-pressed={v === genre} onClick={() => onGenre(v)}>
              {v}
            </button>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Filter by length">
          {lengthFilters.map((f) => (
            <button key={f.max} type="button" className="chip" aria-pressed={f.max === max} onClick={() => onMax(f.max)}>
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <div className="grid">
        {list.map((g) => (
          <GameCard key={g.slug} game={g} />
        ))}
      </div>
      <div className="cut empty" hidden={list.length > 0}>
        <div className="in">
          <b>{q ? `Nothing matches \u201C${q}\u201D` : 'Nothing fits those filters'}</b>
          <p>{'Try a genre like puzzle, a word like \u201Cmemory\u201D, or let us choose for you.'}</p>
          <button className="btn" type="button" onClick={onReset}>
            Clear search and filters
          </button>
        </div>
      </div>
    </section>
  )
}
