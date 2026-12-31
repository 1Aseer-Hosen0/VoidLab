import Link from 'next/link'
import { gameHref, games, gamesBySlug } from '@/games/registry/game-registry'
import { GameArt } from '@/components/games/game-art'
import { GameCard } from '@/components/games/game-card'
import { Icon } from '@/components/shared/icons'
import { Countdown } from '@/components/day-up/countdown'
import type { DailyStatus } from '@/components/day-up/daily'
import type { PlatformStats } from '@/components/stats/stats-data'
import { fmtNum, fmtPct } from '@/components/stats/stats-data'
import { LEADERBOARD_METRICS, isGameId, type GameId } from '@/lib/leaderboard/model'
import type { AccountExtras } from '@/lib/stats/selectors'
import type { RuntimeSnapshot } from '@/lib/stats/runtime'
import { DayTeaser } from './day-teaser'

const DEFAULT_LEADERBOARDS: GameId[] = ['2048', 'wordle', 'minesweeper', 'echo']
const STARTER_SLUGS = ['wordle', 'sudoku', 'echo', '2048'] as const

function syncBadge(runtime: RuntimeSnapshot): { tone: string; label: string } {
  switch (runtime.sync.phase) {
    case 'syncing':
      return { tone: 'pending', label: 'Syncing…' }
    case 'synced':
      return { tone: 'ok', label: 'Synced' }
    case 'offline':
      return { tone: 'warn', label: 'Offline' }
    case 'auth_required':
      return { tone: 'warn', label: 'Session expired' }
    case 'error':
      return { tone: 'warn', label: 'Sync failed' }
    case 'paused':
      return { tone: '', label: 'Sync paused' }
    default:
      if (runtime.sync.pending > 0) return { tone: 'pending', label: `${runtime.sync.pending} pending` }
      return { tone: '', label: 'Account active' }
  }
}

interface MemberHomeProps {
  username: string
  message: string
  statuses: DailyStatus[] | null
  stats: PlatformStats | null
  account: AccountExtras | null
  runtime: RuntimeSnapshot
}

export function MemberHome({
  username,
  message,
  statuses,
  stats,
  account,
  runtime,
}: MemberHomeProps) {
  const sync = syncBadge(runtime)
  const needsMigration = runtime.migration.phase === 'confirm'

  const activeRuns = stats?.activeRuns ?? []
  const dailySolved = stats?.dailySolvedToday ?? 0
  const dailyTotal = stats?.dailyTotalGames ?? 6
  const topStreak = stats?.topLiveDailyStreak.streak ?? 0
  const topStreakNames = stats?.topLiveDailyStreak.names ?? []
  const activeGames = stats?.activeGames ?? 0
  const totalGames = stats?.totalGames ?? games.length
  const totalRounds = stats?.totalTrackedRounds ?? 0

  const achievements = account?.achievements ?? []
  const unlockedCount = achievements.filter((a) => a.unlocked).length
  const totalAchievements = achievements.length || 16
  const nextAchievement = achievements
    .filter((a) => !a.unlocked)
    .sort((a, b) => b.current / Math.max(1, b.target) - a.current / Math.max(1, a.target) || a.target - b.target)[0] ?? null

  const recentGames = (account?.perGame ?? [])
    .filter((g) => g.sessions > 0 || g.hasLegacy)
    .sort((a, b) => {
      const ta = a.lastAt ? Date.parse(a.lastAt) : 0
      const tb = b.lastAt ? Date.parse(b.lastAt) : 0
      return tb - ta || b.sessions - a.sessions
    })
    .slice(0, 4)

  const activityDays = account?.activity.daily ?? []
  const maxActivity = Math.max(1, ...activityDays.map((d) => d.count))
  const activeDayStreak = account?.activity.activeDayStreak ?? 0
  const recentTotal = activityDays.reduce((sum, d) => sum + d.count, 0)

  // Prioritize unplayed games so signed-in players discover new games in the Lab.
  const unplayed = games.filter((g) => !stats?.activeBySlug[g.slug])
  const discoverGames = (unplayed.length > 0 ? unplayed : games).slice(0, 4)

  // Highlight leaderboards for games the player actually plays first.
  const boardIds: GameId[] = []
  for (const r of recentGames) {
    if (isGameId(r.slug) && !boardIds.includes(r.slug)) boardIds.push(r.slug)
  }
  for (const fallback of DEFAULT_LEADERBOARDS) {
    if (boardIds.length >= 4) break
    if (!boardIds.includes(fallback)) boardIds.push(fallback)
  }

  let leadText = 'Ready for a quick session? Pick a daily puzzle or jump straight into the Lab.'
  if (stats && dailySolved === dailyTotal && dailyTotal > 0) {
    leadText = `Every Day Up puzzle is solved today${topStreak > 0 ? ` — ${topStreak}-day streak going strong.` : '.'}`
  } else if (dailySolved > 0 || topStreak > 0) {
    const parts: string[] = []
    if (dailySolved > 0) parts.push(`${dailySolved} of ${dailyTotal} daily puzzles solved today`)
    if (topStreak > 0) parts.push(`${topStreak}-day streak active`)
    leadText = `${parts.join(' · ')}.`
  }

  return (
    <div className="hm">
      <section className="hero hm-member-hero" id="top" aria-labelledby="void-title">
        <div className="hm-status-row">
          <Link className={`hm-pill${sync.tone ? ` ${sync.tone}` : ''}`} href="/account">
            {sync.label}
          </Link>
          {needsMigration && (
            <Link className="hm-pill pending" href="/account">
              Guest progress found — review
            </Link>
          )}
          {stats?.dateLabel && <span className="hm-pill plain">{stats.dateLabel}</span>}
        </div>

        <div className="hm-greet">
          <h1 className="hm-title" id="void-title">
            Welcome back, {username}
          </h1>
          <p className="lead hm-lead">{leadText}</p>
        </div>

        <div className="hm-kpis" aria-label="Your progress snapshot">
          <Link className="cut hm-kpi" href="/day-up">
            <span className="in">
              <span className="hm-kpi-label">Today’s Day Up</span>
              <b className="hm-kpi-val">
                {dailySolved}
                <i>/{dailyTotal}</i>
              </b>
              <small>
                Resets in <Countdown className="cdv" />
              </small>
            </span>
          </Link>
          <Link className="cut hm-kpi" href="/stats">
            <span className="in">
              <span className="hm-kpi-label">Active streak</span>
              <b className={`hm-kpi-val${topStreak > 0 ? ' hm-acc' : ''}`}>{topStreak}</b>
              <small>{topStreakNames.length > 0 ? topStreakNames.slice(0, 2).join(', ') : 'Start one today'}</small>
            </span>
          </Link>
          <Link className="cut hm-kpi" href="/stats">
            <span className="in">
              <span className="hm-kpi-label">Games started</span>
              <b className="hm-kpi-val">
                {activeGames}
                <i>/{totalGames}</i>
              </b>
              <small>{fmtNum(totalRounds)} tracked rounds</small>
            </span>
          </Link>
          <Link className="cut hm-kpi" href="/stats">
            <span className="in">
              <span className="hm-kpi-label">Achievements</span>
              <b className="hm-kpi-val">
                {unlockedCount}
                <i>/{totalAchievements}</i>
              </b>
              <small>{fmtPct(unlockedCount, totalAchievements)} unlocked</small>
            </span>
          </Link>
        </div>

        {message && (
          <p className="hm-msg" aria-hidden="true">
            {message}
          </p>
        )}
      </section>

      <section className="hm-split" aria-label="Workspace and daily challenges">
        <div className="hm-col">
          {activeRuns.length > 0 && (
            <article className="cut hm-panel" aria-labelledby="hm-resume-title">
              <div className="in">
                <div className="hm-panel-head">
                  <h2 id="hm-resume-title">Saved runs in progress</h2>
                  <span>{activeRuns.length} ready</span>
                </div>
                <ul className="hm-runs">
                  {activeRuns.slice(0, 4).map((run) => (
                    <li key={`${run.slug}-${run.modeLabel}`}>
                      <Link className="cut hm-run" href={gameHref(run.slug)}>
                        <span className="in">
                          <span className="hm-run-copy">
                            <b>{run.gameName}</b>
                            <span>{run.modeLabel}</span>
                            <small>{run.detail}</small>
                          </span>
                          <span className="hm-run-go">
                            <Icon name="play" />
                            Resume
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          )}

          <article className="cut hm-panel" aria-labelledby="hm-recent-title">
            <div className="in">
              <div className="hm-panel-head">
                <h2 id="hm-recent-title">{recentGames.length > 0 ? 'Recently played' : 'Jump into your first game'}</h2>
                <Link className="hm-sh-link" href="/stats">
                  Full stats
                </Link>
              </div>
              {recentGames.length > 0 ? (
                <ul className="hm-recent">
                  {recentGames.map((entry) => {
                    const def = gamesBySlug[entry.slug]
                    if (!def) return null
                    const detailParts: string[] = []
                    if (entry.sessions > 0) detailParts.push(`${fmtNum(entry.sessions)} ${entry.sessions === 1 ? 'session' : 'sessions'}`)
                    if (entry.winRate !== null) detailParts.push(`${Math.round(entry.winRate * 100)}% win rate`)
                    else if (entry.bestScore !== null) detailParts.push(`Best ${fmtNum(entry.bestScore)}`)
                    else if (entry.hasLegacy) detailParts.push('Saved record')
                    return (
                      <li key={entry.slug}>
                        <Link className="hm-recent-link" href={gameHref(entry.slug)}>
                          <span className="hm-recent-art">
                            <GameArt kind={def.art} />
                          </span>
                          <span className="hm-recent-copy">
                            <b>{def.name}</b>
                            <small>{detailParts.join(' · ') || def.genre}</small>
                          </span>
                          <span className="hm-recent-cta">Play</span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <ul className="hm-recent">
                  {STARTER_SLUGS.map((slug) => {
                    const def = gamesBySlug[slug]
                    if (!def) return null
                    return (
                      <li key={slug}>
                        <Link className="hm-recent-link" href={gameHref(slug)}>
                          <span className="hm-recent-art">
                            <GameArt kind={def.art} />
                          </span>
                          <span className="hm-recent-copy">
                            <b>{def.name}</b>
                            <small>
                              {def.genre} · {def.mins} min
                            </small>
                          </span>
                          <span className="hm-recent-cta">Start</span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </article>

          {activityDays.length > 0 && (
            <article className="cut hm-panel" aria-labelledby="hm-activity-title">
              <div className="in">
                <div className="hm-panel-head">
                  <h2 id="hm-activity-title">Last 14 days</h2>
                  <span>
                    {recentTotal} {recentTotal === 1 ? 'session' : 'sessions'} logged
                  </span>
                </div>
                <div className="hm-spark" role="img" aria-label={`${recentTotal} sessions played over the last 14 days`}>
                  {activityDays.map((d, i) => {
                    const h = d.count > 0 ? Math.max(16, Math.round((100 * d.count) / maxActivity)) : 8
                    const isToday = i === activityDays.length - 1
                    return (
                      <span className="hm-spark-col" key={d.key} title={`${d.label}: ${d.count}`}>
                        <i
                          className={`hm-spark-bar${d.count > 0 ? ' on' : ''}${isToday ? ' today' : ''}`}
                          style={{ height: `${h}%` }}
                        />
                      </span>
                    )
                  })}
                </div>
                <div className="hm-spark-foot">
                  <span>
                    Play-day streak: <b>{activeDayStreak}</b> {activeDayStreak === 1 ? 'day' : 'days'}
                  </span>
                  <span>Today</span>
                </div>
              </div>
            </article>
          )}
        </div>

        <DayTeaser statuses={statuses} />
      </section>

      <section className="hm-two" aria-label="Goals and leaderboards">
        <article className="cut hm-panel" aria-labelledby="hm-ach-title">
          <div className="in">
            <div className="hm-panel-head">
              <h2 id="hm-ach-title">Next achievement</h2>
              <Link className="hm-sh-link" href="/stats">
                {unlockedCount}/{totalAchievements} unlocked
              </Link>
            </div>
            {nextAchievement ? (
              <div className="hm-ach-box">
                <div className="hm-ach-top">
                  <b>{nextAchievement.title}</b>
                  <span>
                    {fmtNum(nextAchievement.current)}/{fmtNum(nextAchievement.target)}
                  </span>
                </div>
                <p className="hm-ach-desc">{nextAchievement.description}</p>
                <div className="hm-track" aria-hidden="true">
                  <i
                    style={{
                      width: `${Math.max(
                        nextAchievement.current > 0 ? 4 : 0,
                        Math.min(100, (100 * nextAchievement.current) / Math.max(1, nextAchievement.target)),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="hm-ach-box">
                <div className="hm-ach-top">
                  <b>Every achievement unlocked</b>
                  <span>
                    {unlockedCount}/{totalAchievements}
                  </span>
                </div>
                <p className="hm-ach-desc">You have cleared every VoidLab milestone currently tracked in Stats.</p>
              </div>
            )}
          </div>
        </article>

        <article className="cut hm-panel" aria-labelledby="hm-lb-title">
          <div className="in">
            <div className="hm-panel-head">
              <h2 id="hm-lb-title">Leaderboards</h2>
              <Link className="hm-sh-link" href="/leaderboard">
                View all
              </Link>
            </div>
            <ul className="hm-lb-list">
              {boardIds.map((id) => {
                const def = gamesBySlug[id]
                const metric = LEADERBOARD_METRICS[id]
                if (!def) return null
                return (
                  <li key={id}>
                    <Link className="hm-lb-link" href={`/leaderboard?game=${id}`}>
                      <b>{def.name}</b>
                      <span>{metric.label}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        </article>
      </section>

      <section className="hm-sec" aria-labelledby="hm-discover-title">
        <div className="sh">
          <div className="hm-sh-left">
            <h2 id="hm-discover-title">{unplayed.length > 0 ? 'Try something new' : 'From the Lab'}</h2>
            <span>{unplayed.length > 0 ? `${unplayed.length} games left to try` : 'All 11 games started'}</span>
          </div>
          <Link className="hm-sh-link" href="/lab">
            Open Lab
          </Link>
        </div>
        <div className="grid">
          {discoverGames.map((game) => (
            <GameCard key={game.slug} game={game} />
          ))}
        </div>
      </section>
    </div>
  )
}
