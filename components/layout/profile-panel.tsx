'use client'

import Link from 'next/link'
import { useState, useSyncExternalStore, type Ref } from 'react'
import { useAuth } from '@/components/auth/auth-provider'
import { Icon } from '@/components/shared/icons'
import { avatarInitial } from '@/lib/auth/validation'
import { usePlatformStats } from '@/components/stats/use-platform-stats'
import { fmtMoney, fmtNum, fmtPct } from '@/components/stats/stats-data'
import {
  getRuntimeSnapshot,
  getServerRuntimeSnapshot,
  subscribeRuntime,
  type SyncSnapshot,
} from '@/lib/stats/runtime'
import type { PlatformSection } from './sidebar'

function syncSummary(sync: SyncSnapshot, hasUser: boolean): string {
  if (!hasUser) return ''
  switch (sync.phase) {
    case 'syncing':
      return 'Syncing your progress with your account…'
    case 'offline':
      return sync.pending > 0
        ? `Offline. ${sync.pending} ${sync.pending === 1 ? 'session is' : 'sessions are'} saved here and will sync when you reconnect.`
        : 'Offline. Progress is saved on this device and will sync when you reconnect.'
    case 'error':
      return 'Sync failed. Progress is saved on this device and will retry.'
    case 'auth_required':
      return 'Your session expired. Sign in again to keep syncing.'
    case 'paused':
      return 'Cloud sync is paused for this account.'
    default:
      if (sync.pending > 0) {
        return `${sync.pending} ${sync.pending === 1 ? 'session is' : 'sessions are'} waiting to sync.`
      }
      return sync.updatedAt > 0 && sync.phase === 'synced' ? 'Progress is synced to your account.' : ''
  }
}

interface ProfilePanelProps {
  active: PlatformSection
  open: boolean
  onClose: () => void
  closeRef: Ref<HTMLButtonElement>
}

export function ProfilePanel({ active, open, onClose, closeRef }: ProfilePanelProps) {
  const { stats } = usePlatformStats()
  const { configured, loading, user, signOut } = useAuth()
  const runtime = useSyncExternalStore(subscribeRuntime, getRuntimeSnapshot, getServerRuntimeSnapshot)
  const [busy, setBusy] = useState(false)
  const syncNote = syncSummary(runtime.sync, Boolean(user))
  const migrationNeedsConfirm = Boolean(user) && runtime.migration.phase === 'confirm'

  const bests: { label: string; value: string }[] = []
  if (stats) {
    if (stats.games.merge.best > 0) bests.push({ label: '2048', value: fmtNum(stats.games.merge.best) })
    if (stats.games.wordle.daily.best > 0) {
      bests.push({ label: 'Wordle streak', value: String(stats.games.wordle.daily.best) })
    }
    if (stats.games.sudoku.allTimeScore > 0) {
      bests.push({ label: 'Sudoku score', value: fmtNum(stats.games.sudoku.allTimeScore) })
    }
    if (stats.games.echo.totalStars > 0) {
      bests.push({ label: 'Echo stars', value: fmtNum(stats.games.echo.totalStars) })
    }
    if (stats.games.blackjack.hasData && stats.games.blackjack.peak > 0) {
      bests.push({ label: 'Blackjack peak', value: fmtMoney(stats.games.blackjack.peak) })
    }
    if (stats.games.verbal.hasData) bests.push({ label: 'Verbal Memory', value: fmtNum(stats.games.verbal.best) })
    if (stats.games.number.hasData) bests.push({ label: 'Number Memory', value: `${stats.games.number.best}d` })
    if (stats.games.visual.hasData) bests.push({ label: 'Visual Memory', value: `Lv ${stats.games.visual.best}` })
  }

  const handleLogout = async () => {
    if (busy) return
    setBusy(true)
    onClose()
    try {
      await signOut()
    } finally {
      setBusy(false)
    }
  }

  const displayName = user ? user.username : 'Guest player'
  const subline = user ? (user.email ?? 'Signed in') : 'No account needed'
  const initial = user ? avatarInitial(user.username, 'P') : 'G'

  return (
    <aside className={`me${open ? ' open' : ''}`} id="me" aria-label="Your profile">
      <button ref={closeRef} className="x" type="button" aria-label="Close profile" onClick={onClose}>
        <Icon name="x" />
      </button>
      <div className="who">
        <div className="cut avatar" aria-hidden="true">
          <span className="in">{initial}</span>
        </div>
        <div className="who-id">
          <b>{displayName}</b>
          <small>{subline}</small>
        </div>
      </div>
      <section className="me-sec">
        <h3>Your stats</h3>
        {!stats || stats.activeGames === 0 ? (
          <p className="note">No stats yet. Pick a game from the Lab to start playing.</p>
        ) : (
          <div className="me-stats">
            <dl className="me-grid">
              <div>
                <dt>Games played</dt>
                <dd>
                  {stats.activeGames}/{stats.totalGames}
                </dd>
              </div>
              <div>
                <dt>Today’s Day Up</dt>
                <dd>
                  {stats.dailySolvedToday}/{stats.dailyTotalGames}
                </dd>
              </div>
              <div>
                <dt>Top streak</dt>
                <dd className={stats.topLiveDailyStreak.streak > 0 ? 'me-acc' : ''}>
                  {stats.topLiveDailyStreak.streak}
                </dd>
              </div>
              <div>
                <dt>Win rate</dt>
                <dd>{fmtPct(stats.winLossWon, stats.winLossPlayed)}</dd>
              </div>
            </dl>
            {bests.length > 0 && (
              <ul className="me-bests">
                {bests.slice(0, 4).map((b) => (
                  <li key={b.label}>
                    <span>{b.label}</span>
                    <b>{b.value}</b>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {active !== 'stats' && (
          <Link className="btn me-link" href="/stats" onClick={onClose}>
            <Icon name="chart" />
            View all stats
          </Link>
        )}
      </section>
      {!loading && (
        <section className="me-sec me-account">
          <h3>Account</h3>
          {user ? (
            <>
              {active !== 'account' && (
                <Link className="btn me-link" href="/account" onClick={onClose}>
                  <Icon name="set" />
                  Account settings
                </Link>
              )}
              {migrationNeedsConfirm && (
                <p className="note me-sync-note pending">
                  Guest progress on this device is not linked yet.{' '}
                  <Link href="/account" onClick={onClose}>
                    Review in Account settings
                  </Link>
                  .
                </p>
              )}
              {syncNote && (
                <p
                  className={`note me-sync-note${
                    runtime.sync.phase === 'offline' || runtime.sync.phase === 'error' || runtime.sync.phase === 'auth_required'
                      ? ' warn'
                      : runtime.sync.pending > 0 || runtime.sync.phase === 'syncing'
                        ? ' pending'
                        : ' ok'
                  }`}
                  role="status"
                >
                  {syncNote}
                </p>
              )}
              <button className="btn me-link" type="button" onClick={handleLogout} disabled={busy}>
                {busy ? 'Logging out…' : 'Log out'}
              </button>
            </>
          ) : configured ? (
            <>
              <Link className="btn pri me-link" href="/login" onClick={onClose}>
                Sign in
              </Link>
              <Link className="btn me-link" href="/register" onClick={onClose}>
                Create account
              </Link>
              <p className="note">Progress is saved in this browser only. Sign in to keep it across devices.</p>
            </>
          ) : (
            <p className="note">Accounts are not set up on this deployment yet. Progress stays in this browser.</p>
          )}
        </section>
      )}
      <div className="me-bottom">
        {!user && (
          <p className="note me-foot">Progress is saved locally in this browser.</p>
        )}
        <nav className="me-legal" aria-label="Legal">
          <Link href="/terms" onClick={onClose} aria-current={active === 'terms' ? 'page' : undefined}>
            Terms &amp; Conditions
          </Link>
          <Link href="/privacy" onClick={onClose} aria-current={active === 'privacy' ? 'page' : undefined}>
            Privacy Policy
          </Link>
        </nav>
      </div>
    </aside>
  )
}
