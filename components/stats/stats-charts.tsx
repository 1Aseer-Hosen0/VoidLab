import Link from 'next/link'
import { gameHref } from '@/games/registry/game-registry'
import {
  BLACKJACK_START_BANK,
  fmtMoney,
  fmtNum,
  type EchoStats,
  type GenreRow,
  type ModeCompareTotals,
  type StreakRow,
  type WinRateRow,
} from './stats-data'

export function StreakChart({ rows }: { rows: StreakRow[] }) {
  const maxBest = Math.max(1, ...rows.map((r) => Math.max(r.best, r.current)))
  const hasAny = rows.some((r) => r.best > 0 || r.current > 0)

  if (!hasAny) {
    return (
      <p className="st-empty-note">
        No streaks recorded yet. Finish a daily puzzle in Day Up or win an unaided Drop Four match to start a streak.
      </p>
    )
  }

  return (
    <div className="st-bars" role="list" aria-label="Current and best streaks by game">
      {rows.map((r) => {
        const bestPct = r.best > 0 ? Math.max(3, (100 * r.best) / maxBest) : 0
        const curPct = r.current > 0 ? Math.max(3, (100 * r.current) / maxBest) : 0
        return (
          <div className="st-bar-row" role="listitem" key={r.id}>
            <div className="st-bar-head">
              <Link className="st-row-link" href={gameHref(r.slug)}>
                <span>{r.label}</span>
                <small>{r.kind}</small>
              </Link>
              <span className="st-bar-vals">
                <b className={r.current > 0 ? 'st-acc' : ''}>{r.current}</b>
                <span className="st-muted"> / {r.best} best</span>
              </span>
            </div>
            <div className="st-track" aria-hidden="true">
              {bestPct > 0 && <i className="st-fill-best" style={{ width: `${bestPct}%` }} />}
              {curPct > 0 && <i className="st-fill-cur" style={{ width: `${curPct}%` }} />}
            </div>
          </div>
        )
      })}
      <div className="st-legend" aria-hidden="true">
        <span>
          <i className="st-swatch cur" /> Current live streak
        </span>
        <span>
          <i className="st-swatch best" /> All-time best
        </span>
      </div>
    </div>
  )
}

export function WinRateChart({ rows }: { rows: WinRateRow[] }) {
  if (!rows.length) {
    return (
      <p className="st-empty-note">
        No win/loss games finished yet. Wordle, Sudoku, Minesweeper, and Drop Four (vs CPU) appear here once played.
      </p>
    )
  }

  return (
    <div className="st-bars" role="list" aria-label="Win rate comparison by game mode">
      {rows.map((r) => {
        const pct = Math.round(r.rate)
        const wonW = (100 * r.won) / r.played
        const drawW = (100 * r.draw) / r.played
        const lostW = (100 * r.lost) / r.played
        return (
          <div className="st-bar-row" role="listitem" key={r.id}>
            <div className="st-bar-head">
              <Link className="st-row-link" href={gameHref(r.slug)}>
                <span>{r.label}</span>
                <small>{r.kind}</small>
              </Link>
              <span className="st-bar-vals">
                <b>{pct}%</b>
                <span className="st-muted">
                  {' '}
                  ({r.won}W{r.draw > 0 ? ` ${r.draw}D` : ''} {r.lost}L)
                </span>
              </span>
            </div>
            <div className="st-track st-stack" aria-hidden="true">
              {wonW > 0 && <i className="st-fill-ok" style={{ width: `${wonW}%` }} />}
              {drawW > 0 && <i className="st-fill-draw" style={{ width: `${drawW}%` }} />}
              {lostW > 0 && <i className="st-fill-bad" style={{ width: `${lostW}%` }} />}
            </div>
          </div>
        )
      })}
      <div className="st-legend" aria-hidden="true">
        <span>
          <i className="st-swatch ok" /> Won
        </span>
        <span>
          <i className="st-swatch draw" /> Drawn
        </span>
        <span>
          <i className="st-swatch bad" /> Lost
        </span>
      </div>
    </div>
  )
}

export function ModeSplitBar({ modeCompare }: { modeCompare: ModeCompareTotals }) {
  const total = modeCompare.dailyRounds + modeCompare.practiceRounds
  const dailyPct = total > 0 ? (100 * modeCompare.dailyRounds) / total : 50
  const practicePct = total > 0 ? (100 * modeCompare.practiceRounds) / total : 50

  return (
    <div className="st-split">
      <div className="st-split-head">
        <span>
          <b>{fmtNum(modeCompare.dailyRounds)}</b> Daily rounds ({fmtNum(modeCompare.dailyWins)} won/solved)
        </span>
        <span>
          <b>{fmtNum(modeCompare.practiceRounds)}</b> Practice rounds ({fmtNum(modeCompare.practiceWins)} won/solved)
        </span>
      </div>
      <div className="st-track st-stack st-track-lg" aria-hidden="true">
        {total > 0 ? (
          <>
            {modeCompare.dailyRounds > 0 && <i className="st-fill-cur" style={{ width: `${dailyPct}%` }} />}
            {modeCompare.practiceRounds > 0 && <i className="st-fill-best" style={{ width: `${practicePct}%` }} />}
          </>
        ) : (
          <i className="st-fill-empty" style={{ width: '100%' }} />
        )}
      </div>
      <p className="st-caption">
        Across the four dual-mode games that share daily and practice totals: Wordle, Sudoku, Minesweeper, and Signal.
      </p>
    </div>
  )
}

export function GuessDistChart({
  dist,
  highlightTries,
  compact = false,
}: {
  dist: readonly number[]
  highlightTries: number | null
  compact?: boolean
}) {
  const max = Math.max(1, ...dist)
  const total = dist.reduce((a, b) => a + b, 0)

  return (
    <div className={`st-dist${compact ? ' compact' : ''}`} role="list" aria-label="Wordle guess distribution">
      {dist.map((n, i) => {
        const tries = i + 1
        const pct = n > 0 ? Math.max(5, (100 * n) / max) : 0
        const share = total > 0 ? Math.round((100 * n) / total) : 0
        const hl = highlightTries === tries
        return (
          <div className={`st-dist-row${hl ? ' hl' : ''}`} role="listitem" key={tries}>
            <span className="st-dist-k">{tries}</span>
            <div className="st-dist-track">
              {pct > 0 && <i style={{ width: `${pct}%` }} />}
            </div>
            <span className="st-dist-v">
              <b>{n}</b>
              {!compact && total > 0 && <small>{share}%</small>}
            </span>
          </div>
        )
      })}
    </div>
  )
}

export function GenreCoverageBars({ rows }: { rows: GenreRow[] }) {
  const maxRounds = Math.max(1, ...rows.map((r) => r.trackedRounds))

  return (
    <div className="st-genres" role="list" aria-label="Genre coverage">
      {rows.map((r) => {
        const coverPct = r.totalGames > 0 ? (100 * r.activeGames) / r.totalGames : 0
        const roundPct = r.trackedRounds > 0 ? Math.max(3, (100 * r.trackedRounds) / maxRounds) : 0
        return (
          <div className="st-genre-item" role="listitem" key={r.genre}>
            <div className="st-bar-head">
              <b>{r.genre}</b>
              <span className="st-muted">
                {r.activeGames}/{r.totalGames} games started
              </span>
            </div>
            <div className="st-track" aria-hidden="true">
              {coverPct > 0 && <i className="st-fill-cur" style={{ width: `${coverPct}%` }} />}
            </div>
            <div className="st-genre-sub">
              <span>
                {r.trackedRounds > 0
                  ? `${fmtNum(r.trackedRounds)} rounds · ${fmtNum(r.trackedWins)} wins/solves`
                  : 'Best score / bankroll games'}
              </span>
              {r.trackedRounds > 0 && (
                <span className="st-mini-meter" aria-hidden="true">
                  <i style={{ width: `${roundPct}%` }} />
                </span>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function BankrollGauge({ bank, peak }: { bank: number; peak: number }) {
  const scaleMax = Math.max(BLACKJACK_START_BANK * 2, peak, bank, BLACKJACK_START_BANK)
  const startPct = (100 * BLACKJACK_START_BANK) / scaleMax
  const bankPct = Math.max(0, Math.min(100, (100 * bank) / scaleMax))
  const peakPct = Math.max(0, Math.min(100, (100 * peak) / scaleMax))
  const up = bank >= BLACKJACK_START_BANK

  return (
    <div className="st-gauge">
      <div className="st-gauge-track" aria-hidden="true">
        <i className={`st-gauge-fill ${up ? 'ok' : 'bad'}`} style={{ width: `${bankPct}%` }} />
        <span className="st-gauge-mark start" style={{ left: `${startPct}%` }} />
        {peak > 0 && <span className="st-gauge-mark peak" style={{ left: `${peakPct}%` }} />}
      </div>
      <div className="st-gauge-labels">
        <span>$0</span>
        <span>Start {fmtMoney(BLACKJACK_START_BANK)}</span>
        <span>Peak {fmtMoney(peak)}</span>
      </div>
    </div>
  )
}

export function EchoCampaignGrid({ echo }: { echo: EchoStats }) {
  const totalDist = echo.starDist[0] + echo.starDist[1] + echo.starDist[2]
  const labels = ['1 star', '2 stars', '3 stars'] as const

  return (
    <div className="st-echo-extra">
      <div className="st-echo-grid" role="list" aria-label="Echo campaign levels 1 to 15">
        {echo.campaignStars.map((stars, i) => (
          <div
            key={i}
            role="listitem"
            className={`st-ecell s${stars}`}
            title={`Level ${i + 1}: ${stars === 0 ? 'Not cleared' : `${stars} of 3 stars`}`}
            aria-label={`Level ${i + 1}, ${stars === 0 ? 'not cleared' : `${stars} of 3 stars`}`}
          >
            <span>{i + 1}</span>
            <small>{stars > 0 ? `${stars}★` : '–'}</small>
          </div>
        ))}
      </div>
      {totalDist > 0 && (
        <div className="st-star-dist">
          {echo.starDist.map((count, i) => {
            const pct = (100 * count) / totalDist
            return (
              <div className="st-star-row" key={labels[i]}>
                <span>{labels[i]}</span>
                <div className="st-track">
                  {pct > 0 && <i className={i === 2 ? 'st-fill-cur' : i === 1 ? 'st-fill-ok' : 'st-fill-best'} style={{ width: `${Math.max(4, pct)}%` }} />}
                </div>
                <b>{count}</b>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
