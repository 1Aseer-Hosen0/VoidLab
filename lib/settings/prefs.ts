/**
 * Client-side settings engine. Everything lives in localStorage under
 * `voidlab:*` keys so guest play and backups keep working without an account.
 * This module is safe to import from server components: it only touches
 * `window`/`document` inside guarded functions, and exports the plain-string
 * bootstrap script that runs before first paint.
 */

export const PREFS_KEY = 'voidlab:prefs'
export const COMMUNITY_KEY = 'voidlab:community'
export const HISTORY_CLEARED_KEY = 'voidlab:history-cleared'
export const PREFS_CHANGE_EVENT = 'voidlab:prefs:change'
export const GAMEPLAY_SAVE_KEYS = {
  sudoku: 'voidlab:sudoku',
  minesweeper: 'voidlab:minesweeper',
  wordle: 'voidlab:wordle',
  dropfour: 'voidlab:dropfour',
} as const

const STATS_SESSIONS_KEY = 'voidlab:stats:sessions'
const STATS_BASELINE_KEY = 'voidlab:stats:baseline'
const STATS_CACHE_PREFIX = 'voidlab:stats:cache:'

export interface Prefs {
  contrast: boolean
  still: boolean
  hideTimers: boolean
  sound: boolean
  haptics: boolean
  track: boolean
  volume: number
}

export const DEFAULT_PREFS: Prefs = Object.freeze({
  contrast: false,
  still: false,
  hideTimers: false,
  sound: false,
  haptics: false,
  track: true,
  volume: 50,
})

export type GlobalToggleId = 'contrast' | 'still' | 'hideTimers' | 'sound' | 'haptics' | 'track'
export type GameplayToggleId = 'sAuto' | 'sHl' | 'sAsk' | 'mChord' | 'mAsk' | 'hard' | 'gravity'
export type GameplayTogglePrefs = Record<GameplayToggleId, boolean>

export const DROPFOUR_OPPONENTS = ['rookie', 'warden', 'oracle'] as const
export type DropFourOpponent = (typeof DROPFOUR_OPPONENTS)[number]

export const OPPONENT_OPTIONS: { value: DropFourOpponent; label: string }[] = [
  { value: 'rookie', label: 'Pip' },
  { value: 'warden', label: 'Warden' },
  { value: 'oracle', label: 'Oracle' },
]

export const GAME_OPTIONS = [
  { id: '2048', label: '2048' },
  { id: 'blackjack', label: 'Blackjack' },
  { id: 'dropfour', label: 'Drop Four' },
  { id: 'echo', label: 'Echo' },
  { id: 'minesweeper', label: 'Minesweeper' },
  { id: 'number-memory', label: 'Number memory' },
  { id: 'signal', label: 'Signal' },
  { id: 'sudoku', label: 'Sudoku' },
  { id: 'verbal-memory', label: 'Verbal memory' },
  { id: 'visual-memory', label: 'Visual memory' },
  { id: 'wordle', label: 'Wordle' },
] as const

export interface GameplayState extends GameplayTogglePrefs {
  opp: DropFourOpponent
}

export const DEFAULT_GAMEPLAY_STATE: GameplayState = Object.freeze({
  sAuto: true,
  sHl: true,
  sAsk: true,
  mChord: true,
  mAsk: true,
  hard: false,
  gravity: false,
  opp: 'warden',
})

interface GameplayDef {
  saveKey: string
  /** Optional nested object in the save (e.g. `prefs`); omitted for top-level fields. */
  section?: string
  field: string
  fallback: boolean
}

/** Each toggle maps straight onto the field its game engine already reads. */
const GAMEPLAY_DEFS: Record<GameplayToggleId, GameplayDef> = {
  sAuto: { saveKey: GAMEPLAY_SAVE_KEYS.sudoku, section: 'prefs', field: 'auto', fallback: true },
  sHl: { saveKey: GAMEPLAY_SAVE_KEYS.sudoku, section: 'prefs', field: 'hl', fallback: true },
  sAsk: { saveKey: GAMEPLAY_SAVE_KEYS.sudoku, section: 'prefs', field: 'ask', fallback: true },
  mChord: { saveKey: GAMEPLAY_SAVE_KEYS.minesweeper, section: 'prefs', field: 'chord', fallback: true },
  mAsk: { saveKey: GAMEPLAY_SAVE_KEYS.minesweeper, section: 'prefs', field: 'ask', fallback: true },
  hard: { saveKey: GAMEPLAY_SAVE_KEYS.wordle, field: 'hard', fallback: false },
  gravity: { saveKey: GAMEPLAY_SAVE_KEYS.dropfour, field: 'gravity', fallback: false },
}

declare global {
  interface Window {
    VLPrefs?: {
      get: () => Partial<Prefs>
      set: (next: Partial<Prefs>) => void
      test: () => void
    }
  }
}

// ---------------------------------------------------------------------------
// Low-level storage helpers
// ---------------------------------------------------------------------------

function getStorage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage ?? null
  } catch {
    return null
  }
}

function asRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function readJsonKey(key: string): unknown {
  const storage = getStorage()
  if (!storage) return null
  try {
    const raw = storage.getItem(key)
    if (raw === null) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function readSave(key: string): Record<string, unknown> {
  const parsed = readJsonKey(key)
  return asRecord(parsed) ? parsed : {}
}

function writeSave(key: string, value: unknown): boolean {
  const storage = getStorage()
  if (!storage) return false
  try {
    storage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

function listStorageKeys(storage: Storage): string[] {
  const keys: string[] = []
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i)
      if (key !== null) keys.push(key)
    }
  } catch {
    return keys
  }
  return keys
}

// ---------------------------------------------------------------------------
// Global preferences
// ---------------------------------------------------------------------------

/** Coerces stored JSON into the known pref shape, filling defaults. */
export function normalizePrefs(raw: unknown): Prefs {
  const source = asRecord(raw) ? raw : {}
  const bool = (key: keyof Prefs, fallback: boolean): boolean => {
    const value = source[key]
    return typeof value === 'boolean' ? value : fallback
  }
  const rawVolume = source.volume
  const volume =
    typeof rawVolume === 'number' && Number.isFinite(rawVolume)
      ? Math.min(100, Math.max(0, Math.round(rawVolume)))
      : DEFAULT_PREFS.volume
  return {
    contrast: bool('contrast', DEFAULT_PREFS.contrast),
    still: bool('still', DEFAULT_PREFS.still),
    hideTimers: bool('hideTimers', DEFAULT_PREFS.hideTimers),
    sound: bool('sound', DEFAULT_PREFS.sound),
    haptics: bool('haptics', DEFAULT_PREFS.haptics),
    track: bool('track', DEFAULT_PREFS.track),
    volume,
  }
}

let cachedRaw: string | null | undefined
let cachedValue: Prefs = DEFAULT_PREFS

/** Reads `voidlab:prefs`, returning the same object while storage is unchanged. */
export function getPrefs(): Prefs {
  const storage = getStorage()
  if (!storage) return DEFAULT_PREFS
  let raw: string | null
  try {
    raw = storage.getItem(PREFS_KEY)
  } catch {
    return cachedValue
  }
  if (raw === cachedRaw) return cachedValue
  let parsed: unknown = null
  try {
    parsed = raw === null ? null : JSON.parse(raw)
  } catch {
    parsed = null
  }
  cachedRaw = raw
  cachedValue = normalizePrefs(parsed)
  return cachedValue
}

/** SSR snapshot for `useSyncExternalStore` (stable reference). */
export function getServerPrefs(): Prefs {
  return DEFAULT_PREFS
}

function applyPrefsToDocument(prefs: Prefs): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (!root || !root.classList) return
  root.classList.toggle('vl-contrast', prefs.contrast)
  root.classList.toggle('vl-still', prefs.still)
  root.classList.toggle('vl-notime', prefs.hideTimers)
}

/** Applies the html classes and mirrors the prefs into the bootstrap bridge. */
export function applyPrefs(prefs: Prefs = getPrefs()): void {
  if (typeof window === 'undefined') return
  applyPrefsToDocument(prefs)
  const bridge = window.VLPrefs
  if (bridge && typeof bridge.set === 'function') bridge.set(prefs)
}

const prefListeners = new Set<() => void>()
let attachedWindow: object | null = null

function emitPrefs(): void {
  for (const listener of [...prefListeners]) {
    try {
      listener()
    } catch {
      // A failing subscriber must not stop the rest.
    }
  }
}

function ensureWindowListeners(): void {
  if (typeof window === 'undefined' || attachedWindow === window) return
  attachedWindow = window
  window.addEventListener(PREFS_CHANGE_EVENT, () => emitPrefs())
  window.addEventListener('storage', (event) => {
    const key = (event as StorageEvent | null)?.key
    if (key === null || key === undefined || key === PREFS_KEY) emitPrefs()
  })
}

export function subscribePrefs(listener: () => void): () => void {
  prefListeners.add(listener)
  ensureWindowListeners()
  return () => {
    prefListeners.delete(listener)
  }
}

/** Writes a partial update to `voidlab:prefs`. Returns false if storage refuses it. */
export function setPrefs(patch: Partial<Prefs>): boolean {
  const storage = getStorage()
  if (!storage) return false
  const next = normalizePrefs({ ...getPrefs(), ...patch })
  const serialized = JSON.stringify(next)
  try {
    storage.setItem(PREFS_KEY, serialized)
  } catch {
    return false
  }
  cachedRaw = serialized
  cachedValue = next
  applyPrefs(next)
  try {
    window.dispatchEvent(new Event(PREFS_CHANGE_EVENT))
  } catch {
    // Ignore dispatch failures in unusual environments.
  }
  return true
}

/** Re-applies prefs and wakes subscribers after storage was changed outside `setPrefs`. */
export function notifyPrefsChanged(): void {
  if (typeof window === 'undefined') return
  applyPrefs(getPrefs())
  emitPrefs()
}

// ---------------------------------------------------------------------------
// Gameplay preferences stored inside each game's own save
// ---------------------------------------------------------------------------

export function getGameplayPref(id: GameplayToggleId): boolean {
  const def = GAMEPLAY_DEFS[id]
  const save = readSave(def.saveKey)
  if (def.section) {
    const container = save[def.section]
    if (!asRecord(container)) return def.fallback
    const value = container[def.field]
    return typeof value === 'boolean' ? value : def.fallback
  }
  const value = save[def.field]
  return typeof value === 'boolean' ? value : def.fallback
}

export function setGameplayPref(id: GameplayToggleId, value: boolean): boolean {
  const def = GAMEPLAY_DEFS[id]
  const save = readSave(def.saveKey)
  if (def.section) {
    let container = save[def.section]
    if (!asRecord(container)) {
      container = {}
      save[def.section] = container
    }
    ;(container as Record<string, unknown>)[def.field] = value
  } else {
    save[def.field] = value
  }
  return writeSave(def.saveKey, save)
}

export function getDropFourOpponent(): DropFourOpponent {
  const value = readSave(GAMEPLAY_SAVE_KEYS.dropfour).opp
  return (DROPFOUR_OPPONENTS as readonly string[]).includes(value as string)
    ? (value as DropFourOpponent)
    : DEFAULT_GAMEPLAY_STATE.opp
}

export function setDropFourOpponent(value: string): boolean {
  if (!(DROPFOUR_OPPONENTS as readonly string[]).includes(value)) return false
  const save = readSave(GAMEPLAY_SAVE_KEYS.dropfour)
  save.opp = value
  return writeSave(GAMEPLAY_SAVE_KEYS.dropfour, save)
}

/** Reads every gameplay preference at once (defaults when storage is missing). */
export function readGameplayState(): GameplayState {
  return {
    sAuto: getGameplayPref('sAuto'),
    sHl: getGameplayPref('sHl'),
    sAsk: getGameplayPref('sAsk'),
    mChord: getGameplayPref('mChord'),
    mAsk: getGameplayPref('mAsk'),
    hard: getGameplayPref('hard'),
    gravity: getGameplayPref('gravity'),
    opp: getDropFourOpponent(),
  }
}

// ---------------------------------------------------------------------------
// Community name
// ---------------------------------------------------------------------------

export function readCommunityName(): string {
  const value = readSave(COMMUNITY_KEY).name
  return typeof value === 'string' ? value : ''
}

export function setCommunityName(name: string): boolean {
  const save = readSave(COMMUNITY_KEY)
  save.name = name.trim().slice(0, 30)
  return writeSave(COMMUNITY_KEY, save)
}

// ---------------------------------------------------------------------------
// Combined local snapshot for the Settings UI
// ---------------------------------------------------------------------------

export const LOCAL_SETTINGS_CHANGE_EVENT = 'voidlab:settings:change'

export interface LocalSettings {
  gameplay: GameplayState
  communityName: string
  savedBytes: number
}

export const EMPTY_LOCAL_SETTINGS: LocalSettings = Object.freeze({
  gameplay: DEFAULT_GAMEPLAY_STATE,
  communityName: '',
  savedBytes: 0,
})

let cachedLocalSig = ''
let cachedLocal: LocalSettings = EMPTY_LOCAL_SETTINGS

/**
 * Snapshot of gameplay prefs, community name, and saved bytes. Returns the same
 * object while storage is unchanged so `useSyncExternalStore` stays stable.
 */
export function getLocalSettings(): LocalSettings {
  if (!getStorage()) return EMPTY_LOCAL_SETTINGS
  const gameplay = readGameplayState()
  const communityName = readCommunityName()
  const savedBytes = getSavedBytes()
  const sig = JSON.stringify(gameplay) + '|' + communityName + '|' + savedBytes
  if (sig === cachedLocalSig) return cachedLocal
  cachedLocalSig = sig
  cachedLocal = { gameplay, communityName, savedBytes }
  return cachedLocal
}

/** SSR snapshot for `useSyncExternalStore` (stable reference). */
export function getServerLocalSettings(): LocalSettings {
  return EMPTY_LOCAL_SETTINGS
}

/** Re-reads gameplay/community/bytes snapshots after one of them changed. */
export function notifyLocalSettingsChanged(): void {
  if (typeof window === 'undefined') return
  try {
    window.dispatchEvent(new Event(LOCAL_SETTINGS_CHANGE_EVENT))
  } catch {
    // Ignore dispatch failures in unusual environments.
  }
}

// ---------------------------------------------------------------------------
// Play history watermark & resets
// ---------------------------------------------------------------------------

/** ISO timestamp recorded when the play-day calendar was cleared. */
export function readHistoryClearedAt(): string | null {
  const value = readSave(HISTORY_CLEARED_KEY).at
  return typeof value === 'string' && value ? value : null
}

export function clearPlayHistory(now: Date = new Date()): boolean {
  return writeSave(HISTORY_CLEARED_KEY, { at: now.toISOString() })
}

function belongsToGame(entry: unknown, gameId: string): boolean {
  return asRecord(entry) && entry.gameId === gameId
}

/**
 * Erases one game's save plus its local stats records and cached cloud copy on
 * this device. Cloud rows on the server are untouched.
 */
export function resetGameData(gameId: string): boolean {
  if (!GAME_OPTIONS.some((entry) => entry.id === gameId)) return false
  const storage = getStorage()
  if (!storage) return false

  try {
    storage.removeItem(`voidlab:${gameId}`)
  } catch {
    // Ignore unavailable storage.
  }

  const sessions = readJsonKey(STATS_SESSIONS_KEY)
  if (Array.isArray(sessions)) {
    const kept = sessions.filter((entry) => !belongsToGame(entry, gameId))
    if (kept.length !== sessions.length) {
      try {
        storage.setItem(STATS_SESSIONS_KEY, JSON.stringify(kept))
      } catch {
        // Ignore unavailable storage.
      }
    }
  }

  const baseline = readJsonKey(STATS_BASELINE_KEY)
  if (asRecord(baseline) && asRecord(baseline.games) && gameId in baseline.games) {
    delete baseline.games[gameId]
    try {
      storage.setItem(STATS_BASELINE_KEY, JSON.stringify(baseline))
    } catch {
      // Ignore unavailable storage.
    }
  }

  const cacheKeys = listStorageKeys(storage).filter((key) => key.startsWith(STATS_CACHE_PREFIX))
  for (const key of cacheKeys) {
    const cache = readJsonKey(key)
    if (!asRecord(cache)) continue
    let changed = false
    if (asRecord(cache.baseline) && gameId in cache.baseline) {
      delete cache.baseline[gameId]
      changed = true
    }
    if (Array.isArray(cache.sessions)) {
      const kept = cache.sessions.filter((entry) => !belongsToGame(entry, gameId))
      if (kept.length !== cache.sessions.length) {
        cache.sessions = kept
        changed = true
      }
    }
    if (changed) {
      try {
        storage.setItem(key, JSON.stringify(cache))
      } catch {
        // Ignore unavailable storage.
      }
    }
  }

  return true
}

/** Removes every `voidlab:*` key on this device. Returns false if storage refused a removal. */
export function resetAllData(): boolean {
  const storage = getStorage()
  if (!storage) return false
  let ok = true
  for (const key of listStorageKeys(storage)) {
    if (!key.startsWith('voidlab:')) continue
    try {
      storage.removeItem(key)
    } catch {
      ok = false
    }
  }
  return ok
}

// ---------------------------------------------------------------------------
// Backup export / import
// ---------------------------------------------------------------------------

/** Matches every VoidLab key, including namespaced stats keys with colons/UUIDs. */
export const BACKUP_KEY_PATTERN = /^voidlab:[a-z0-9:-]+$/

export type ImportResult = 'ok' | 'invalid' | 'storage'

/** Bytes (key + value length) used by `voidlab:*` entries, as shown in the UI. */
export function getSavedBytes(): number {
  const storage = getStorage()
  if (!storage) return 0
  let total = 0
  for (const key of listStorageKeys(storage)) {
    if (!key.startsWith('voidlab:')) continue
    try {
      const value = storage.getItem(key)
      if (value !== null) total += key.length + value.length
    } catch {
      // Ignore unreadable entries.
    }
  }
  return total
}

/** Snapshot of every `voidlab:*` entry (login cookies/tokens are not included). */
export function collectBackup(): Record<string, string> {
  const backup: Record<string, string> = {}
  const storage = getStorage()
  if (!storage) return backup
  for (const key of listStorageKeys(storage)) {
    if (!key.startsWith('voidlab:')) continue
    try {
      const value = storage.getItem(key)
      if (value !== null) backup[key] = value
    } catch {
      // Ignore unreadable entries.
    }
  }
  return backup
}

/** Validates backup JSON and returns its accepted entries, or null when nothing is usable. */
export function parseBackup(text: string): Record<string, string> | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }
  if (!asRecord(parsed)) return null
  const entries: Record<string, string> = {}
  for (const [key, value] of Object.entries(parsed)) {
    if (!BACKUP_KEY_PATTERN.test(key) || typeof value !== 'string') continue
    try {
      if (!JSON.parse(value)) continue
    } catch {
      continue
    }
    entries[key] = value
  }
  return Object.keys(entries).length > 0 ? entries : null
}

/** Restores a backup file's text. The caller re-applies prefs and stats afterwards. */
export function importBackup(text: string): ImportResult {
  const entries = parseBackup(text)
  if (!entries) return 'invalid'
  const storage = getStorage()
  if (!storage) return 'storage'
  try {
    for (const [key, value] of Object.entries(entries)) {
      storage.setItem(key, value)
    }
  } catch {
    return 'storage'
  }
  return 'ok'
}

/** Triggers a `voidlab-backup.json` download. Returns false if the browser refuses. */
export function downloadBackup(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  try {
    const blob = new Blob([JSON.stringify(collectBackup())], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'voidlab-backup.json'
    anchor.style.display = 'none'
    // Attaching the anchor keeps every browser committed to starting the save.
    document.body?.appendChild(anchor)
    anchor.click()
    anchor.remove()
    // Keep the URL alive long enough for slow downloads and remote browsers;
    // revoking it right away cancels the save in some engines.
    const timer = setTimeout(() => URL.revokeObjectURL(url), 60_000) as ReturnType<typeof setTimeout> & {
      unref?: () => void
    }
    timer?.unref?.()
    return true
  } catch {
    return false
  }
}

// ---------------------------------------------------------------------------
// Bootstrap script (runs in <head> before first paint)
// ---------------------------------------------------------------------------

/**
 * Applies saved prefs to <html>, patches reduced-motion queries when "Reduce
 * motion" is on, and installs the click-tick / haptics / storage listeners plus
 * `window.VLPrefs`. Kept as a string so the root layout can inline it.
 */
export const PREFS_BOOT_SCRIPT = `(() => {
  var read = function () {
    try { return JSON.parse(localStorage.getItem('voidlab:prefs')) || {}; } catch (e) { return {}; }
  };
  var p = read();
  var ac;
  var apply = function () {
    var c = document.documentElement.classList;
    c.toggle('vl-contrast', !!p.contrast);
    c.toggle('vl-still', !!p.still);
    c.toggle('vl-notime', !!p.hideTimers);
  };
  var mm = typeof window.matchMedia === 'function' ? window.matchMedia.bind(window) : null;
  if (mm) {
    window.matchMedia = function (q) {
      if (p.still && String(q).indexOf('reduced-motion') !== -1) {
        return {
          matches: true,
          media: q,
          onchange: null,
          addEventListener: function () {},
          removeEventListener: function () {},
          addListener: function () {},
          removeListener: function () {},
          dispatchEvent: function () { return false; }
        };
      }
      return mm(q);
    };
  }
  var tick = function () {
    if (!p.sound) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      ac = ac || new Ctx();
      if (ac.state === 'suspended' && ac.resume) ac.resume();
      var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = 'square';
      o.frequency.value = 520;
      g.gain.setValueAtTime(0.001 + (p.volume == null ? 50 : p.volume) / 100 * 0.09, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      o.connect(g); g.connect(ac.destination);
      o.start(t); o.stop(t + 0.07);
    } catch (e) {}
  };
  addEventListener('pointerdown', function (e) {
    var t = e.target;
    if (t && t.closest && t.closest('[data-vl-soundtest]')) return;
    if (t && t.closest && t.closest('button,a')) {
      tick();
      if (p.haptics && navigator.vibrate) navigator.vibrate(12);
    }
  }, true);
  addEventListener('keydown', function (e) {
    if (e.repeat) return;
    var k = e.key || '';
    if (!(k.length === 1 || k.indexOf('Arrow') === 0 || k === 'Enter')) return;
    var t = e.target;
    if (t && t.matches && t.matches('input,textarea,select,[data-vl-soundtest]')) return;
    tick();
  }, true);
  addEventListener('storage', function (e) {
    if (e.key !== null && e.key !== undefined && e.key !== 'voidlab:prefs') return;
    p = read();
    apply();
  });
  window.VLPrefs = {
    get: function () { return p; },
    set: function (n) { p = n || {}; apply(); },
    test: tick
  };
  apply();
})();`
