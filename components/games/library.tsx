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
  message: string
}

export function Library({ query, genre, max, list, onGenre, onMax, onReset, message }: LibraryProps) {
  const q = query.trim()
  return (
    <section className="lab" aria-labelledby="lab-title">
      <div className="sh lab-head">
        <h1 id="lab-title">Lab</h1>
        <span aria-live="polite">{`${list.length} of ${games.length} games`}</span>
      </div>
      <p className="lead lab-lead">Every game in one place. Filter by genre or time, or search from the bar above.</p>
      <p className="msg lab-msg" aria-hidden="true">
        {message}
      </p>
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
