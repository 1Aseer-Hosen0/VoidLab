'use client'

import Link from 'next/link'
import { useState, useSyncExternalStore } from 'react'
import { useAuth } from '@/components/auth/auth-provider'
import { ChangePasswordForm, SetPasswordForm, UsernameForm } from '@/components/auth/auth-forms'
import { PlatformShell } from '@/components/layout/platform-shell'
import { DeleteAccountBox } from './delete-account'
import { Icon } from '@/components/shared/icons'
import { exportStatsJson, readPlatformStats } from '@/components/stats/stats-data'
import { avatarInitial } from '@/lib/auth/validation'
import {
  confirmMigration,
  getRuntimeSnapshot,
  getServerRuntimeSnapshot,
  requestSync,
  retryMigration,
  subscribeRuntime,
  toggleCloudSync,
  type MigrationSnapshot,
  type SyncSnapshot,
} from '@/lib/stats/runtime'

function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
}

function formatWhen(iso: string | null): string {
  if (!iso) return 'Not yet'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Not yet'
  const now = new Date()
  if (d.toDateString() === now.toDateString()) {
    return `Today, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function syncStatus(sync: SyncSnapshot): { tone: '' | 'ok' | 'warn' | 'pending'; label: string } {
  switch (sync.phase) {
    case 'syncing':
      return { tone: 'pending', label: 'Syncing…' }
    case 'synced':
      return { tone: 'ok', label: 'Synced' }
    case 'paused':
      return { tone: '', label: 'Sync paused' }
    case 'offline':
      return { tone: 'warn', label: 'Offline' }
    case 'auth_required':
      return { tone: 'warn', label: 'Session expired' }
    case 'error':
      return { tone: 'warn', label: 'Sync failed' }
    default:
      if (sync.pending > 0) return { tone: 'pending', label: 'Waiting to sync' }
      return { tone: '', label: 'Not synced yet' }
  }
}

function migrationStatus(migration: MigrationSnapshot): { tone: '' | 'ok' | 'warn' | 'pending'; label: string } {
  switch (migration.phase) {
    case 'complete':
      return { tone: 'ok', label: 'Guest progress linked' }
    case 'importing':
      return { tone: 'pending', label: 'Linking guest progress…' }
    case 'confirm':
      return { tone: 'pending', label: 'Guest progress found on this device' }
    case 'pending':
      return { tone: 'pending', label: 'Import waiting to finish' }
    case 'failed':
      return { tone: 'warn', label: 'Guest progress was not imported' }
    case 'skipped':
      return { tone: '', label: 'No guest progress to import' }
    default:
      return { tone: 'pending', label: 'Checking guest progress…' }
  }
}

export function AccountView({
  initialEmail,
  initialUsername,
  hasPassword = true,
}: {
  initialEmail: string | null
  initialUsername: string
  hasPassword?: boolean
}) {
  const { loading, user, signOut } = useAuth()
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const runtime = useSyncExternalStore(subscribeRuntime, getRuntimeSnapshot, getServerRuntimeSnapshot)
  const { sync, migration, toggleBusy } = runtime

  const username = user?.username ?? initialUsername
  const email = user?.email ?? initialEmail
  const verified = user ? user.emailVerified : false
  const joined = formatDate(user?.createdAt)
  const syncState = syncStatus(sync)
  const migrationState = migrationStatus(migration)
  const ready = Boolean(user)
  const passwordKnown = user ? user.hasPassword : hasPassword

  const handleToggleSync = async () => {
    if (toggleBusy) return
    const next = !sync.syncEnabled
    try {
      const result = await toggleCloudSync(next)
      setNote(result.message)
    } catch {
      setNote('Could not save the sync setting. Please try again.')
    }
  }

  const handleSyncNow = () => {
    if (sync.busy || toggleBusy) return
    setNote('')
    void requestSync('manual')
  }

  const handleConfirmMigration = () => {
    if (migration.busy) return
    setNote('')
    void confirmMigration()
  }

  const handleRetryMigration = () => {
    if (migration.busy) return
    setNote('')
    void retryMigration()
  }

  return (
    <PlatformShell active="account">
      {({ message, announce }) => {
        if (!loading && !user) {
          return (
            <div className="acct">
              <section className="cut acct-card" aria-labelledby="acct-ended-title">
                <div className="in acct-ended">
                  <h1 id="acct-ended-title">Account</h1>
                  <p className="au-note">Your session has ended. Sign in again to see your account settings.</p>
                  <Link className="btn pri" href="/login?next=%2Faccount">
                    Sign in
                  </Link>
                </div>
              </section>
            </div>
          )
        }

        const handleLogout = async () => {
          if (busy) return
          setBusy(true)
          try {
            await signOut()
          } finally {
            setBusy(false)
          }
        }

        const showMigrationAction =
          migration.phase === 'confirm' ||
          (migration.phase === 'pending' && migration.retryable) ||
          (migration.phase === 'idle' && migration.retryable && migration.updatedAt > 0)

        return (
          <div className="acct" aria-labelledby="acct-title">
            <header className="acct-head">
              <div>
                <h1 id="acct-title">Account</h1>
                <p className="lead">Manage your sign-in details, cloud sync, and how guest progress on this device is handled.</p>
              </div>
            </header>

            {message && (
              <p className="msg acct-msg" aria-hidden="true">
                {message}
              </p>
            )}

            <div className="acct-grid">
              <div className="acct-col">
                <section className="cut acct-card" aria-labelledby="acct-profile-title">
                  <div className="in">
                    <div className="acct-who">
                      <div className="cut avatar" aria-hidden="true">
                        <span className="in">{avatarInitial(username || email, 'P')}</span>
                      </div>
                      <div className="who-id">
                        <b>{username || 'Player'}</b>
                        <small>{email ?? 'Signed in'}</small>
                      </div>
                    </div>
                    <div className="acct-meta">
                      <span className={`acct-tag${verified ? ' ok' : ' warn'}`}>
                        {verified ? 'Email verified' : 'Email not verified'}
                      </span>
                      {joined && <span className="acct-joined">Member since {joined}</span>}
                    </div>
                    {!loading && user && !verified && (
                      <div className="acct-inline">
                        <p className="au-hint">Verify your email to secure your account and enable password recovery.</p>
                        <Link
                          className="btn"
                          href={email ? `/verify-email?email=${encodeURIComponent(email)}` : '/verify-email'}
                        >
                          Send verification email
                        </Link>
                      </div>
                    )}
                    {ready && (
                      <ul className="acct-list" aria-label="Account overview">
                        <li>
                          <span>Synced cloud sessions</span>
                          <b>{sync.pending > 0 ? `${sync.pending} pending` : 'Up to date'}</b>
                        </li>
                        <li>
                          <span>Last sync</span>
                          <b>{formatWhen(sync.lastSyncedAt)}</b>
                        </li>
                      </ul>
                    )}
                  </div>
                </section>

                <section className="cut acct-card" aria-labelledby="acct-migrate-title">
                  <div className="in">
                    <div className="acct-card-head">
                      <h2 id="acct-migrate-title">Guest progress</h2>
                      <p>
                        Progress you recorded before signing in stays on this device until it is linked to an account. Linking
                        merges it into your account without deleting the local copy.
                      </p>
                    </div>
                    <div className="acct-status" role="status" aria-live="polite">
                      <div className="acct-status-row">
                        <span className={`acct-dot${migrationState.tone ? ` ${migrationState.tone}` : ''}`}>
                          {migrationState.label}
                        </span>
                      </div>
                      {migration.message && <p className="acct-detail">{migration.message}</p>}
                    </div>
                    <ul className="acct-list">
                      <li>
                        <span>Legacy games in device snapshot</span>
                        <b>{migration.baselineGames}</b>
                      </li>
                      <li>
                        <span>Guest sessions not yet claimed</span>
                        <b>{migration.unclaimedSessions}</b>
                      </li>
                    </ul>
                    {showMigrationAction && (
                      <div className="acct-actions">
                        {migration.phase === 'pending' ? (
                          <button type="button" className="btn pri" onClick={handleRetryMigration} disabled={migration.busy}>
                            {migration.busy ? 'Retrying…' : 'Retry import'}
                          </button>
                        ) : (
                          <button type="button" className="btn pri" onClick={handleConfirmMigration} disabled={migration.busy}>
                            {migration.busy ? 'Linking…' : 'Link guest progress'}
                          </button>
                        )}
                      </div>
                    )}
                    {migration.phase === 'failed' && (
                      <p className="acct-detail">
                        Your local guest stats were left untouched. You can keep playing as usual or export a JSON backup from
                        the data card.
                      </p>
                    )}
                  </div>
                </section>

                <section className="cut acct-card" aria-labelledby="acct-username-title">
                  <div className="in">
                    <div className="acct-card-head">
                      <h2 id="acct-username-title">Username</h2>
                      <p>Shown in the sidebar and on your profile panel. If you played as a guest before creating an account, your username defaults to Guest.</p>
                    </div>
                    <UsernameForm key={username} currentUsername={username} />
                  </div>
                </section>

                <section className="cut acct-card" aria-labelledby="acct-password-title">
                  <div className="in">
                    <div className="acct-card-head">
                      <h2 id="acct-password-title">Password</h2>
                      {passwordKnown ? (
                        <p>Changing your password keeps this device signed in and signs out other sessions on your next visit.</p>
                      ) : (
                        <p>You sign in with Google. Set a password to also sign in with your email and password.</p>
                      )}
                    </div>
                    {passwordKnown ? <ChangePasswordForm /> : <SetPasswordForm />}
                  </div>
                </section>
              </div>

              <div className="acct-col">
                <section className="cut acct-card" aria-labelledby="acct-sync-title">
                  <div className="in">
                    <div className="acct-card-head">
                      <h2 id="acct-sync-title">Cloud sync</h2>
                      <p>
                        Finished rounds, personal bests, achievements, and settings sync to your account so your stats follow
                        you across devices. Runs in progress stay on the device where you started them.
                      </p>
                    </div>
                    <div className="acct-status" role="status" aria-live="polite">
                      <div className="acct-status-row">
                        <span className={`acct-dot${syncState.tone ? ` ${syncState.tone}` : ''}`}>{syncState.label}</span>
                        {sync.pending > 0 && (
                          <span className="acct-detail">
                            {sync.pending} {sync.pending === 1 ? 'session is' : 'sessions are'} saved on this device and waiting
                            to upload.
                          </span>
                        )}
                      </div>
                      {sync.updatedAt === 0 ? (
                        <p className="acct-detail">Checking sync status…</p>
                      ) : (
                        sync.message && <p className="acct-detail">{sync.message}</p>
                      )}
                    </div>

                    <div className="acct-toggle-row">
                      <div>
                        <b id="acct-sync-toggle-label">Sync progress to this account</b>
                        <small>
                          When off, new rounds stay in this browser until you turn sync back on. Nothing is deleted from
                          either side.
                        </small>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={sync.syncEnabled}
                        aria-labelledby="acct-sync-toggle-label"
                        aria-label="Cloud sync"
                        className="acct-switch"
                        disabled={toggleBusy || sync.busy}
                        onClick={handleToggleSync}
                      />
                    </div>

                    <div className="acct-actions">
                      <button
                        type="button"
                        className="btn pri"
                        disabled={!sync.syncEnabled || sync.busy || toggleBusy || migration.busy}
                        onClick={handleSyncNow}
                      >
                        <Icon name="reset" />
                        {sync.busy ? 'Syncing…' : 'Sync now'}
                      </button>
                      <Link className="btn" href="/stats">
                        <Icon name="chart" />
                        Open stats
                      </Link>
                    </div>

                    {note && (
                      <p className="acct-detail" role="status">
                        {note}
                      </p>
                    )}

                    <ul className="acct-list" aria-label="Sync details">
                      <li>
                        <span>Pending local sessions</span>
                        <b>{sync.pending}</b>
                      </li>
                      <li>
                        <span>Last successful sync</span>
                        <b>{formatWhen(sync.lastSyncedAt)}</b>
                      </li>
                    </ul>
                  </div>
                </section>

                <section className="cut acct-card" aria-labelledby="acct-data-title">
                  <div className="in">
                    <div className="acct-card-head">
                      <h2 id="acct-data-title">Your data</h2>
                      <p>
                        Export a JSON snapshot of the stats on this device, including the frozen legacy baseline, recorded
                        sessions, and cached account copy.
                      </p>
                    </div>
                    <div className="acct-actions">
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          exportStatsJson(readPlatformStats(new Date()))
                          announce('Exported statistics as JSON.')
                        }}
                      >
                        <Icon name="chart" />
                        Export stats as JSON
                      </button>
                    </div>
                  </div>
                </section>

                <section className="cut acct-card" aria-labelledby="acct-session-title">
                  <div className="in">
                    <div className="acct-card-head">
                      <h2 id="acct-session-title">This device</h2>
                      <p>
                        Logging out removes this account’s synced copy from this browser. Local sessions recorded here are
                        kept until they upload, and guest saves on this device are never deleted.
                      </p>
                    </div>
                    <div className="acct-actions">
                      <button type="button" className="btn" onClick={handleLogout} disabled={busy}>
                        {busy ? 'Logging out…' : 'Log out'}
                      </button>
                    </div>
                  </div>
                </section>

                <DeleteAccountBox />
              </div>
            </div>
          </div>
        )
      }}
    </PlatformShell>
  )
}
