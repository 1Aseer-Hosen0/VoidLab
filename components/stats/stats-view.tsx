'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useAuth } from '@/components/auth/auth-provider'
import { PlatformShell } from '@/components/layout/platform-shell'
import { Countdown } from '@/components/day-up/countdown'
import { STATE_LABEL } from '@/components/day-up/daily'
import { Icon } from '@/components/shared/icons'
import { gameHref, gamesBySlug } from '@/games/registry/game-registry'
import { avatarInitial } from '@/lib/auth/validation'
import { usePrefs } from '@/lib/settings/use-prefs'
import { requestSync, type MigrationSnapshot, type SyncSnapshot } from '@/lib/stats/runtime'
import type { ActivitySummary } from '@/lib/stats/selectors'
import { GenreCoverageBars, ModeSplitBar, StreakChart, WinRateChart } from './stats-charts'
import {
  BOARD_LEVELS,
  BOARD_LEVEL_LABELS,
  SUDOKU_LEVELS,
  SUDOKU_LEVEL_LABELS,
  exportStatsJson,
  fmtDuration,
  fmtDurationMs,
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

const GAME_ORDER = [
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

type GameSlug = (typeof GAME_ORDER)[number]

const ACTIVITY_RANGES: { id: 'daily' | 'weekly' | 'monthly'; label: string; title: string }[] = [
  { id: 'daily', label: 'Daily', title: 'Last 14 days' },
  { id: 'weekly', label: 'Weekly', title: 'Last 8 weeks' },
  { id: 'monthly', label: 'Monthly', title: 'Last 6 months' },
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

function formatWhen(iso: string | null): string {
  if (!iso) return 'Never'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Never'
  const now = new Date()
  if (d.toDateString() === now.toDateString()) {
    return `Today, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatDay(iso: string): string | null {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function syncStatusMeta(sync: SyncSnapshot): { tone: '' | 'ok' | 'warn' | 'pending'; label: string; detail: string } {
  switch (sync.phase) {
    case 'syncing':
      return { tone: 'pending', label: 'Syncing', detail: sync.message || 'Syncing with your account…' }
    case 'synced':
      return { tone: 'ok', label: 'Synced', detail: sync.message || 'Your account progress is up to date.' }
    case 'paused':
      return {
        tone: '',
        label: 'Sync paused',
        detail: sync.message || 'Cloud sync is paused for this account. New rounds stay on this device.',
      }
    case 'offline':
      return {
        tone: 'warn',
        label: 'Offline',
        detail: sync.message || 'You are offline. Progress is saved on this device and will sync when you reconnect.',
      }
    case 'auth_required':
      return { tone: 'warn', label: 'Session expired', detail: sync.message || 'Sign in again to keep syncing your progress.' }
    case 'error':
      return {
        tone: 'warn',
        label: 'Sync failed',
        detail: sync.message || 'Cloud sync failed. Progress is still saved on this device and will retry.',
      }
    default:
      if (sync.pending > 0) {
        return {
          tone: 'pending',
          label: 'Waiting to sync',
          detail:
            sync.message ||
            `${sync.pending} ${sync.pending === 1 ? 'session is' : 'sessions are'} saved on this device and waiting to upload.`,
        }
      }
      return {
        tone: '',
        label: 'Not synced yet',
        detail:
          sync.updatedAt === 0
            ? 'Checking sync status…'
            : sync.message || 'Progress stays on this device until the first sync finishes.',
      }
  }
}

function migrationNotice(migration: MigrationSnapshot): { tone: 'warn' | 'pending'; text: string; action: string | null } | null {
  switch (migration.phase) {
    case 'confirm':
      return {
        tone: 'pending',
        text: 'Guest progress on this device is not linked to this account yet.',
        action: 'Review in Account settings',
      }
    case 'importing':
      return {
        tone: 'pending',
        text: migration.message || 'Linking guest progress on this device to your account…',
        action: null,
      }
    case 'pending':
      return {
        tone: 'warn',
        text: migration.message || 'Guest progress on this device is still waiting to finish importing.',
        action: migration.retryable ? 'Retry in Account settings' : 'Open Account settings',
      }
    case 'failed':
      return {
        tone: 'warn',
        text: migration.message || 'Guest progress on this device could not be imported. Your local data is untouched.',
        action: 'Open Account settings',
      }
    default:
      return null
  }
}

function renderGameCard(slug: GameSlug, s: PlatformStats) {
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

interface FastestEntry {
  id: string
  game: string
  slug: string
  level: string
  daily?: number
  practice?: number
  extra?: string
}

function buildFastestEntries(stats: PlatformStats): FastestEntry[] {
  return [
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
      (lvl) =>
        stats.games.signal.daily.times[lvl] !== undefined || stats.games.signal.practice.times[lvl] !== undefined,
    ).map((lvl) => ({
      id: `signal-${lvl}`,
      game: 'Signal',
      slug: 'signal',
      level: BOARD_LEVEL_LABELS[lvl],
      daily: stats.games.signal.daily.times[lvl],
      practice: stats.games.signal.practice.times[lvl],
    })),
  ]
}

/** Daily, weekly, and monthly finished-round counts as accessible bar charts. */
function ActivityChart({ activity }: { activity: ActivitySummary }) {
  const [range, setRange] = useState<'daily' | 'weekly' | 'monthly'>('daily')
  const meta = ACTIVITY_RANGES.find((r) => r.id === range) ?? ACTIVITY_RANGES[0]!
  const buckets =
    range === 'daily'
      ? activity.daily.map((d) => ({ key: d.key, label: d.label, short: d.key.slice(8), count: d.count }))
      : range === 'weekly'
        ? activity.weekly.map((w) => ({ key: w.key, label: `Week of ${w.label}`, short: w.label, count: w.count }))
        : activity.monthly.map((m) => ({
            key: m.key,
            label: `${m.label} ${m.key.slice(0, 4)}`,
            short: m.label,
            count: m.count,
          }))
  const total = buckets.reduce((sum, b) => sum + b.count, 0)
  const max = Math.max(1, ...buckets.map((b) => b.count))

  return (
    <div className="st-act">
      <div className="st-act-bar">
        <div className="chips st-act-tabs" role="group" aria-label="Activity range">
          {ACTIVITY_RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              className="chip"
              aria-pressed={range === r.id}
              onClick={() => setRange(r.id)}
            >
              {r.label}
            </button>
          ))}
        </div>
        <span className="st-act-total">
          {meta.title} · {fmtNum(total)} {total === 1 ? 'round' : 'rounds'}
        </span>
      </div>
      {total === 0 ? (
        <p className="st-empty-note">
          No finished rounds in the {meta.title.toLowerCase()}. Finish a game and it will show up here.
        </p>
      ) : (
        <div className="st-act-scroll">
          <ol className={`st-act-chart ${range}`} aria-label={`${meta.title} activity, ${total} finished rounds`}>
            {buckets.map((b) => (
              <li
                key={b.key}
                className={`st-act-col${b.count === 0 ? ' zero' : ''}`}
                aria-label={`${b.label}: ${b.count} ${b.count === 1 ? 'round' : 'rounds'}`}
              >
                <span className="st-act-val" aria-hidden="true">
                  {b.count > 0 ? b.count : ''}
                </span>
                <span className="st-act-track" aria-hidden="true">
                  <i style={{ height: `${b.count > 0 ? Math.max(8, Math.round((100 * b.count) / max)) : 0}%` }} />
                </span>
                <span className="st-act-lab" aria-hidden="true">
                  {b.short}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}

function ActivityPanel({ activity, note }: { activity: ActivitySummary; note: string }) {
  return (
    <article className="cut st-panel">
      <div className="in">
        <div className="st-act-head">
          <h3 className="st-panel-title">Finished rounds over time</h3>
          <p className="st-caption">{note}</p>
        </div>
        <ActivityChart activity={activity} />
        <dl className="st-facts">
          <div>
            <dt>Active-day streak</dt>
            <dd className={activity.activeDayStreak > 0 ? 'st-acc' : ''}>
              {activity.activeDayStreak} {activity.activeDayStreak === 1 ? 'day' : 'days'}
            </dd>
          </div>
          <div>
            <dt>Busiest day in the last 14 days</dt>
            <dd>
              {activity.busiestDay
                ? `${activity.busiestDay.label} · ${activity.busiestDay.count} ${activity.busiestDay.count === 1 ? 'round' : 'rounds'}`
                : '–'}
            </dd>
          </div>
        </dl>
      </div>
    </article>
  )
}

export function StatsView() {
  const { stats, mode, account, guestActivity, guestSessionCount, runtime, refresh } = usePlatformStats()
  const { configured, user } = useAuth()
  const prefs = usePrefs()
  const [filter, setFilter] = useState<GameFilter>('all')
  const isAccount = mode === 'account'

  const visibleSlugs = stats ? GAME_ORDER.filter((slug) => matchesFilter(slug, filter, stats)) : []
  const fastestEntries = stats ? buildFastestEntries(stats) : []

  return (
    <PlatformShell active="stats">
      {({ message, announce }) => {
        const syncMeta = syncStatusMeta(runtime.sync)
        const migration = isAccount ? migrationNotice(runtime.migration) : null
        const activity = isAccount ? (account?.activity ?? null) : guestActivity
        const activityNote = isAccount
          ? account && account.sessionCount > 0
            ? `Based on ${fmtNum(account.sessionCount)} finished ${account.sessionCount === 1 ? 'session' : 'sessions'} recorded for your account. Older imported totals have no per-round dates.`
            : 'Activity is built from finished rounds recorded as account sessions. Older imported totals have no per-round dates.'
          : guestSessionCount > 0
            ? `Based on ${fmtNum(guestSessionCount)} ${guestSessionCount === 1 ? 'round' : 'rounds'} finished in this browser since session history began. Older totals have no per-round dates.`
            : 'Activity tracks rounds finished in this browser since session history began. Older totals have no per-round dates.'
        const unlockedCount = account ? account.achievements.filter((a) => a.unlocked).length : 0
        const isBrandNew = Boolean(stats) && stats!.activeGames === 0 && (!isAccount || (account?.sessionCount ?? 0) === 0)

        return (
          <div className="st" aria-labelledby="st-title">
            <header className="st-head">
              <div>
                <h1 id="st-title">Stats</h1>
                {isAccount && (
                  <div className="st-who">
                    <div className="cut avatar" aria-hidden="true">
                      <span className="in">{avatarInitial(user?.username || user?.email, 'P')}</span>
                    </div>
                    <div className="who-id">
                      <b>{user?.username || 'Player'}</b>
                      <small>{user?.email ?? 'Signed in'}</small>
                    </div>
                  </div>
                )}
                <p className="lead">
                  {isAccount
                    ? 'Your account statistics across every VoidLab game, combined from synced history and finished rounds recorded in this browser.'
                    : 'Local statistics across every VoidLab game in this browser. Play without an account and your records stay on this device.'}
                </p>
              </div>
              <div className="st-actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    refresh()
                    announce(
                      isAccount
                        ? 'Stats refreshed from your account copy and local rounds.'
                        : 'Stats refreshed from local browser storage.',
                    )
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

            {!stats && (
              <p className="st-empty-note" role="status">
                Loading your statistics…
              </p>
            )}

            {stats && (
              <>
                {/* Guest status or account cloud-sync status */}
                {isAccount ? (
                  <section className="cut st-status" aria-label="Cloud sync status">
                    <div className="in">
                      <div className="st-status-copy">
                        <span className={`st-dot${syncMeta.tone ? ` ${syncMeta.tone}` : ''}`}>{syncMeta.label}</span>
                        <p className="st-status-detail" role="status">
                          {syncMeta.detail}
                        </p>
                        <p className="st-status-meta">
                          {runtime.sync.pending > 0
                            ? `${runtime.sync.pending} ${runtime.sync.pending === 1 ? 'session' : 'sessions'} waiting to upload`
                            : 'No pending sessions'}{' '}
                          · Last synced {formatWhen(runtime.sync.lastSyncedAt)}
                          {!runtime.sync.syncEnabled ? ' · Cloud sync is turned off' : ''}
                        </p>
                      </div>
                      <div className="st-status-actions">
                        <button
                          type="button"
                          className="btn"
                          disabled={
                            !runtime.sync.syncEnabled ||
                            runtime.sync.busy ||
                            runtime.toggleBusy ||
                            runtime.migration.busy
                          }
                          onClick={() => {
                            announce('Checking for progress to sync.')
                            void requestSync('manual')
                          }}
                        >
                          <Icon name="reset" />
                          {runtime.sync.busy ? 'Syncing…' : 'Sync now'}
                        </button>
                        <Link className="btn" href="/account">
                          <Icon name="set" />
                          Account settings
                        </Link>
                      </div>
                      {migration && (
                        <p className={`st-status-note ${migration.tone}`} role="status">
                          {migration.text}
                          {migration.action && (
                            <>
                              {' '}
                              <Link href="/account">{migration.action}</Link>
                            </>
                          )}
                        </p>
                      )}
                    </div>
                  </section>
                ) : (
                  <section className="cut st-status" aria-label="Guest status">
                    <div className="in">
                      <div className="st-status-copy">
                        <span className="st-dot guest">Guest player</span>
                        <p className="st-status-detail">
                          You’re playing as a guest. Your stats are stored in this browser only and are not uploaded
                          anywhere.
                        </p>
                        <p className="st-status-meta">
                          {configured
                            ? 'Create an account to back up progress, sync it across devices, and keep a longer stats history.'
                            : 'Accounts are not set up on this deployment yet. Everything stays in this browser.'}
                        </p>
                      </div>
                      {configured && (
                        <div className="st-status-actions">
                          <Link className="btn pri" href="/register">
                            Create account
                          </Link>
                          <Link className="btn" href="/login">
                            Sign in
                          </Link>
                        </div>
                      )}
                    </div>
                  </section>
                )}

                {/* Overall statistics */}
                {isAccount && account ? (
                  <section className="st-section" aria-labelledby="st-overall-title">
                    <div className="sh">
                      <h2 id="st-overall-title">Overall statistics</h2>
                      <span>
                        {account.hasCloudCache
                          ? 'Synced account copy plus local rounds'
                          : account.importedBaseline
                            ? 'Guest totals imported · waiting for first sync'
                            : 'Saved on this device until first sync'}
                      </span>
                    </div>
                    <div className="st-kpi-grid st-kpi-4">
                      <article className="cut st-kpi">
                        <div className="in">
                          <span className="st-kpi-label">Sessions recorded</span>
                          <b className="st-kpi-val">{fmtNum(account.overall.sessionsLogged)}</b>
                          <small>
                            {account.overall.activeGames} of {account.overall.totalGames} games played
                          </small>
                        </div>
                      </article>
                      <article className="cut st-kpi">
                        <div className="in">
                          <span className="st-kpi-label">Tracked rounds &amp; solves</span>
                          <b className="st-kpi-val">{fmtNum(account.overall.totalRounds)}</b>
                          <small>{fmtNum(account.overall.totalWinsOrSolves)} wins or solves recorded</small>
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
                          <span className="st-kpi-label">Time played</span>
                          <b className="st-kpi-val">
                            {account.overall.timedSessions > 0 ? fmtDurationMs(account.overall.totalDurationMs) : '–'}
                          </b>
                          <small>
                            {account.overall.timedSessions > 0 && account.overall.avgDurationMs !== null
                              ? `${fmtDurationMs(account.overall.avgDurationMs)} average across ${fmtNum(account.overall.timedSessions)} timed ${account.overall.timedSessions === 1 ? 'session' : 'sessions'}`
                              : 'No timed sessions recorded yet'}
                          </small>
                        </div>
                      </article>
                      <article className="cut st-kpi">
                        <div className="in">
                          <span className="st-kpi-label">Active days</span>
                          <b className="st-kpi-val">{fmtNum(account.overall.activeDays)}</b>
                          <small>
                            {account.activity.activeDayStreak > 0
                              ? `${account.activity.activeDayStreak}-day active streak`
                              : 'No active-day streak running'}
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
                    </div>
                    {account.sessionCount === 0 && account.baselineGames > 0 && (
                      <p className="st-caption">
                        Older totals from {account.baselineGames} {account.baselineGames === 1 ? 'game were' : 'games were'} imported as a
                        summary without individual rounds, so session counts, timings, and activity start with new rounds.
                      </p>
                    )}
                  </section>
                ) : (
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
                )}

                {/* Honest empty banner when brand-new */}
                {isBrandNew && (
                  <article className="cut st-banner">
                    <div className="in">
                      <div>
                        <h2>No stats recorded yet</h2>
                        <p>
                          {isAccount
                            ? 'Play any game while signed in and your account stats will appear here. Finished rounds sync to your account and stay cached in this browser.'
                            : 'Play any game in this browser and your scores, streaks, best times, and guess distributions will appear here automatically. Nothing is faked or sent to a server.'}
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

                {/* Guest invitation to create an account */}
                {!isAccount && configured && (
                  <article className="cut st-cta">
                    <div className="in">
                      <div>
                        <h2>Keep your stats when you switch devices</h2>
                        <p>
                          Create an account to back up your progress, sync it across browsers, and keep achievements and
                          history in one place. Guest stats on this device stay untouched and can be linked after you
                          sign in.
                        </p>
                      </div>
                      <div className="st-cta-actions">
                        <Link className="btn pri" href="/register">
                          Create account
                        </Link>
                        <Link className="btn" href="/login">
                          Sign in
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
                      <span>{stats.activeRuns.length} ready to resume on this device</span>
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

                {/* Activity history */}
                {activity && (
                  <section className="st-section" aria-labelledby="st-activity-title">
                    <div className="sh">
                      <h2 id="st-activity-title">{isAccount ? 'Activity history' : 'Your activity'}</h2>
                      <span>
                        {isAccount
                          ? `${fmtNum(account?.sessionCount ?? 0)} recorded ${account?.sessionCount === 1 ? 'session' : 'sessions'}`
                          : `${fmtNum(guestSessionCount)} local ${guestSessionCount === 1 ? 'round' : 'rounds'} recorded`}
                      </span>
                    </div>
                    {prefs.track ? (
                      <ActivityPanel activity={activity} note={activityNote} />
                    ) : (
                      <p className="st-empty-note st-activity-off">
                        Play-day recording is off, so the activity calendar is hidden. Your totals and
                        finished rounds are still kept.{' '}
                        <Link href="/settings#privacy">Turn it on in Settings</Link>.
                      </p>
                    )}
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
                      {isAccount && (
                        <p className="st-caption">
                          Today’s status and saved daily runs come from this device. Streaks, solved totals, and bests
                          come from your account records plus rounds finished here.
                        </p>
                      )}
                    </div>
                  </div>
                </section>

                {/* Streaks & Win Rates side-by-side */}
                <section className="st-section" aria-labelledby="st-compare-title">
                  <div className="sh">
                    <h2 id="st-compare-title">{isAccount ? 'Progress trends' : 'Streaks & win rates'}</h2>
                    <span>
                      {isAccount
                        ? 'Streaks and win rates across your recorded history'
                        : 'Cross-game performance comparisons'}
                    </span>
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
                          Includes only modes that record both wins and losses/attempts. Signal and Echo track solves
                          without losses.
                        </p>
                      </div>
                    </article>
                  </div>
                </section>

                {/* Account game-by-game summary */}
                {isAccount && account && (
                  <section className="st-section" aria-labelledby="st-pergame-title">
                    <div className="sh">
                      <h2 id="st-pergame-title">Game-by-game summary</h2>
                      <span>Recorded sessions, win rates, timing, and scores</span>
                    </div>
                    <div className="cut st-panel">
                      <div className="in">
                        <div className="st-table-wrap">
                          <table className="st-table st-pergame-table">
                            <thead>
                              <tr>
                                <th scope="col">Game</th>
                                <th scope="col">Sessions</th>
                                <th scope="col">Win rate</th>
                                <th scope="col">Avg time</th>
                                <th scope="col">Avg score</th>
                                <th scope="col">Best score</th>
                                <th scope="col">Last played</th>
                              </tr>
                            </thead>
                            <tbody>
                              {account.perGame.map((p) => {
                                const lastPlayed = p.lastAt ? formatDay(p.lastAt) : null
                                const decided = p.outcomes.win + p.outcomes.loss
                                return (
                                  <tr key={p.gameId} className={p.sessions === 0 ? 'st-row-zero' : undefined}>
                                    <th scope="row">
                                      <Link className="st-table-link" href={gameHref(p.slug)}>
                                        {p.name}
                                      </Link>
                                      {p.hasLegacy && p.sessions === 0 && (
                                        <small className="st-row-note">Older totals only</small>
                                      )}
                                    </th>
                                    <td>{fmtNum(p.sessions)}</td>
                                    <td className={p.winRate !== null && p.winRate >= 0.5 ? 'st-ok' : ''}>
                                      {p.winRate === null ? (
                                        <span className="st-muted">–</span>
                                      ) : (
                                        <>
                                          {Math.round(p.winRate * 100)}%
                                          <small className="st-row-note">
                                            {p.outcomes.win}W {p.outcomes.loss}L
                                            {p.outcomes.draw > 0 ? ` ${p.outcomes.draw}D` : ''}
                                          </small>
                                        </>
                                      )}
                                      {p.winRate === null && decided === 0 && p.sessions > 0 && (
                                        <small className="st-row-note">
                                          {p.outcomes.complete + p.outcomes.score > 0
                                            ? `${p.outcomes.complete + p.outcomes.score} scored`
                                            : 'No W/L record'}
                                        </small>
                                      )}
                                    </td>
                                    <td>
                                      {p.avgDurationMs !== null ? (
                                        fmtDuration(p.avgDurationMs / 1000)
                                      ) : (
                                        <span className="st-muted">–</span>
                                      )}
                                    </td>
                                    <td>
                                      {p.avgScore !== null ? (
                                        fmtNum(Math.round(p.avgScore))
                                      ) : (
                                        <span className="st-muted">–</span>
                                      )}
                                    </td>
                                    <td>
                                      {p.bestScore !== null ? (
                                        fmtNum(p.bestScore)
                                      ) : (
                                        <span className="st-muted">–</span>
                                      )}
                                    </td>
                                    <td>
                                      {lastPlayed ?? <span className="st-muted">Never</span>}
                                    </td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                        <p className="st-caption">
                          Session counts, timings, and scores come from recorded rounds. Older totals imported without
                          individual rounds count toward the per-game cards below but not toward session rows.
                        </p>
                      </div>
                    </div>
                  </section>
                )}

                {/* Personal Records & Genre Coverage */}
                <section className="st-section" aria-labelledby="st-records-title">
                  <div className="sh">
                    <h2 id="st-records-title">Personal bests &amp; genres</h2>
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
                    <div className="st-game-list">{visibleSlugs.map((slug) => renderGameCard(slug, stats))}</div>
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

                {/* Account achievements */}
                {isAccount && account && (
                  <section className="st-section" aria-labelledby="st-achievements-title">
                    <div className="sh">
                      <h2 id="st-achievements-title">Achievements</h2>
                      <span>
                        {unlockedCount} of {account.achievements.length} unlocked
                      </span>
                    </div>
                    <ul className="st-ach-grid" aria-label="Achievements">
                      {account.achievements.map((a) => {
                        const pct = Math.min(100, Math.round((100 * a.current) / a.target))
                        const when = a.unlocked && a.unlockedAt ? formatDay(a.unlockedAt) : null
                        return (
                          <li key={a.id} className={`cut st-ach${a.unlocked ? ' on' : ''}`}>
                            <div className="in">
                              <div className="st-ach-head">
                                <b>{a.title}</b>
                                <span className={`st-tag${a.unlocked ? ' live' : ''}`}>
                                  {a.unlocked ? 'Unlocked' : 'Locked'}
                                </span>
                              </div>
                              <p>{a.description}</p>
                              <div className="st-ach-prog">
                                <span className="st-track" aria-hidden="true">
                                  <i style={{ width: `${pct}%` }} />
                                </span>
                                <small>
                                  {fmtNum(a.current)} / {fmtNum(a.target)}
                                </small>
                              </div>
                              <small className="st-ach-when">
                                {a.unlocked
                                  ? when
                                    ? `Unlocked ${when}`
                                    : 'Earned by your record'
                                  : `${fmtNum(Math.max(0, a.target - a.current))} to go`}
                              </small>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                    <p className="st-caption">
                      Achievements are calculated from your recorded account stats and uploaded to your account when
                      cloud sync is on.
                    </p>
                  </section>
                )}

                {/* Data transparency note */}
                <section className="st-note-box" aria-label={isAccount ? 'About account statistics' : 'About local statistics'}>
                  <div className="st-note-copy">
                    {isAccount ? (
                      <>
                        <b>Your account and this device</b>
                        <p>
                          Finished rounds are recorded on this device and uploaded to your account. Your synced copy is
                          cached under <code>voidlab:stats:cache</code> and local rounds under{' '}
                          <code>voidlab:stats:sessions</code>, so stats stay readable offline. Runs in progress stay on
                          this device. Exports include the frozen baseline, recorded sessions, and your cached account
                          copy.
                        </p>
                      </>
                    ) : (
                      <>
                        <b>Stored locally in this browser</b>
                        <p>
                          VoidLab saves progress under <code>voidlab:*</code> keys in localStorage ({stats.rawCount} of{' '}
                          {stats.totalGames} keys present). Wordle, Sudoku, Minesweeper, and Drop Four record full
                          win/loss counts; Signal and Echo record solves and stars; 2048, Verbal Memory, Number Memory,
                          and Visual Memory record personal bests; Blackjack records bankroll, peak chips, and last bet.
                          Guest rounds are recorded under <code>voidlab:stats:sessions</code> and never leave this
                          browser.
                        </p>
                      </>
                    )}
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
