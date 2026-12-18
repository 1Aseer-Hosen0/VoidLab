import { gameHref, gamesBySlug, resumeEntries } from '@/games/registry/game-registry'
import { GameArt } from '@/components/games/game-art'

export function ResumeSection({ hidden }: { hidden: boolean }) {
  return (
    <section className="pre" id="resume" hidden={hidden}>
      <div className="sh">
        <h2>Jump back in</h2>
        <span>Saved on this device</span>
      </div>
      <div className="rgrid">
        {resumeEntries.map((r) => {
          const g = gamesBySlug[r.slug]
          return (
            <a key={r.slug} className="cut card rs" href={gameHref(r.slug)} target="_blank" rel="noopener">
              <span className="in">
                <GameArt kind={g.art} />
                <span className="tx">
                  <b>{g.name}</b>
                  <small>{r.note}</small>
                  <span className="prog">
                    <i style={{ width: `${r.progress}%` }} />
                  </span>
                </span>
              </span>
            </a>
          )
        })}
      </div>
    </section>
  )
}
