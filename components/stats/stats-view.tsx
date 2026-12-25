'use client'

import Link from 'next/link'
import { useState } from 'react'
import { PlatformShell } from '@/components/layout/platform-shell'
import { Countdown } from '@/components/day-up/countdown'
import { STATE_LABEL } from '@/components/day-up/daily'
import { Icon } from '@/components/shared/icons'
import { gameHref, gamesBySlug } from '@/games/registry/game-registry'
import { GenreCoverageBars, ModeSplitBar, StreakChart, WinRateChart } from './stats-charts'
import {
  BOARD_LEVELS,
  BOARD_LEVEL_LABELS,
  SUDOKU_LEVELS,
  SUDOKU_LEVEL_LABELS,
  exportStatsJson,
  fmtDuration,
  fmtMoney,
  fmtNum,
  fmtPct,
  type PlatformStats,
} from './stats-data'
import {
  BlackjackStatCard,
  DropFourStatCard,
  EchoStatCard,
  MergeStatCard,
  MinesweeperStatCard,
  SignalStatCard,
  SimpleBestStatCard,
  SudokuStatCard,
  WordleStatCard,
} from './stats-game-cards'
import { usePlatformStats } from './use-platform-stats'

type GameFilter = 'all' | 'active' | 'daily' | 'records' | 'Puzzle' | 'Word' | 'Logic' | 'Card'

const FILTER_OPTIONS: { id: GameFilter; label: string }[] = [
  { id: 'all', label: 'All games' },
  { id: 'active', label: 'Played' },
  { id: 'daily', label: 'Daily' },
  { id: 'records', label: 'Best score & card' },
  { id: 'Puzzle', label: 'Puzzle' },
  { id: 'Word', label: 'Word' },
  { id: 'Logic', label: 'Logic' },
  { id: 'Card', label: 'Card' },
]

function matchesFilter(slug: string, filter: GameFilter, stats: PlatformStats): boolean {
  const g = gamesBySlug[slug]
  if (!g) return false
  if (filter === 'all') return true
  if (filter === 'active') return !!stats.activeBySlug[slug]
  if (filter === 'daily') return !!g.daily
  if (filter === 'records') return !g.daily
  return g.genre === filter
}

function formatNames(names: string[], fallback: string): string {
  if (!names.length) return fallback
  if (names.length <= 2) return names.join(', ')
  return `${names.slice(0, 2).join(', ')} +${names.length - 2}`
}

export function StatsView() {
  const { stats, refresh } = usePlatformStats()
  const [filter, setFilter] = useState<GameFilter>('all')

  const gameOrder = [
    'wordle',
    'sudoku',
    'minesweeper',
    'signal',
    'dropfour',
    'echo',
    '2048',
    'blackjack',
    'verbal-memory',
    'number-memory',
    'visual-memory',
  ] as const

  const renderCard = (slug: (typeof gameOrder)[number], s: PlatformStats) => {
    switch (slug) {
      case 'wordle':
        return <WordleStatCard key={slug} stats={s.games.wordle} />
      case 'sudoku':
        return <SudokuStatCard key={slug} stats={s.games.sudoku} />
      case 'minesweeper':
        return <MinesweeperStatCard key={slug} stats={s.games.minesweeper} />
      case 'signal':
        return <SignalStatCard key={slug} stats={s.games.signal} />
      case 'dropfour':
        return <DropFourStatCard key={slug} stats={s.games.dropfour} />
      case 'echo':
        return <EchoStatCard key={slug} stats={s.games.echo} />
      case '2048':
        return <MergeStatCard key={slug} stats={s.games.merge} />
      case 'blackjack':
        return <BlackjackStatCard key={slug} stats={s.games.blackjack} />
      case 'verbal-memory':
        return (
          <SimpleBestStatCard
            key={slug}
            slug={slug}
            best={s.games.verbal.best}
            hasData={s.games.verbal.hasData}
            metricLabel="Best score"
            unit="Words judged"
            note="Verbal Memory saves your highest run score only. Total runs played is not saved."
          />
        )
      case 'number-memory':
        return (
          <SimpleBestStatCard
            key={slug}
            slug={slug}
            best={s.games.number.best}
            hasData={s.games.number.hasData}
            metricLabel="Best level"
            unit="Digits remembered"
            note="Number Memory saves your highest level cleared only. Total runs played is not saved."
          />
        )
      case 'visual-memory':
        return (
          <SimpleBestStatCard
            key={slug}
            slug={slug}
            best={s.games.visual.best}
            hasData={s.games.visual.hasData}
            metricLabel="Best level"
            unit="Highest level reached"
            note="Visual Memory saves your highest level reached only. Total runs played is not saved."
          />
        )
    }
  }

  return (
    <PlatformShell active="stats">
      {({ message, announce }) => {
        const visibleSlugs = stats ? gameOrder.filter((slug) => matchesFilter(slug, filter, stats)) : []

        const fastestEntries: { id: string; game: string; slug: string; level: string; daily?: number; practice?: number; extra?: string }[] = stats
          ? [
              ...SUDOKU_LEVELS.filter(
                (lvl) => stats.games.sudoku.daily.times[lvl] !== undefined || stats.games.sudoku.practice.times[lvl] !== undefined,
              ).map((lvl) => ({
                id: `sudoku-${lvl}`,
                game: 'Sudoku',
                slug: 'sudoku',
                level: SUDOKU_LEVEL_LABELS[lvl],
                daily: stats.games.sudoku.daily.times[lvl],
                practice: stats.games.sudoku.practice.times[lvl],
              })),
              ...BOARD_LEVELS.filter(
                (lvl) =>
                  stats.games.minesweeper.daily.times[lvl] !== undefined ||
                  stats.games.minesweeper.practice.times[lvl] !== undefined,
              ).map((lvl) => {
                const dr = stats.games.minesweeper.daily.rates[lvl]
                const pr = stats.games.minesweeper.practice.rates[lvl]
                const parts: string[] = []
                if (dr !== undefined) parts.push(`Daily ${dr.toFixed(2)} 3BV/s`)
                if (pr !== undefined) parts.push(`Practice ${pr.toFixed(2)} 3BV/s`)
                return {
                  id: `ms-${lvl}`,
                  game: 'Minesweeper',
                  slug: 'minesweeper',
                  level: BOARD_LEVEL_LABELS[lvl],
                  daily: stats.games.minesweeper.daily.times[lvl],
                  practice: stats.games.minesweeper.practice.times[lvl],
                  extra: parts.join(' · ') || undefined,
                }
              }),
              ...BOARD_LEVELS.filter(
                (lvl) => stats.games.signal.daily.times[lvl] !== undefined || stats.games.signal.practice.times[lvl] !== undefined,
              ).map((lvl) => ({
                id: `signal-${lvl}`,
                game: 'Signal',
                slug: 'signal',
                level: BOARD_LEVEL_LABELS[lvl],
                daily: stats.games.signal.daily.times[lvl],
                practice: stats.games.signal.practice.times[lvl],
              })),
            ]
          : []

        return (
          <div className="st" aria-labelledby="st-title">
            <header className="st-head">
              <div>
                <h1 id="st-title">Stats</h1>
                <p className="lead">
                  Everything recorded across VoidLab in this browser. Live daily streaks, win rates, personal bests, and saved runs.
                </p>
              </div>
              <div className="st-actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    refresh()
                    announce('Stats refreshed from local browser storage.')
                  }}
                >
                  <Icon name="reset" />
                  Refresh
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={!stats}
                  onClick={() => {
                    if (!stats) return
                    exportStatsJson(stats)
                    announce('Exported VoidLab stats as JSON.')
                  }}
                >
                  <Icon name="chart" />
                  Export JSON
                </button>
              </div>
            </header>

            {message && (
              <p className="msg st-msg" aria-hidden="true">
                {message}
              </p>
            )}

            {stats && (
              <>
                {/* Top KPI Overview */}
                <section className="st-kpi-grid" aria-label="Overall summary">
                  <article className="cut st-kpi">
                    <div className="in">
                      <span className="st-kpi-label">Games started</span>
                      <b className="st-kpi-val">
                        {stats.activeGames}
                        <i>/{stats.totalGames}</i>
                      </b>
                      <small>{stats.totalGames - stats.activeGames} unplayed</small>
                    </div>
                  </article>
                  <article className="cut st-kpi">
                    <div className="in">
                      <span className="st-kpi-label">Tracked rounds &amp; solves</span>
                      <b className="st-kpi-val">{fmtNum(stats.totalTrackedRounds)}</b>
                      <small>{fmtNum(stats.totalTrackedWins)} wins or solves recorded</small>
                    </div>
                  </article>
                  <article className="cut st-kpi">
                    <div className="in">
                      <span className="st-kpi-label">Overall win rate</span>
                      <b className="st-kpi-val">{fmtPct(stats.winLossWon, stats.winLossPlayed)}</b>
                      <small>
                        {stats.winLossPlayed > 0
                          ? `${fmtNum(stats.winLossWon)} won of ${fmtNum(stats.winLossPlayed)} W/L games`
                          : 'No W/L games finished yet'}
                      </small>
                    </div>
                  </article>
                  <article className="cut st-kpi">
                    <div className="in">
                      <span className="st-kpi-label">Today’s Day Up</span>
                      <b className="st-kpi-val">
                        {stats.dailySolvedToday}
                        <i>/{stats.dailyTotalGames}</i>
                      </b>
                      <small className="st-kpi-cd">
                        Resets in <Countdown className="cdv" />
                      </small>
                    </div>
                  </article>
                  <article className="cut st-kpi">
                    <div className="in">
                      <span className="st-kpi-label">Top active daily streak</span>
                      <b className={`st-kpi-val${stats.topLiveDailyStreak.streak > 0 ? ' st-acc' : ''}`}>
                        {stats.topLiveDailyStreak.streak}
                      </b>
                      <small>{formatNames(stats.topLiveDailyStreak.names, 'No active streak')}</small>
                    </div>
                  </article>
                  <article className="cut st-kpi">
                    <div className="in">
                      <span className="st-kpi-label">Best daily streak ever</span>
                      <b className="st-kpi-val">{stats.topBestDailyStreak.streak}</b>
                      <small>{formatNames(stats.topBestDailyStreak.names, 'No streak record yet')}</small>
                    </div>
                  </article>
                </section>

                {/* Honest empty banner when brand-new */}
                {stats.activeGames === 0 && (
                  <article className="cut st-banner">
                    <div className="in">
                      <div>
                        <h2>No stats recorded yet</h2>
                        <p>
                          Play any game in this browser and your scores, streaks, best times, and guess distributions will appear here automatically. Nothing is faked or sent to a server.
                        </p>
                      </div>
                      <div className="st-banner-actions">
                        <Link className="btn pri" href="/day-up">
                          <Icon name="play" />
                          Open Day Up
                        </Link>
                        <Link className="btn" href="/lab">
                          <Icon name="grid" />
                          Browse Lab
                        </Link>
                      </div>
                    </div>
                  </article>
                )}

                {/* In-progress saved runs */}
                {stats.activeRuns.length > 0 && (
                  <section className="st-section" aria-labelledby="st-active-title">
                    <div className="sh">
                      <h2 id="st-active-title">Saved runs in progress</h2>
                      <span>{stats.activeRuns.length} ready to resume</span>
                    </div>
                    <ul className="st-runs">
                      {stats.activeRuns.map((run) => (
                        <li key={`${run.slug}-${run.modeLabel}`}>
                          <Link className="cut st-run-card" href={gameHref(run.slug)}>
                            <span className="in">
                              <span className="st-run-info">
                                <b>{run.gameName}</b>
                                <span>{run.modeLabel}</span>
                                <small>{run.detail}</small>
                              </span>
                              <span className="st-run-go">
                                <Icon name="play" />
                                Resume
                              </span>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {/* Daily Hub Analytics */}
                <section className="st-section" aria-labelledby="st-daily-title">
                  <div className="sh">
                    <h2 id="st-daily-title">Day Up overview</h2>
                    <span>{stats.dateLabel}</span>
                  </div>
                  <div className="cut st-panel">
                    <div className="in">
                      <div className="st-table-wrap">
                        <table className="st-table st-daily-table">
                          <thead>
                            <tr>
                              <th scope="col">Game</th>
                              <th scope="col">Today</th>
                              <th scope="col">Live streak</th>
                              <th scope="col">Best streak</th>
                              <th scope="col">Total solved</th>
                              <th scope="col">Highlight</th>
                              <th scope="col">Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {stats.dailyRows.map((row) => {
                              const actionLabel =
                                row.status.state === 'new'
                                  ? 'Play'
                                  : row.status.state === 'play'
                                    ? 'Continue'
                                    : 'View'
                              return (
                                <tr key={row.slug}>
                                  <th scope="row">
                                    <Link className="st-table-link" href={gameHref(row.slug)}>
                                      {row.name}
                                    </Link>
                                  </th>
                                  <td>
                                    <span className={`dstate ${row.status.state}`}>{STATE_LABEL[row.status.state]}</span>
                                  </td>
                                  <td className={row.status.streak > 0 ? 'st-acc' : ''}>{row.status.streak}</td>
                                  <td>{row.status.best}</td>
                                  <td>{fmtNum(row.totalSolved)}</td>
                                  <td className="st-muted">{row.highlight}</td>
                                  <td>
                                    <Link className="st-inline-btn" href={gameHref(row.slug)}>
                                      {actionLabel}
                                    </Link>
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                      <ModeSplitBar modeCompare={stats.modeCompare} />
                    </div>
                  </div>
                </section>

                {/* Streaks & Win Rates side-by-side */}
                <section className="st-section" aria-labelledby="st-compare-title">
                  <div className="sh">
                    <h2 id="st-compare-title">Streaks &amp; win rates</h2>
                    <span>Cross-game performance comparisons</span>
                  </div>
                  <div className="st-two-col">
                    <article className="cut st-panel">
                      <div className="in">
                        <h3 className="st-panel-title">Active vs. best streaks</h3>
                        <StreakChart rows={stats.streakRows} />
                      </div>
                    </article>
                    <article className="cut st-panel">
                      <div className="in">
                        <h3 className="st-panel-title">Win rate comparison</h3>
                        <WinRateChart rows={stats.winRateRows} />
                        <p className="st-caption">
                          Includes only modes that record both wins and losses/attempts. Signal and Echo track solves without losses.
                        </p>
                      </div>
                    </article>
                  </div>
                </section>

                {/* Personal Records & Genre Coverage */}
                <section className="st-section" aria-labelledby="st-records-title">
                  <div className="sh">
                    <h2 id="st-records-title">Personal records &amp; genres</h2>
                    <span>High scores, bankroll, and category coverage</span>
                  </div>
                  <div className="st-two-col">
                    <article className="cut st-panel">
                      <div className="in">
                        <h3 className="st-panel-title">All-time bests</h3>
                        <ul className="st-record-list">
                          <li>
                            <Link href={gameHref('2048')}>2048</Link>
                            <span>Best score</span>
                            <b className={stats.games.merge.best > 0 ? 'st-acc' : ''}>
                              {stats.games.merge.best > 0 ? fmtNum(stats.games.merge.best) : '–'}
                            </b>
                          </li>
                          <li>
                            <Link href={gameHref('verbal-memory')}>Verbal Memory</Link>
                            <span>Best score</span>
                            <b className={stats.games.verbal.hasData ? 'st-acc' : ''}>
                              {stats.games.verbal.hasData ? fmtNum(stats.games.verbal.best) : '–'}
                            </b>
                          </li>
                          <li>
                            <Link href={gameHref('number-memory')}>Number Memory</Link>
                            <span>Digits remembered</span>
                            <b className={stats.games.number.hasData ? 'st-acc' : ''}>
                              {stats.games.number.hasData ? fmtNum(stats.games.number.best) : '–'}
                            </b>
                          </li>
                          <li>
                            <Link href={gameHref('visual-memory')}>Visual Memory</Link>
                            <span>Best level</span>
                            <b className={stats.games.visual.hasData ? 'st-acc' : ''}>
                              {stats.games.visual.hasData ? fmtNum(stats.games.visual.best) : '–'}
                            </b>
                          </li>
                          <li>
                            <Link href={gameHref('sudoku')}>Sudoku</Link>
                            <span>All-time score</span>
                            <b className={stats.games.sudoku.allTimeScore > 0 ? 'st-acc' : ''}>
                              {stats.games.sudoku.allTimeScore > 0 ? fmtNum(stats.games.sudoku.allTimeScore) : '–'}
                            </b>
                          </li>
                          <li>
                            <Link href={gameHref('echo')}>Echo</Link>
                            <span>Total level stars</span>
                            <b className={stats.games.echo.totalStars > 0 ? 'st-acc' : ''}>
                              {stats.games.echo.totalStars > 0 ? fmtNum(stats.games.echo.totalStars) : '–'}
                            </b>
                          </li>
                          <li>
                            <Link href={gameHref('blackjack')}>Blackjack</Link>
                            <span>Peak bankroll</span>
                            <b className={stats.games.blackjack.hasData ? 'st-acc' : ''}>
                              {stats.games.blackjack.hasData ? fmtMoney(stats.games.blackjack.peak) : '–'}
                            </b>
                          </li>
                        </ul>
                      </div>
                    </article>

                    <article className="cut st-panel">
                      <div className="in">
                        <h3 className="st-panel-title">Genre coverage</h3>
                        <GenreCoverageBars rows={stats.genreRows} />
                      </div>
                    </article>
                  </div>

                  {fastestEntries.length > 0 && (
                    <article className="cut st-panel st-mt">
                      <div className="in">
                        <h3 className="st-panel-title">Fastest completion times</h3>
                        <div className="st-table-wrap">
                          <table className="st-table">
                            <thead>
                              <tr>
                                <th scope="col">Game</th>
                                <th scope="col">Difficulty</th>
                                <th scope="col">Daily best</th>
                                <th scope="col">Practice best</th>
                                <th scope="col">Extra</th>
                              </tr>
                            </thead>
                            <tbody>
                              {fastestEntries.map((entry) => (
                                <tr key={entry.id}>
                                  <th scope="row">
                                    <Link className="st-table-link" href={gameHref(entry.slug)}>
                                      {entry.game}
                                    </Link>
                                  </th>
                                  <td>{entry.level}</td>
                                  <td className={entry.daily !== undefined ? 'st-acc' : ''}>
                                    {entry.daily !== undefined ? fmtDuration(entry.daily) : '–'}
                                  </td>
                                  <td>{entry.practice !== undefined ? fmtDuration(entry.practice) : '–'}</td>
                                  <td className="st-muted">{entry.extra ?? '–'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </article>
                  )}
                </section>

                {/* Every game in detail */}
                <section className="st-section" aria-labelledby="st-games-title">
                  <div className="sh">
                    <h2 id="st-games-title">Per-game breakdown</h2>
                    <span>
                      Showing {visibleSlugs.length} of {stats.totalGames} games
                    </span>
                  </div>
                  <div className="chips st-filters" role="group" aria-label="Filter game stats">
                    {FILTER_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className="chip"
                        aria-pressed={filter === opt.id}
                        onClick={() => setFilter(opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {visibleSlugs.length > 0 ? (
                    <div className="st-game-list">{visibleSlugs.map((slug) => renderCard(slug, stats))}</div>
                  ) : (
                    <article className="cut empty">
                      <div className="in">
                        <b>No games match this filter</b>
                        <p>Try another filter or start playing a game from the Lab to populate your stats.</p>
                        <button type="button" className="btn" onClick={() => setFilter('all')}>
                          Show all games
                        </button>
                      </div>
                    </article>
                  )}
                </section>

                {/* Local Data Transparency Note */}
                <section className="st-note-box" aria-label="About local statistics">
                  <div className="st-note-copy">
                    <b>Stored locally in this browser</b>
                    <p>
                      VoidLab saves progress under <code>voidlab:*</code> keys in localStorage ({stats.rawCount} of {stats.totalGames}{' '}
                      keys present). Wordle, Sudoku, Minesweeper, and Drop Four record full win/loss counts; Signal and Echo record solves and stars; 2048, Verbal Memory, Number Memory, and Visual Memory record personal bests; Blackjack records bankroll, peak chips, and last bet.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      exportStatsJson(stats)
                      announce('Exported VoidLab stats as JSON.')
                    }}
                  >
                    Export JSON
                  </button>
                </section>
              </>
            )}
          </div>
        )
      }}
    </PlatformShell>
  )
}
