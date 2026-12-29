'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from 'react'
import { useAuth } from '@/components/auth/auth-provider'
import { ChangePasswordForm, SetPasswordForm, UsernameForm } from '@/components/auth/auth-forms'
import { PlatformShell } from '@/components/layout/platform-shell'
import { useLocalSettings, usePrefs } from '@/lib/settings/use-prefs'
import {
  GAME_OPTIONS,
  OPPONENT_OPTIONS,
  clearPlayHistory,
  downloadBackup,
  importBackup,
  notifyLocalSettingsChanged,
  notifyPrefsChanged,
  resetAllData,
  resetGameData,
  setCommunityName,
  setDropFourOpponent,
  setGameplayPref,
  setPrefs,
  type GameplayToggleId,
  type GlobalToggleId,
  type Prefs,
} from '@/lib/settings/prefs'
import { hydrateRuntime } from '@/lib/stats/runtime'
import { notifyStatsChange } from '@/lib/stats/store'
import { SETTINGS_SECTIONS, SettingsNav, type SettingsSectionId } from './settings-nav'

const TOAST_MS = 2400
const ARM_MS = 4000
const BLOCKED = 'Your browser blocked saving.'

type ArmId = 'history' | 'one' | 'all'

interface ToggleCopy<T extends string> {
  id: T
  label: string
  help?: string
}

const DISPLAY_TOGGLES: ToggleCopy<'contrast' | 'still' | 'hideTimers'>[] = [
  { id: 'contrast', label: 'High contrast', help: 'Brighter secondary text and borders.' },
  { id: 'still', label: 'Reduce motion', help: 'Turns off animations, on top of your device setting.' },
  {
    id: 'hideTimers',
    label: 'Hide timers',
    help: 'Hides the clock in Sudoku, Minesweeper and Signal. Times are still recorded.',
  },
]

const GAMEPLAY_TOGGLES: ToggleCopy<GameplayToggleId>[] = [
  { id: 'sAuto', label: 'Sudoku: remove notes automatically', help: 'Clears a placed number from nearby notes.' },
  { id: 'sHl', label: 'Sudoku: highlight matches', help: 'Shades the row, column, box and matching numbers.' },
  { id: 'sAsk', label: 'Sudoku: confirm new game' },
  { id: 'mChord', label: 'Minesweeper: open around numbers', help: 'Tap a number when its flags add up.' },
  { id: 'mAsk', label: 'Minesweeper: confirm new game' },
  { id: 'hard', label: 'Wordle: hard mode', help: 'Found letters must be used in later guesses.' },
  { id: 'gravity', label: 'Drop Four: Gravity Shift', help: 'Used for your next new game.' },
]

const SHORTCUTS: [string, ReactNode][] = [
  [
    '2048',
    <>
      Arrows or WASD move, <kbd>R</kbd> new, <kbd>U</kbd> undo
    </>,
  ],
  [
    'Blackjack',
    <>
      <kbd>Space</kbd> deal, <kbd>H</kbd> hit, <kbd>S</kbd> stand, <kbd>D</kbd> double, <kbd>P</kbd> split
    </>,
  ],
  [
    'Wordle',
    <>
      Type, <kbd>Enter</kbd> submit, <kbd>Backspace</kbd> delete
    </>,
  ],
  [
    'Drop Four',
    <>
      <kbd>1</kbd> to <kbd>7</kbd> drop, <kbd>Q</kbd> <kbd>E</kbd> turn, <kbd>H</kbd> hint, <kbd>U</kbd> undo
    </>,
  ],
  [
    'Echo',
    <>
      Arrows move, <kbd>Space</kbd> wait, <kbd>E</kbd> record, <kbd>Z</kbd> undo, <kbd>R</kbd> restart
    </>,
  ],
  [
    'Minesweeper',
    <>
      Arrows move, <kbd>Enter</kbd> open, <kbd>F</kbd> flag, <kbd>H</kbd> hint
    </>,
  ],
  [
    'Signal',
    <>
      Arrows move, <kbd>Enter</kbd> turn, <kbd>U</kbd> undo, <kbd>H</kbd> hint
    </>,
  ],
  [
    'Sudoku',
    <>
      <kbd>1</kbd> to <kbd>9</kbd> enter, <kbd>N</kbd> notes, <kbd>H</kbd> hint, <kbd>U</kbd> undo, <kbd>P</kbd> pause
    </>,
  ],
  [
    'Memory games',
    <>
      <kbd>S</kbd> seen and <kbd>N</kbd> new in Verbal, <kbd>Enter</kbd> submits in Number, arrows and <kbd>Enter</kbd> in
      Visual
    </>,
  ],
]

function Row({
  title,
  help,
  control,
  stack = false,
}: {
  title: ReactNode
  help?: ReactNode
  control?: ReactNode
  /** Puts the control on its own line under the copy (used for account forms). */
  stack?: boolean
}) {
  return (
    <div className={stack ? 'row stack' : 'row'}>
      <div>
        <b>{title}</b>
        {help ? <p className="mute">{help}</p> : null}
      </div>
      {control}
    </div>
  )
}

function SwitchRow({
  id,
  label,
  help,
  checked,
  onToggle,
}: {
  id: string
  label: string
  help?: string
  checked: boolean
  onToggle: (next: boolean) => void
}) {
  const labelId = `stg-${id}-label`
  return (
    <div className="row">
      <div>
        <b id={labelId}>{label}</b>
        {help ? <p className="mute">{help}</p> : null}
      </div>
      <button
        type="button"
        className="sw"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        onClick={() => onToggle(!checked)}
      >
        <i />
      </button>
    </div>
  )
}

function ArmButton({ armed, label, onArm }: { armed: boolean; label: string; onArm: () => void }) {
  return (
    <button type="button" className="btn danger" data-armed={armed || undefined} onClick={onArm}>
      {armed ? 'Press again to confirm' : label}
    </button>
  )
}

export function SettingsView() {
  const { configured, loading, user, signOut } = useAuth()
  const prefs = usePrefs()
  const local = useLocalSettings()

  // Toast (fixed, outside the shell so container queries in .scroll cannot trap it).
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const say = useCallback((text: string) => {
    setToast(text)
    if (toastTimer.current !== null) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => {
      toastTimer.current = null
      setToast(null)
    }, TOAST_MS)
  }, [])

  // Scroll-spy between the section list in the right panel and the scrolling column.
  const rootRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<SettingsSectionId>('account')
  useEffect(() => {
    const root = rootRef.current
    const scroller = root?.closest<HTMLElement>('.scroll')
    if (!root || !scroller) return
    const lastSection = SETTINGS_SECTIONS[SETTINGS_SECTIONS.length - 1]![0]
    const compute = () => {
      let current: SettingsSectionId = 'account'
      for (const [id] of SETTINGS_SECTIONS) {
        const el = root.querySelector<HTMLElement>(`#${id}`)
        if (el && el.offsetTop <= scroller.scrollTop + 120) current = id
      }
      // Bottom padding keeps the last section from reaching the top offset, so
      // the end of the scroll counts as the last section (About).
      const atEnd =
        scroller.scrollHeight > scroller.clientHeight + 4 &&
        scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4
      if (atEnd) current = lastSection
      setActive((prev) => (prev === current ? prev : current))
    }
    compute()
    scroller.addEventListener('scroll', compute, { passive: true })
    window.addEventListener('resize', compute)
    return () => {
      scroller.removeEventListener('scroll', compute)
      window.removeEventListener('resize', compute)
    }
  }, [])

  // Two-click confirmation for destructive actions (4 second window).
  const [armed, setArmed] = useState<ArmId | null>(null)
  const armTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clearArmTimer = useCallback(() => {
    if (armTimer.current !== null) {
      clearTimeout(armTimer.current)
      armTimer.current = null
    }
  }, [])
  useEffect(() => clearArmTimer, [clearArmTimer])
  const disarm = useCallback(() => {
    clearArmTimer()
    setArmed(null)
  }, [clearArmTimer])
  const handleArm = (id: ArmId, run: () => void) => {
    if (armed !== id) {
      clearArmTimer()
      setArmed(id)
      armTimer.current = setTimeout(() => {
        armTimer.current = null
        setArmed(null)
      }, ARM_MS)
      return
    }
    clearArmTimer()
    setArmed(null)
    run()
  }

  // Local form fields that mirror storage (kept in sync after import/reset).
  const [community, setCommunity] = useState(local.communityName)
  useEffect(() => {
    setCommunity(local.communityName)
  }, [local.communityName])

  const [volume, setVolume] = useState(prefs.volume)
  useEffect(() => {
    setVolume(prefs.volume)
  }, [prefs.volume])

  const [resetGame, setResetGame] = useState<string>(GAME_OPTIONS[0].id)
  const fileRef = useRef<HTMLInputElement>(null)
  const [signingOut, setSigningOut] = useState(false)

  // ---- Persistence helpers -------------------------------------------------

  const savePrefs = (patch: Partial<Prefs>) => {
    if (setPrefs(patch)) say('Saved')
    else say(BLOCKED)
  }

  const togglePref = (id: GlobalToggleId, next: boolean) => {
    const patch: Partial<Prefs> = {}
    patch[id] = next
    savePrefs(patch)
  }

  const toggleGameplay = (id: GameplayToggleId, next: boolean) => {
    if (!setGameplayPref(id, next)) {
      say(BLOCKED)
      return
    }
    notifyLocalSettingsChanged()
    say('Saved')
  }

  const changeOpponent = (value: string) => {
    if (!setDropFourOpponent(value)) {
      say(BLOCKED)
      return
    }
    notifyLocalSettingsChanged()
    say('Saved')
  }

  const changeVolume = (event: ChangeEvent<HTMLInputElement>) => {
    const next = Number(event.target.value)
    setVolume(next)
    if (!setPrefs({ volume: next })) say(BLOCKED)
  }

  const testFromSlider = () => {
    if (prefs.sound) window.VLPrefs?.test()
  }

  const onVolumeKeyUp = (event: KeyboardEvent<HTMLInputElement>) => {
    if (/^(Arrow|Home|End|Page)/.test(event.key)) testFromSlider()
  }

  const playTest = () => {
    if (!prefs.sound) {
      say('Turn click sounds on first.')
      return
    }
    window.VLPrefs?.test()
    say('Tick played')
  }

  const saveCommunity = () => {
    if (!setCommunityName(community)) {
      say(BLOCKED)
      return
    }
    notifyLocalSettingsChanged()
    say('Saved')
  }

  const refreshAfterDataChange = () => {
    notifyPrefsChanged()
    notifyLocalSettingsChanged()
    notifyStatsChange()
    hydrateRuntime()
  }

  const clearHistory = () => {
    if (!clearPlayHistory()) {
      say(BLOCKED)
      return
    }
    notifyLocalSettingsChanged()
    notifyStatsChange()
    say('Erased')
  }

  const resetOneGame = () => {
    const ok = resetGameData(resetGame)
    refreshAfterDataChange()
    say(ok ? 'Erased' : BLOCKED)
  }

  const resetEverything = () => {
    const ok = resetAllData()
    // Every voidlab:* key (including prefs) is gone; re-read defaults so the
    // classes, VLPrefs bridge, and this page all settle back to default.
    refreshAfterDataChange()
    say(ok ? 'Erased' : BLOCKED)
  }

  const exportBackup = () => {
    if (downloadBackup()) say('Backup downloaded')
    else say('Could not create the backup file.')
  }

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    let text = ''
    try {
      text = await file.text()
    } catch {
      text = ''
    }
    input.value = ''
    if (!text) {
      say('That file is not a VoidLab backup.')
      return
    }
    const result = importBackup(text)
    if (result === 'invalid') {
      say('That file is not a VoidLab backup.')
      return
    }
    if (result === 'storage') {
      say(BLOCKED)
      return
    }
    disarm()
    refreshAfterDataChange()
    say('Backup restored')
  }

  const handleSignOut = async () => {
    if (signingOut) return
    setSigningOut(true)
    try {
      await signOut('/settings')
      say('Signed out')
    } catch {
      say('Could not sign out. Try again.')
    } finally {
      setSigningOut(false)
    }
  }

  const accountHelp = user
    ? [user.email, user.hasPassword ? null : 'signed in with Google'].filter(Boolean).join(', ') || 'Signed in'
    : ''

  return (
    <>
      <PlatformShell
        active="settings"
        shellClass="shell-settings"
        panelName="settings"
        panel={({ open, onClose, closeRef }) => (
          <SettingsNav active={active} open={open} onClose={onClose} closeRef={closeRef} />
        )}
      >
        {() => (
          <div className="stg" ref={rootRef}>
            <h1>Settings</h1>

            {/* Account */}
            <section id="account" aria-labelledby="stg-account-title">
              <h2 id="stg-account-title">Account</h2>
              <div className="group">
                {loading ? (
                  <Row title="Checking your account…" help="Looking for a signed-in session on this device." />
                ) : user ? (
                  <Row
                    title={user.username || 'Player'}
                    help={accountHelp}
                    control={
                      <button type="button" className="btn" onClick={handleSignOut} disabled={signingOut}>
                        {signingOut ? 'Signing out…' : 'Sign out'}
                      </button>
                    }
                  />
                ) : configured ? (
                  <Row
                    title="You’re playing as a guest"
                    help="Sign in with Google or email."
                    control={
                      <Link className="btn pri" href="/login?next=%2Fsettings">
                        Sign in
                      </Link>
                    }
                  />
                ) : (
                  <Row
                    title="Sign-in isn’t connected yet"
                    help="Accounts are turned off on this deployment. Guest play works as normal."
                  />
                )}

                {user && (
                  <Row
                    stack
                    title="Display name"
                    help="Your username, shown in the sidebar, profile panel and stats."
                    control={<UsernameForm key={user.username} currentUsername={user.username} />}
                  />
                )}

                {user && (
                  <Row
                    stack
                    title="Password"
                    help={
                      user.hasPassword
                        ? 'Change your password. Other devices use the new one next time they sign in.'
                        : 'You sign in with Google. Set a password to also sign in with your email and password.'
                    }
                    control={user.hasPassword ? <ChangePasswordForm /> : <SetPasswordForm />}
                  />
                )}

                <Row
                  title="Community name"
                  help="Stored in this browser. Nothing on the site shows it yet."
                  control={
                    <div className="acts">
                      <input
                        type="text"
                        id="stg-cname"
                        maxLength={30}
                        value={community}
                        onChange={(event) => setCommunity(event.target.value)}
                        aria-label="Community name"
                        autoComplete="off"
                        spellCheck={false}
                      />
                      <button type="button" className="btn" onClick={saveCommunity}>
                        Save
                      </button>
                    </div>
                  }
                />
              </div>
            </section>

            {/* Display */}
            <section id="display" aria-labelledby="stg-display-title">
              <h2 id="stg-display-title">Display</h2>
              <div className="group">
                {DISPLAY_TOGGLES.map((toggle) => (
                  <SwitchRow
                    key={toggle.id}
                    id={toggle.id}
                    label={toggle.label}
                    help={toggle.help}
                    checked={prefs[toggle.id]}
                    onToggle={(next) => togglePref(toggle.id, next)}
                  />
                ))}
              </div>
            </section>

            {/* Sound and feel */}
            <section id="feel" aria-labelledby="stg-feel-title">
              <h2 id="stg-feel-title">Sound and feel</h2>
              <div className="group">
                <SwitchRow
                  id="sound"
                  label="Click sounds"
                  help="A short tick when you press buttons and keys."
                  checked={prefs.sound}
                  onToggle={(next) => togglePref('sound', next)}
                />
                <Row
                  title="Volume"
                  help="For click sounds."
                  control={
                    <input
                      type="range"
                      id="stg-vol"
                      min={0}
                      max={100}
                      step={1}
                      value={volume}
                      onChange={changeVolume}
                      onPointerUp={testFromSlider}
                      onKeyUp={onVolumeKeyUp}
                      aria-label="Volume"
                    />
                  }
                />
                <Row
                  title="Test"
                  help="Plays one tick if sounds are on."
                  control={
                    <button type="button" className="btn" data-vl-soundtest onClick={playTest}>
                      Play sound
                    </button>
                  }
                />
                <SwitchRow
                  id="haptics"
                  label="Vibrate on tap"
                  help="On phones that support it."
                  checked={prefs.haptics}
                  onToggle={(next) => togglePref('haptics', next)}
                />
              </div>
            </section>

            {/* Gameplay */}
            <section id="games" aria-labelledby="stg-games-title">
              <h2 id="stg-games-title">Gameplay</h2>
              <div className="group">
                {GAMEPLAY_TOGGLES.map((toggle) => (
                  <SwitchRow
                    key={toggle.id}
                    id={toggle.id}
                    label={toggle.label}
                    help={toggle.help}
                    checked={local.gameplay[toggle.id]}
                    onToggle={(next) => toggleGameplay(toggle.id, next)}
                  />
                ))}
                <Row
                  title="Drop Four opponent"
                  help="Used for your next new game."
                  control={
                    <select
                      id="stg-opp"
                      aria-label="Drop Four opponent"
                      value={local.gameplay.opp}
                      onChange={(event) => changeOpponent(event.target.value)}
                    >
                      {OPPONENT_OPTIONS.map((opponent) => (
                        <option key={opponent.value} value={opponent.value}>
                          {opponent.label}
                        </option>
                      ))}
                    </select>
                  }
                />
              </div>
            </section>

            {/* Privacy */}
            <section id="privacy" aria-labelledby="stg-privacy-title">
              <h2 id="stg-privacy-title">Privacy</h2>
              <div className="group">
                <SwitchRow
                  id="track"
                  label="Record play days"
                  help="Powers the activity calendar on the Stats page."
                  checked={prefs.track}
                  onToggle={(next) => togglePref('track', next)}
                />
                <Row
                  title="Play history"
                  help="The days and games behind the activity calendar. Clearing hides them from the calendar; totals, saves and synced sessions are kept."
                  control={
                    <ArmButton
                      armed={armed === 'history'}
                      label="Clear history"
                      onArm={() => handleArm('history', clearHistory)}
                    />
                  }
                />
                <Row
                  title="What is stored"
                  help="Finished rounds, bests, achievements and settings sync when you sign in. Runs in progress and your community name stay in this browser. Resetting on this device never deletes cloud copies."
                />
              </div>
            </section>

            {/* Your data */}
            <section id="data" aria-labelledby="stg-data-title">
              <h2 id="stg-data-title">Your data</h2>
              <div className="group">
                <Row
                  title="Backup"
                  help={`${(local.savedBytes / 1024).toFixed(1)} KB saved. The backup leaves out your login.`}
                  control={
                    <div className="acts">
                      <button type="button" className="btn" onClick={exportBackup}>
                        Export
                      </button>
                      <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
                        Import
                      </button>
                      <input ref={fileRef} type="file" accept="application/json" hidden onChange={importFile} />
                    </div>
                  }
                />
                <Row
                  title="Reset one game"
                  help="Erases its saves, local stats and best scores on this device. Cloud copies are kept."
                  control={
                    <div className="acts">
                      <select
                        id="stg-one"
                        aria-label="Game to reset"
                        value={resetGame}
                        onChange={(event) => {
                          setResetGame(event.target.value)
                          disarm()
                        }}
                      >
                        {GAME_OPTIONS.map((game) => (
                          <option key={game.id} value={game.id}>
                            {game.label}
                          </option>
                        ))}
                      </select>
                      <ArmButton
                        armed={armed === 'one'}
                        label="Reset game"
                        onArm={() => handleArm('one', resetOneGame)}
                      />
                    </div>
                  }
                />
                <Row
                  title="Reset everything"
                  help="All games, stats and settings on this device. Cloud copies are kept."
                  control={
                    <ArmButton
                      armed={armed === 'all'}
                      label="Reset all"
                      onArm={() => handleArm('all', resetEverything)}
                    />
                  }
                />
              </div>
            </section>

            {/* Shortcuts */}
            <section id="keys" aria-labelledby="stg-keys-title">
              <h2 id="stg-keys-title">Shortcuts</h2>
              <div className="group">
                <table>
                  <tbody>
                    {SHORTCUTS.map(([game, keys]) => (
                      <tr key={game}>
                        <td>{game}</td>
                        <td>{keys}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* About */}
            <section id="about" aria-labelledby="stg-about-title">
              <h2 id="stg-about-title">About</h2>
              <div className="group">
                <Row title="VoidLab" help="One platform. Countless ways to play." />
              </div>
            </section>
          </div>
        )}
      </PlatformShell>
      <div className={`stg-toast${toast !== null ? ' on' : ''}`} role="status" aria-live="polite">
        {toast ?? ''}
      </div>
    </>
  )
}
