'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { gameHref, gamesBySlug } from '@/games/registry/game-registry'
import { GameArt } from '@/components/games/game-art'
import { Icon } from '@/components/shared/icons'
import { GuessDistChart, BankrollGauge, EchoCampaignGrid } from './stats-charts'
import {
  BOARD_LEVELS,
  BOARD_LEVEL_LABELS,
  DROPFOUR_OPPONENTS,
  DROPFOUR_OPPONENT_LABELS,
  ECHO_CAMPAIGN_COUNT,
  SUDOKU_LEVELS,
  SUDOKU_LEVEL_LABELS,
  fmtDuration,
  fmtMoney,
  fmtNum,
  fmtPct,
  type ActiveRun,
  type PlatformStats,
} from './stats-data'

function GameCardFrame({
  slug,
  hasData,
  trackingLabel,
  badges,
  activeRuns,
  children,
}: {
  slug: string
  hasData: boolean
  trackingLabel: string
  badges?: ReactNode
  activeRuns?: ActiveRun[]
  children: ReactNode
}) {
  const game = gamesBySlug[slug]
  if (!game) return null
  const primaryRun = activeRuns?.[0]

  return (
    <article className={`cut st-gcard${hasData ? ' has-data' : ''}`}>
      <div className="in">
        <div className="st-ghead">
          <Link className="st-gart" href={gameHref(slug)} aria-label={`Play ${game.name}`}>
            <GameArt kind={game.art} />
          </Link>
          <div className="st-gmeta">
            <div className="st-gtitle-row">
              <h3>{game.name}</h3>
              <span className={`st-tag${hasData ? ' live' : ''}`}>{hasData ? 'Active' : 'Unplayed'}</span>
              {game.daily && <span className="st-tag daily">Daily</span>}
              {game.ai && <span className="st-tag">vs CPU</span>}
              {badges}
            </div>
            <p className="st-gsub">
              {game.genre} · {game.mins} min typical · {trackingLabel}
            </p>
          </div>
          <Link className="btn st-gplay" href={gameHref(slug)}>
            <Icon name="play" />
            {primaryRun ? 'Continue' : hasData ? 'Play' : 'Start'}
          </Link>
        </div>

        {activeRuns && activeRuns.length > 0 && (
          <div className="st-gruns">
            {activeRuns.map((run) => (
              <span key={`${run.slug}-${run.modeLabel}`} className="st-grun">
                <b>{run.modeLabel}:</b> {run.detail}
              </span>
            ))}
          </div>
        )}

        <div className="st-gbody">{children}</div>
      </div>
    </article>
  )
}

function StatNums({ items }: { items: { label: string; value: string | number; accent?: boolean; tone?: 'ok' | 'bad' }[] }) {
  return (
    <dl className="st-nums">
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd className={item.tone ? `st-${item.tone}` : item.accent ? 'st-acc' : ''}>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

function ModeTabs({
  value,
  options,
  onChange,
  label,
}: {
  value: string
  options: { id: string; label: string }[]
  onChange: (id: string) => void
  label: string
}) {
  return (
    <div className="chips st-tabs" role="group" aria-label={label}>
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          className="chip"
          aria-pressed={value === opt.id}
          onClick={() => onChange(opt.id)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}

export function WordleStatCard({ stats }: { stats: PlatformStats['games']['wordle'] }) {
  const [tab, setTab] = useState<'all' | 'daily' | 'practice'>('all')
  const combinedDist = stats.daily.dist.map((n, i) => n + stats.practice.dist[i])
  const played = tab === 'all' ? stats.daily.played + stats.practice.played : stats[tab].played
  const won = tab === 'all' ? stats.daily.won + stats.practice.won : stats[tab].won
  const totalGuesses = tab === 'all' ? stats.daily.total + stats.practice.total : stats[tab].total
  const dist = tab === 'all' ? combinedDist : stats[tab].dist
  const avg = won > 0 ? (totalGuesses / won).toFixed(2) : '–'
  const hl =
    stats.last && (tab === 'all' || stats.last.mode === tab) && stats.last.tries >= 1 && stats.last.tries <= 6
      ? stats.last.tries
      : null

  return (
    <GameCardFrame
      slug="wordle"
      hasData={stats.hasData}
      trackingLabel="Win/loss & guess distribution"
      badges={stats.hard ? <span className="st-tag">Hard mode</span> : undefined}
      activeRuns={stats.activeRuns}
    >
      <ModeTabs
        label="Wordle stats mode"
        value={tab}
        onChange={(v) => setTab(v as 'all' | 'daily' | 'practice')}
        options={[
          { id: 'all', label: 'Combined' },
          { id: 'daily', label: 'Daily' },
          { id: 'practice', label: 'Practice' },
        ]}
      />
      <StatNums
        items={[
          { label: 'Played', value: fmtNum(played) },
          { label: 'Won', value: fmtNum(won) },
          { label: 'Win rate', value: fmtPct(won, played), accent: played > 0 },
          {
            label: tab === 'all' ? 'Daily streak' : 'Current streak',
            value: tab === 'all' ? stats.daily.liveStreak : stats[tab].liveStreak,
          },
          {
            label: tab === 'all' ? 'Best streak (any)' : 'Best streak',
            value: tab === 'all' ? Math.max(stats.daily.best, stats.practice.best) : stats[tab].best,
          },
          { label: 'Avg guesses', value: avg },
        ]}
      />
      <div className="st-subhead">
        <h4>Guess distribution</h4>
        {hl !== null && <span>Last win highlighted ({hl} {hl === 1 ? 'guess' : 'guesses'})</span>}
      </div>
      <GuessDistChart dist={dist} highlightTries={hl} />
    </GameCardFrame>
  )
}

export function SudokuStatCard({ stats }: { stats: PlatformStats['games']['sudoku'] }) {
  const [tab, setTab] = useState<'daily' | 'practice'>('daily')
  const mode = stats[tab]

  return (
    <GameCardFrame
      slug="sudoku"
      hasData={stats.hasData}
      trackingLabel="Win/loss, all-time score & best times"
      activeRuns={stats.activeRuns}
    >
      <ModeTabs
        label="Sudoku stats mode"
        value={tab}
        onChange={(v) => setTab(v as 'daily' | 'practice')}
        options={[
          { id: 'daily', label: 'Daily' },
          { id: 'practice', label: 'Practice' },
        ]}
      />
      <StatNums
        items={[
          { label: 'Played', value: fmtNum(mode.played) },
          { label: 'Won', value: fmtNum(mode.won) },
          { label: 'Win rate', value: fmtPct(mode.won, mode.played), accent: mode.played > 0 },
          { label: 'Current streak', value: mode.liveStreak },
          { label: 'Best streak', value: mode.best },
          { label: 'All-time score', value: fmtNum(stats.allTimeScore), accent: stats.allTimeScore > 0 },
        ]}
      />
      <div className="st-subhead">
        <h4>Best times by difficulty</h4>
        <span>{tab === 'daily' ? 'Daily' : 'Practice'} mode</span>
      </div>
      <div className="st-table-wrap">
        <table className="st-table">
          <thead>
            <tr>
              <th scope="col">Difficulty</th>
              <th scope="col">Daily best</th>
              <th scope="col">Practice best</th>
            </tr>
          </thead>
          <tbody>
            {SUDOKU_LEVELS.map((lvl) => (
              <tr key={lvl}>
                <th scope="row">{SUDOKU_LEVEL_LABELS[lvl]}</th>
                <td className={tab === 'daily' && stats.daily.times[lvl] !== undefined ? 'st-acc' : ''}>
                  {stats.daily.times[lvl] !== undefined ? fmtDuration(stats.daily.times[lvl] as number) : '–'}
                </td>
                <td className={tab === 'practice' && stats.practice.times[lvl] !== undefined ? 'st-acc' : ''}>
                  {stats.practice.times[lvl] !== undefined ? fmtDuration(stats.practice.times[lvl] as number) : '–'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </GameCardFrame>
  )
}

export function MinesweeperStatCard({ stats }: { stats: PlatformStats['games']['minesweeper'] }) {
  const [tab, setTab] = useState<'daily' | 'practice'>('daily')
  const mode = stats[tab]
  const levelsCleared = BOARD_LEVELS.filter((k) => mode.times[k] !== undefined).length

  return (
    <GameCardFrame
      slug="minesweeper"
      hasData={stats.hasData}
      trackingLabel="Win/loss, best times & 3BV/s"
      activeRuns={stats.activeRuns}
    >
      <ModeTabs
        label="Minesweeper stats mode"
        value={tab}
        onChange={(v) => setTab(v as 'daily' | 'practice')}
        options={[
          { id: 'daily', label: 'Daily' },
          { id: 'practice', label: 'Practice' },
        ]}
      />
      <StatNums
        items={[
          { label: 'Played', value: fmtNum(mode.played) },
          { label: 'Won', value: fmtNum(mode.won) },
          { label: 'Win rate', value: fmtPct(mode.won, mode.played), accent: mode.played > 0 },
          { label: 'Current streak', value: mode.liveStreak },
          { label: 'Best streak', value: mode.best },
          { label: 'Levels won', value: `${levelsCleared}/3` },
        ]}
      />
      <div className="st-subhead">
        <h4>Personal bests</h4>
        <span>Best time and click efficiency (3BV/s)</span>
      </div>
      <div className="st-table-wrap">
        <table className="st-table">
          <thead>
            <tr>
              <th scope="col">Board</th>
              <th scope="col">Best time</th>
              <th scope="col">Best 3BV/s</th>
            </tr>
          </thead>
          <tbody>
            {BOARD_LEVELS.map((lvl) => (
              <tr key={lvl}>
                <th scope="row">{BOARD_LEVEL_LABELS[lvl]}</th>
                <td className={mode.times[lvl] !== undefined ? 'st-acc' : ''}>
                  {mode.times[lvl] !== undefined ? fmtDuration(mode.times[lvl] as number) : '–'}
                </td>
                <td>{mode.rates[lvl] !== undefined ? (mode.rates[lvl] as number).toFixed(2) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </GameCardFrame>
  )
}

export function SignalStatCard({ stats }: { stats: PlatformStats['games']['signal'] }) {
  const [tab, setTab] = useState<'daily' | 'practice'>('daily')
  const mode = stats[tab]

  return (
    <GameCardFrame
      slug="signal"
      hasData={stats.hasData}
      trackingLabel="Solves, 3-star rate & best times"
      activeRuns={stats.activeRuns}
    >
      <ModeTabs
        label="Signal stats mode"
        value={tab}
        onChange={(v) => setTab(v as 'daily' | 'practice')}
        options={[
          { id: 'daily', label: 'Daily' },
          { id: 'practice', label: 'Practice' },
        ]}
      />
      <StatNums
        items={[
          { label: 'Solved', value: fmtNum(mode.solved) },
          { label: 'Three stars', value: fmtNum(mode.perfect) },
          { label: '3-star rate', value: fmtPct(mode.perfect, mode.solved), accent: mode.solved > 0 },
          { label: 'Current streak', value: mode.liveStreak },
          { label: 'Best streak', value: mode.best },
        ]}
      />
      <p className="st-caption">
        {tab === 'daily'
          ? 'Daily streak counts consecutive days solved.'
          : 'Practice streak counts consecutive three-star solves.'}
      </p>
      <div className="st-table-wrap">
        <table className="st-table">
          <thead>
            <tr>
              <th scope="col">Grid</th>
              <th scope="col">Daily best</th>
              <th scope="col">Practice best</th>
            </tr>
          </thead>
          <tbody>
            {BOARD_LEVELS.map((lvl) => (
              <tr key={lvl}>
                <th scope="row">{BOARD_LEVEL_LABELS[lvl]}</th>
                <td className={tab === 'daily' && stats.daily.times[lvl] !== undefined ? 'st-acc' : ''}>
                  {stats.daily.times[lvl] !== undefined ? fmtDuration(stats.daily.times[lvl] as number) : '–'}
                </td>
                <td className={tab === 'practice' && stats.practice.times[lvl] !== undefined ? 'st-acc' : ''}>
                  {stats.practice.times[lvl] !== undefined ? fmtDuration(stats.practice.times[lvl] as number) : '–'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </GameCardFrame>
  )
}

export function DropFourStatCard({ stats }: { stats: PlatformStats['games']['dropfour'] }) {
  return (
    <GameCardFrame
      slug="dropfour"
      hasData={stats.hasData}
      trackingLabel="Daily puzzles & CPU match records"
      activeRuns={stats.activeRuns}
    >
      <div className="st-subhead">
        <h4>Daily win-in-three</h4>
        <span>{stats.daily.solved > 0 ? `${fmtPct(stats.daily.first, stats.daily.solved)} solved on first try` : 'No solves yet'}</span>
      </div>
      <StatNums
        items={[
          { label: 'Dailies solved', value: fmtNum(stats.daily.solved) },
          { label: 'First try', value: fmtNum(stats.daily.first) },
          { label: 'Daily streak', value: stats.daily.liveStreak },
          { label: 'Best daily streak', value: stats.daily.best },
        ]}
      />
      <div className="st-subhead">
        <h4>Practice vs CPU</h4>
        <span>
          Unaided win streak {stats.practice.streak} (best {stats.practice.best})
        </span>
      </div>
      <div className="st-table-wrap">
        <table className="st-table">
          <thead>
            <tr>
              <th scope="col">Opponent</th>
              <th scope="col">Won</th>
              <th scope="col">Lost</th>
              <th scope="col">Drawn</th>
              <th scope="col">Win rate</th>
            </tr>
          </thead>
          <tbody>
            {DROPFOUR_OPPONENTS.map((k) => {
              const t = stats.practice.opponents[k]
              return (
                <tr key={k}>
                  <th scope="row">{DROPFOUR_OPPONENT_LABELS[k]}</th>
                  <td className={t.won > 0 ? 'st-ok' : ''}>{t.won}</td>
                  <td className={t.lost > 0 ? 'st-bad' : ''}>{t.lost}</td>
                  <td>{t.draw}</td>
                  <td>{fmtPct(t.won, t.played)}</td>
                </tr>
              )
            })}
            <tr className="st-total-row">
              <th scope="row">Total</th>
              <td>{stats.practice.won}</td>
              <td>{stats.practice.lost}</td>
              <td>{stats.practice.draw}</td>
              <td className={stats.practice.played > 0 ? 'st-acc' : ''}>
                {fmtPct(stats.practice.won, stats.practice.played)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </GameCardFrame>
  )
}

export function EchoStatCard({ stats }: { stats: PlatformStats['games']['echo'] }) {
  const avgStars = stats.cleared > 0 ? (stats.totalStars / stats.cleared).toFixed(2) : '–'

  return (
    <GameCardFrame
      slug="echo"
      hasData={stats.hasData}
      trackingLabel="Daily streak, campaign & endless stars"
      activeRuns={stats.activeRuns}
    >
      <StatNums
        items={[
          { label: 'Dailies solved', value: fmtNum(stats.daily.solved) },
          { label: 'Daily streak', value: stats.daily.liveStreak },
          { label: 'Best streak', value: stats.daily.best },
          { label: 'Levels cleared', value: fmtNum(stats.cleared) },
          { label: 'Total stars', value: fmtNum(stats.totalStars), accent: stats.totalStars > 0 },
          { label: '3-star levels', value: fmtNum(stats.perfect) },
          { label: 'Avg stars', value: avgStars },
          { label: 'Endless cleared', value: fmtNum(stats.endlessCleared) },
        ]}
      />
      <div className="st-subhead">
        <h4>Campaign progress</h4>
        <span>
          {stats.campaignCleared}/{ECHO_CAMPAIGN_COUNT} hand-built levels cleared
        </span>
      </div>
      <EchoCampaignGrid echo={stats} />
    </GameCardFrame>
  )
}

export function MergeStatCard({ stats }: { stats: PlatformStats['games']['merge'] }) {
  const tileProgress = stats.maxTile > 0 ? Math.min(100, (Math.log2(stats.maxTile) / Math.log2(2048)) * 100) : 0

  return (
    <GameCardFrame
      slug="2048"
      hasData={stats.hasData}
      trackingLabel="Best score & saved board"
      activeRuns={stats.activeRuns}
    >
      <StatNums
        items={[
          { label: 'Best score', value: stats.best > 0 ? fmtNum(stats.best) : '–', accent: stats.best > 0 },
          { label: 'Saved board score', value: stats.activeScore > 0 ? fmtNum(stats.activeScore) : '–' },
          { label: 'Current max tile', value: stats.maxTile > 0 ? fmtNum(stats.maxTile) : '–' },
          { label: 'Undo steps saved', value: stats.histLen > 0 ? stats.histLen : '–' },
        ]}
      />
      {stats.maxTile > 0 && (
        <div className="st-tile-meter">
          <div className="st-bar-head">
            <span>Progress toward 2048 tile</span>
            <b>{stats.wonActive ? '2048 reached' : `${stats.maxTile} / 2048`}</b>
          </div>
          <div className="st-track" aria-hidden="true">
            <i className={stats.wonActive ? 'st-fill-ok' : 'st-fill-cur'} style={{ width: `${Math.max(4, tileProgress)}%` }} />
          </div>
        </div>
      )}
      <p className="st-caption">2048 stores your best score and active board. Total games played is not saved.</p>
    </GameCardFrame>
  )
}

export function BlackjackStatCard({ stats }: { stats: PlatformStats['games']['blackjack'] }) {
  const netLabel = stats.hasData ? `${stats.net > 0 ? '+' : ''}${fmtMoney(stats.net)}` : '–'

  return (
    <GameCardFrame
      slug="blackjack"
      hasData={stats.hasData}
      trackingLabel="Bankroll, peak chips & last bet"
    >
      <StatNums
        items={[
          { label: 'Current chips', value: stats.hasData ? fmtMoney(stats.bank) : '–', accent: stats.hasData },
          { label: 'Peak bankroll', value: stats.hasData && stats.peak > 0 ? fmtMoney(stats.peak) : '–' },
          {
            label: 'Net vs $1,000 start',
            value: netLabel,
            tone: stats.hasData ? (stats.net > 0 ? 'ok' : stats.net < 0 ? 'bad' : undefined) : undefined,
          },
          { label: 'Last bet', value: stats.lastBet > 0 ? fmtMoney(stats.lastBet) : '–' },
        ]}
      />
      {stats.hasData && <BankrollGauge bank={stats.bank} peak={stats.peak} />}
      <p className="st-caption">Blackjack saves your chip balance, peak bankroll, and last bet. Hand counts are not saved.</p>
    </GameCardFrame>
  )
}

export function SimpleBestStatCard({
  slug,
  best,
  hasData,
  metricLabel,
  unit,
  note,
}: {
  slug: string
  best: number
  hasData: boolean
  metricLabel: string
  unit: string
  note: string
}) {
  return (
    <GameCardFrame slug={slug} hasData={hasData} trackingLabel="Personal best only">
      <StatNums
        items={[
          { label: metricLabel, value: hasData ? fmtNum(best) : '–', accent: hasData },
          { label: 'Unit', value: unit },
        ]}
      />
      <p className="st-caption">{note}</p>
    </GameCardFrame>
  )
}
