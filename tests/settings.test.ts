import { runInNewContext } from 'node:vm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  BACKUP_KEY_PATTERN,
  COMMUNITY_KEY,
  DEFAULT_GAMEPLAY_STATE,
  DEFAULT_PREFS,
  GAMEPLAY_SAVE_KEYS,
  GAME_OPTIONS,
  HISTORY_CLEARED_KEY,
  LOCAL_SETTINGS_CHANGE_EVENT,
  OPPONENT_OPTIONS,
  PREFS_BOOT_SCRIPT,
  PREFS_CHANGE_EVENT,
  PREFS_KEY,
  applyPrefs,
  clearPlayHistory,
  collectBackup,
  downloadBackup,
  getDropFourOpponent,
  getGameplayPref,
  getLocalSettings,
  getPrefs,
  getSavedBytes,
  importBackup,
  normalizePrefs,
  notifyLocalSettingsChanged,
  notifyPrefsChanged,
  parseBackup,
  readCommunityName,
  readGameplayState,
  readHistoryClearedAt,
  resetAllData,
  resetGameData,
  setCommunityName,
  setDropFourOpponent,
  setGameplayPref,
  setPrefs,
  subscribePrefs,
} from '@/lib/settings/prefs'
import { buildActivity } from '@/lib/stats/selectors'
import {
  installBrowserHelper,
  localIso,
  makeSession,
  type BrowserHandle,
} from './helpers/harness'

let browser: BrowserHandle
let cleanups: (() => void)[] = []

beforeEach(() => {
  browser = installBrowserHelper()
})

afterEach(() => {
  for (const fn of cleanups) fn()
  cleanups = []
  browser.restore()
})

/** Adds a classList-backed documentElement to the fake document and returns the live set of classes. */
function installClassList(): Set<string> {
  const classes = new Set<string>()
  browser.document.documentElement = {
    classList: {
      toggle(name: string, force?: boolean) {
        if (force === undefined) {
          if (classes.has(name)) {
            classes.delete(name)
            return false
          }
          classes.add(name)
          return true
        }
        if (force) classes.add(name)
        else classes.delete(name)
        return force
      },
      contains(name: string) {
        return classes.has(name)
      },
    },
  }
  return classes
}

describe('preference normalization', () => {
  it('falls back to defaults for missing or malformed input', () => {
    expect(normalizePrefs(null)).toEqual(DEFAULT_PREFS)
    expect(normalizePrefs('nope')).toEqual(DEFAULT_PREFS)
    expect(normalizePrefs([1, 2, 3])).toEqual(DEFAULT_PREFS)
    expect(normalizePrefs({})).toEqual(DEFAULT_PREFS)
  })

  it('keeps known booleans and clamps the volume', () => {
    expect(
      normalizePrefs({
        contrast: true,
        still: 'yes',
        hideTimers: true,
        sound: 1,
        haptics: true,
        track: false,
        volume: 140,
        extra: true,
      }),
    ).toEqual({
      contrast: true,
      still: false,
      hideTimers: true,
      sound: false,
      haptics: true,
      track: false,
      volume: 100,
    })
    expect(normalizePrefs({ volume: -20 }).volume).toBe(0)
    expect(normalizePrefs({ volume: 42.6 }).volume).toBe(43)
    expect(normalizePrefs({ volume: Number.NaN }).volume).toBe(50)
    expect(normalizePrefs({ volume: '70' }).volume).toBe(50)
    expect(Object.keys(normalizePrefs({ bogus: true }))).toEqual(Object.keys(DEFAULT_PREFS))
  })
})

describe('global preferences storage', () => {
  it('returns stable defaults when nothing is stored', () => {
    const first = getPrefs()
    expect(first).toEqual(DEFAULT_PREFS)
    expect(getPrefs()).toBe(first)
  })

  it('writes partial updates, applies classes, and notifies subscribers', () => {
    const classes = installClassList()
    const bridge = { get: () => ({}), set: vi.fn(), test: vi.fn() }
    browser.window.VLPrefs = bridge
    const listener = vi.fn()
    cleanups.push(subscribePrefs(listener))

    expect(setPrefs({ contrast: true, still: true, hideTimers: true, sound: true, volume: 72 })).toBe(true)
    expect(JSON.parse(browser.storage.getItem(PREFS_KEY) ?? '{}')).toEqual({
      contrast: true,
      still: true,
      hideTimers: true,
      sound: true,
      haptics: false,
      track: true,
      volume: 72,
    })
    expect(classes).toEqual(new Set(['vl-contrast', 'vl-still', 'vl-notime']))
    expect(bridge.set).toHaveBeenLastCalledWith(expect.objectContaining({ contrast: true, volume: 72 }))
    expect(listener).toHaveBeenCalledTimes(1)
    expect(getPrefs()).toMatchObject({ contrast: true, sound: true, volume: 72, track: true })

    expect(setPrefs({ contrast: false, volume: 30 })).toBe(true)
    expect(classes.has('vl-contrast')).toBe(false)
    expect(classes.has('vl-still')).toBe(true)
    expect(getPrefs()).toMatchObject({ contrast: false, volume: 30, sound: true })
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('reports failure without changing anything when storage refuses writes', () => {
    installClassList()
    setPrefs({ sound: true })
    const before = browser.storage.getItem(PREFS_KEY)
    const listener = vi.fn()
    cleanups.push(subscribePrefs(listener))
    browser.storage.setItem = () => {
      throw new Error('quota')
    }
    expect(setPrefs({ sound: false })).toBe(false)
    expect(browser.storage.getItem(PREFS_KEY)).toBe(before)
    expect(getPrefs().sound).toBe(true)
    expect(listener).not.toHaveBeenCalled()
  })

  it('re-reads storage when another writer changes the raw value', () => {
    getPrefs()
    browser.storage.setItem(PREFS_KEY, JSON.stringify({ sound: true, volume: 10 }))
    expect(getPrefs()).toMatchObject({ sound: true, volume: 10 })
    browser.storage.setItem(PREFS_KEY, 'not json')
    expect(getPrefs()).toEqual(DEFAULT_PREFS)
  })

  it('re-emits after direct writes via notifyPrefsChanged', () => {
    const classes = installClassList()
    const listener = vi.fn()
    cleanups.push(subscribePrefs(listener))
    browser.storage.setItem(PREFS_KEY, JSON.stringify({ contrast: true }))
    notifyPrefsChanged()
    expect(classes.has('vl-contrast')).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('forwards same-tab and cross-tab change events to subscribers', () => {
    const dispatch = browser.window.dispatchEvent as (event: unknown) => boolean
    const listener = vi.fn()
    cleanups.push(subscribePrefs(listener))
    dispatch({ type: PREFS_CHANGE_EVENT })
    expect(listener).toHaveBeenCalledTimes(1)
    dispatch({ type: 'storage', key: PREFS_KEY })
    expect(listener).toHaveBeenCalledTimes(2)
    dispatch({ type: 'storage', key: 'other-key' })
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('is a no-op outside the browser', () => {
    browser.restore()
    expect(getPrefs()).toEqual(DEFAULT_PREFS)
    expect(setPrefs({ sound: true })).toBe(false)
    expect(() => applyPrefs()).not.toThrow()
    expect(() => notifyPrefsChanged()).not.toThrow()
    expect(browser).toBeTruthy()
  })
})

describe('gameplay preferences', () => {
  it('maps every game to the first-party list, without the prototype cipher', () => {
    const ids = GAME_OPTIONS.map((entry) => entry.id)
    expect(ids).toHaveLength(11)
    expect(ids).toContain('wordle')
    expect(ids).not.toContain('cipher')
    expect(OPPONENT_OPTIONS.map((entry) => entry.label)).toEqual(['Pip', 'Warden', 'Oracle'])
  })

  it('reads defaults when saves are absent or corrupt', () => {
    expect(readGameplayState()).toEqual(DEFAULT_GAMEPLAY_STATE)
    browser.storage.setItem(GAMEPLAY_SAVE_KEYS.sudoku, 'not json')
    browser.storage.setItem(GAMEPLAY_SAVE_KEYS.wordle, JSON.stringify({ hard: 'yes' }))
    browser.storage.setItem(GAMEPLAY_SAVE_KEYS.minesweeper, JSON.stringify({ prefs: 'nope' }))
    browser.storage.setItem(GAMEPLAY_SAVE_KEYS.dropfour, JSON.stringify({ opp: 'alien' }))
    expect(readGameplayState()).toEqual(DEFAULT_GAMEPLAY_STATE)
  })

  it('writes Sudoku and Minesweeper flags into prefs while keeping the rest of the save', () => {
    browser.storage.setItem(
      GAMEPLAY_SAVE_KEYS.sudoku,
      JSON.stringify({ puzzle: [1, 2, 3], prefs: { hl: false } }),
    )
    expect(getGameplayPref('sAuto')).toBe(true)
    expect(setGameplayPref('sAuto', false)).toBe(true)
    expect(JSON.parse(browser.storage.getItem(GAMEPLAY_SAVE_KEYS.sudoku) ?? '{}')).toEqual({
      puzzle: [1, 2, 3],
      prefs: { hl: false, auto: false },
    })
    expect(getGameplayPref('sAuto')).toBe(false)
    expect(getGameplayPref('sHl')).toBe(false)

    expect(setGameplayPref('sAsk', false)).toBe(true)
    expect(setGameplayPref('mChord', false)).toBe(true)
    expect(setGameplayPref('mAsk', false)).toBe(true)
    expect(JSON.parse(browser.storage.getItem(GAMEPLAY_SAVE_KEYS.minesweeper) ?? '{}')).toEqual({
      prefs: { chord: false, ask: false },
    })
    expect(getGameplayPref('mChord')).toBe(false)
    expect(getGameplayPref('mAsk')).toBe(false)
  })

  it('replaces a malformed prefs section instead of throwing', () => {
    browser.storage.setItem(GAMEPLAY_SAVE_KEYS.sudoku, JSON.stringify({ prefs: 'oops', size: 9 }))
    expect(setGameplayPref('sAuto', false)).toBe(true)
    expect(JSON.parse(browser.storage.getItem(GAMEPLAY_SAVE_KEYS.sudoku) ?? '{}')).toEqual({
      prefs: { auto: false },
      size: 9,
    })
  })

  it('writes Wordle hard mode and Drop Four gravity at the top level', () => {
    browser.storage.setItem(GAMEPLAY_SAVE_KEYS.wordle, JSON.stringify({ hard: false, day: 4 }))
    expect(setGameplayPref('hard', true)).toBe(true)
    expect(JSON.parse(browser.storage.getItem(GAMEPLAY_SAVE_KEYS.wordle) ?? '{}')).toEqual({
      hard: true,
      day: 4,
    })
    expect(getGameplayPref('hard')).toBe(true)

    browser.storage.setItem(GAMEPLAY_SAVE_KEYS.dropfour, JSON.stringify({ opp: 'rookie', board: [1] }))
    expect(setGameplayPref('gravity', true)).toBe(true)
    expect(JSON.parse(browser.storage.getItem(GAMEPLAY_SAVE_KEYS.dropfour) ?? '{}')).toEqual({
      opp: 'rookie',
      board: [1],
      gravity: true,
    })
    expect(getGameplayPref('gravity')).toBe(true)
  })

  it('validates and persists the Drop Four opponent', () => {
    expect(getDropFourOpponent()).toBe('warden')
    browser.storage.setItem(GAMEPLAY_SAVE_KEYS.dropfour, JSON.stringify({ gravity: true, opp: 'alien' }))
    expect(getDropFourOpponent()).toBe('warden')

    expect(setDropFourOpponent('oracle')).toBe(true)
    expect(JSON.parse(browser.storage.getItem(GAMEPLAY_SAVE_KEYS.dropfour) ?? '{}')).toEqual({
      gravity: true,
      opp: 'oracle',
    })
    expect(getDropFourOpponent()).toBe('oracle')
    expect(setDropFourOpponent('nobody')).toBe(false)
    expect(getDropFourOpponent()).toBe('oracle')
  })

  it('returns false when storage refuses the write', () => {
    browser.storage.setItem = () => {
      throw new Error('quota')
    }
    expect(setGameplayPref('hard', true)).toBe(false)
    expect(setDropFourOpponent('rookie')).toBe(false)
  })
})

describe('community name and local settings snapshot', () => {
  it('trims, caps at 30 characters, and keeps sibling keys', () => {
    expect(readCommunityName()).toBe('')
    browser.storage.setItem(COMMUNITY_KEY, JSON.stringify({ flair: 'gold' }))
    expect(setCommunityName('  Ada Lovelace  ')).toBe(true)
    expect(readCommunityName()).toBe('Ada Lovelace')
    expect(JSON.parse(browser.storage.getItem(COMMUNITY_KEY) ?? '{}')).toEqual({
      flair: 'gold',
      name: 'Ada Lovelace',
    })

    expect(setCommunityName('x'.repeat(50))).toBe(true)
    expect(readCommunityName()).toBe('x'.repeat(30))

    expect(setCommunityName('   ')).toBe(true)
    expect(readCommunityName()).toBe('')
  })

  it('returns false when storage refuses the community write', () => {
    browser.storage.setItem = () => {
      throw new Error('quota')
    }
    expect(setCommunityName('Ada')).toBe(false)
  })

  it('counts only voidlab:* entries towards saved bytes', () => {
    expect(getSavedBytes()).toBe(0)
    browser.storage.setItem('vl-auth', '{"access":"secret"}')
    browser.storage.setItem('unrelated', 'value')
    expect(getSavedBytes()).toBe(0)

    browser.storage.setItem(PREFS_KEY, '{"sound":true}')
    browser.storage.setItem('voidlab:2048', '{"best":2048}')
    expect(getSavedBytes()).toBe(
      PREFS_KEY.length + '{"sound":true}'.length + 'voidlab:2048'.length + '{"best":2048}'.length,
    )
  })

  it('keeps a stable snapshot until storage changes and announces updates', () => {
    installClassList()
    const onLocal = vi.fn()
    ;(browser.window.addEventListener as (type: string, fn: () => void) => void)(
      LOCAL_SETTINGS_CHANGE_EVENT,
      onLocal,
    )

    const empty = getLocalSettings()
    expect(empty).toEqual({
      gameplay: DEFAULT_GAMEPLAY_STATE,
      communityName: '',
      savedBytes: 0,
    })
    expect(getLocalSettings()).toBe(empty)

    setCommunityName('Ada')
    setGameplayPref('hard', true)
    setDropFourOpponent('rookie')
    notifyLocalSettingsChanged()
    expect(onLocal).toHaveBeenCalledTimes(1)

    const next = getLocalSettings()
    expect(next).not.toBe(empty)
    expect(next.communityName).toBe('Ada')
    expect(next.gameplay).toMatchObject({ hard: true, opp: 'rookie', sAuto: true })
    expect(next.savedBytes).toBe(getSavedBytes())
    expect(getLocalSettings()).toBe(next)

    // Writing a non-voidlab key does not disturb the snapshot.
    browser.storage.setItem('other-app', 'x')
    expect(getLocalSettings()).toBe(next)
  })
})

describe('backups', () => {
  it('accepts real voidlab keys including namespaced stats keys', () => {
    const valid = [
      'voidlab:prefs',
      'voidlab:community',
      'voidlab:history-cleared',
      'voidlab:2048',
      'voidlab:stats:sessions',
      'voidlab:stats:cache:00000000-0000-4000-8000-00000000000a',
      'voidlab:stats:import:00000000-0000-4000-8000-00000000000a',
    ]
    const invalid = [
      'vl-auth',
      'voidlab:',
      'voidlab:Upper',
      'voidlab:has space',
      'voidlab:snake_case',
      'voidlab:dot.key',
      'other:prefs',
    ]
    for (const key of valid) expect(BACKUP_KEY_PATTERN.test(key), key).toBe(true)
    for (const key of invalid) expect(BACKUP_KEY_PATTERN.test(key), key).toBe(false)
  })

  it('rejects anything that is not a JSON object', () => {
    expect(parseBackup('not json')).toBeNull()
    expect(parseBackup('[]')).toBeNull()
    expect(parseBackup('"text"')).toBeNull()
    expect(parseBackup('null')).toBeNull()
    expect(parseBackup('{}')).toBeNull()
  })

  it('keeps only voidlab entries with string values that parse as truthy JSON', () => {
    const backup = {
      'voidlab:prefs': '{"sound":true}',
      'voidlab:stats:sessions': '[]',
      'voidlab:history-cleared': '{"at":"2026-05-20T10:00:00.000Z"}',
      'vl-auth': '{"access":"secret"}',
      'voidlab:wrong': 123,
      'voidlab:broken': '{oops',
      'voidlab:falsy-zero': '0',
      'voidlab:falsy-false': 'false',
      'voidlab:falsy-null': 'null',
      'voidlab:falsy-empty': '""',
    }
    expect(parseBackup(JSON.stringify(backup))).toEqual({
      'voidlab:prefs': '{"sound":true}',
      'voidlab:stats:sessions': '[]',
      'voidlab:history-cleared': '{"at":"2026-05-20T10:00:00.000Z"}',
    })
    expect(parseBackup(JSON.stringify({ 'voidlab:broken': '{oops', other: '{"a":1}' }))).toBeNull()
  })

  it('collects only voidlab entries and excludes login data', () => {
    browser.storage.setItem('vl-auth', '{"access":"secret"}')
    browser.storage.setItem(PREFS_KEY, '{"sound":true}')
    browser.storage.setItem(COMMUNITY_KEY, '{"name":"Ada"}')
    browser.storage.setItem('voidlab:stats:sessions', '[]')
    browser.storage.setItem('theme', 'dark')
    expect(collectBackup()).toEqual({
      [PREFS_KEY]: '{"sound":true}',
      [COMMUNITY_KEY]: '{"name":"Ada"}',
      'voidlab:stats:sessions': '[]',
    })
  })

  it('round-trips a backup and reports invalid or blocked imports', () => {
    browser.storage.setItem('vl-auth', '{"access":"secret"}')
    browser.storage.setItem(PREFS_KEY, '{"sound":true,"volume":80}')
    browser.storage.setItem(COMMUNITY_KEY, '{"name":"Ada"}')
    browser.storage.setItem('voidlab:stats:cache:user-a', '{"sessions":[{"gameId":"wordle"}]}')
    const file = JSON.stringify(collectBackup())

    expect(importBackup('not json')).toBe('invalid')
    expect(importBackup(JSON.stringify({ 'voidlab:x': 'false' }))).toBe('invalid')

    // Simulate a fresh device that only has unrelated login data.
    browser.storage.clear()
    browser.storage.setItem('vl-auth', '{"access":"secret"}')
    expect(importBackup(file)).toBe('ok')
    expect(browser.storage.getItem(PREFS_KEY)).toBe('{"sound":true,"volume":80}')
    expect(browser.storage.getItem(COMMUNITY_KEY)).toBe('{"name":"Ada"}')
    expect(browser.storage.getItem('voidlab:stats:cache:user-a')).toBe('{"sessions":[{"gameId":"wordle"}]}')
    expect(browser.storage.getItem('vl-auth')).toBe('{"access":"secret"}')

    browser.storage.setItem = () => {
      throw new Error('quota')
    }
    expect(importBackup(file)).toBe('storage')
  })

  it('downloads a JSON blob named voidlab-backup.json', () => {
    browser.storage.setItem(PREFS_KEY, '{"sound":true}')
    const created: Blob[] = []
    const originalCreate = URL.createObjectURL
    const originalRevoke = URL.revokeObjectURL
    URL.createObjectURL = (blob: Blob | MediaSource) => {
      created.push(blob as Blob)
      return 'blob:voidlab-backup'
    }
    URL.revokeObjectURL = () => {}
    try {
      expect(downloadBackup()).toBe(true)
      expect(created).toHaveLength(1)
      expect(browser.anchors).toHaveLength(1)
      expect(browser.anchors[0].download).toBe('voidlab-backup.json')
      expect(browser.anchors[0].href).toBe('blob:voidlab-backup')
      expect(browser.anchors[0].clickCount).toBe(1)
      expect(browser.anchors[0].removed).toBe(true)
    } finally {
      URL.createObjectURL = originalCreate
      URL.revokeObjectURL = originalRevoke
    }
  })
})

describe('resets and play-history clearing', () => {
  const USER_A = '00000000-0000-4000-8000-0000000000a1'
  const USER_B = '00000000-0000-4000-8000-0000000000b2'
  const cacheKey = (userId: string) => `voidlab:stats:cache:${userId}`

  it('erases one game locally while keeping other games, caches and cloud rows', () => {
    browser.storage.setItem('vl-auth', '{"access":"secret"}')
    browser.storage.setItem('voidlab:sudoku', '{"prefs":{"auto":false}}')
    browser.storage.setItem('voidlab:2048', '{"best":4096}')
    browser.storage.setItem(PREFS_KEY, '{"sound":true}')
    browser.storage.setItem(
      'voidlab:stats:sessions',
      JSON.stringify([
        { gameId: 'sudoku', clientId: 'a' },
        { gameId: '2048', clientId: 'b' },
        { gameId: 'wordle', clientId: 'c' },
      ]),
    )
    browser.storage.setItem(
      'voidlab:stats:baseline',
      JSON.stringify({
        version: 1,
        baselineId: 'base-1',
        deviceId: 'device-1',
        capturedAt: '2026-05-01T00:00:00.000Z',
        games: { sudoku: { max: { score: 100 } }, '2048': { max: { score: 4096 } } },
      }),
    )
    browser.storage.setItem(
      cacheKey(USER_A),
      JSON.stringify({
        version: 1,
        fetchedAt: '2026-05-20T00:00:00.000Z',
        baseline: { sudoku: { max: { score: 500 } }, '2048': { max: { score: 8192 } } },
        sessions: [
          { gameId: 'sudoku', clientId: 'cloud-a' },
          { gameId: '2048', clientId: 'cloud-b' },
        ],
        achievements: [],
        settings: { sync_enabled: true },
      }),
    )
    browser.storage.setItem(
      cacheKey(USER_B),
      JSON.stringify({
        version: 1,
        fetchedAt: '2026-05-20T00:00:00.000Z',
        baseline: { sudoku: { max: { score: 700 } }, '2048': { max: { score: 1024 } } },
        sessions: [
          { gameId: 'sudoku', clientId: 'other-user' },
          { gameId: '2048', clientId: 'other-user-2' },
        ],
        achievements: [],
        settings: { sync_enabled: true },
      }),
    )

    expect(resetGameData('unknown-game')).toBe(false)
    expect(resetGameData('sudoku')).toBe(true)

    expect(browser.storage.getItem('voidlab:sudoku')).toBeNull()
    expect(browser.storage.getItem('voidlab:2048')).toBe('{"best":4096}')
    expect(browser.storage.getItem(PREFS_KEY)).toBe('{"sound":true}')
    expect(browser.storage.getItem('vl-auth')).toBe('{"access":"secret"}')

    expect(JSON.parse(browser.storage.getItem('voidlab:stats:sessions') ?? '[]')).toEqual([
      { gameId: '2048', clientId: 'b' },
      { gameId: 'wordle', clientId: 'c' },
    ])

    const baseline = JSON.parse(browser.storage.getItem('voidlab:stats:baseline') ?? '{}')
    expect(Object.keys(baseline.games)).toEqual(['2048'])

    const cacheA = JSON.parse(browser.storage.getItem(cacheKey(USER_A)) ?? '{}')
    expect(Object.keys(cacheA.baseline)).toEqual(['2048'])
    expect(cacheA.sessions).toEqual([{ gameId: '2048', clientId: 'cloud-b' }])
    expect(cacheA.fetchedAt).toBe('2026-05-20T00:00:00.000Z')

    // Every account cache on this device drops the game, but other games stay.
    // (Cloud rows are untouched; the app re-fetches them when sync runs.)
    const cacheB = JSON.parse(browser.storage.getItem(cacheKey(USER_B)) ?? '{}')
    expect(Object.keys(cacheB.baseline)).toEqual(['2048'])
    expect(cacheB.sessions).toEqual([{ gameId: '2048', clientId: 'other-user-2' }])
  })

  it('succeeds on a game with no save or stats yet', () => {
    expect(resetGameData('wordle')).toBe(true)
    expect(Object.keys(browser.storage.snapshot())).toEqual([])
  })

  it('removes every voidlab key on reset-all but leaves unrelated storage alone', () => {
    browser.storage.setItem('vl-auth', '{"access":"secret"}')
    browser.storage.setItem('theme', 'dark')
    browser.storage.setItem(PREFS_KEY, '{"sound":true}')
    browser.storage.setItem(COMMUNITY_KEY, '{"name":"Ada"}')
    browser.storage.setItem('voidlab:stats:sessions', '[]')
    browser.storage.setItem(cacheKey(USER_A), '{}')
    browser.storage.setItem(HISTORY_CLEARED_KEY, '{"at":"2026-05-20T10:00:00.000Z"}')

    expect(resetAllData()).toBe(true)
    expect(browser.storage.snapshot()).toEqual({
      'vl-auth': '{"access":"secret"}',
      theme: 'dark',
    })
  })

  it('reports failure if any removal is blocked', () => {
    browser.storage.setItem(PREFS_KEY, '{"sound":true}')
    const originalRemove = browser.storage.removeItem.bind(browser.storage)
    browser.storage.removeItem = () => {
      throw new Error('blocked')
    }
    expect(resetAllData()).toBe(false)
    expect(resetGameData('wordle')).toBe(true)
    browser.storage.removeItem = originalRemove
  })

  it('records a clear watermark that hides older days from the activity calendar', () => {
    const early = makeSession({ gameId: 'wordle', endedAt: localIso(2026, 5, 20, 10) })
    const late = makeSession({ gameId: 'wordle', endedAt: localIso(2026, 5, 20, 11) })
    const now = new Date(2026, 4, 20, 12, 0, 0)

    const before = buildActivity([early, late], now)
    expect(before.daily.at(-1)?.count).toBe(2)

    expect(readHistoryClearedAt()).toBeNull()
    const clearedAt = new Date(2026, 4, 20, 10, 30, 0)
    expect(clearPlayHistory(clearedAt)).toBe(true)
    expect(readHistoryClearedAt()).toBe(clearedAt.toISOString())
    expect(JSON.parse(browser.storage.getItem(HISTORY_CLEARED_KEY) ?? '{}')).toEqual({
      at: clearedAt.toISOString(),
    })

    const after = buildActivity([early, late], now)
    expect(after.daily.at(-1)?.count).toBe(1)
    expect(after.daily.reduce((sum, day) => sum + day.count, 0)).toBe(1)
    expect(after.activeDayStreak).toBe(1)

    // A clear time after every session (the last is at local 11:00) leaves the calendar empty.
    expect(clearPlayHistory(new Date(2026, 4, 20, 12, 0, 0))).toBe(true)
    const emptied = buildActivity([early, late], now)
    expect(emptied.daily.reduce((sum, day) => sum + day.count, 0)).toBe(0)
    expect(emptied.activeDayStreak).toBe(0)
  })
})

describe('bootstrap script', () => {
  interface BootOptions {
    prefs?: Record<string, unknown> | null
  }

  function runBoot({ prefs = null }: BootOptions = {}) {
    const store = new Map<string, string>()
    if (prefs !== null) store.set(PREFS_KEY, JSON.stringify(prefs))
    const classes = new Set<string>()
    const listeners: Record<string, ((event: unknown) => void)[]> = {}
    const started: { frequency: number; gainStart: number }[] = []
    const vibrations: number[] = []
    let lastGain = 0

    class FakeAudioContext {
      state = 'running'
      currentTime = 1
      destination = {}
      createOscillator() {
        const oscillator = {
          type: '',
          frequency: { value: 0 },
          connect() {},
          start() {
            started.push({ frequency: oscillator.frequency.value, gainStart: lastGain })
          },
          stop() {},
        }
        return oscillator
      }
      createGain() {
        return {
          gain: {
            setValueAtTime(v: number) {
              lastGain = v
            },
            exponentialRampToValueAtTime() {},
          },
          connect() {},
        }
      }
    }

    const baseMatchMedia = (query: string) => ({
      matches: false,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    })
    const windowObj: Record<string, unknown> = {
      AudioContext: FakeAudioContext,
      matchMedia: baseMatchMedia,
    }
    const sandbox: Record<string, unknown> = {
      window: windowObj,
      document: {
        documentElement: {
          classList: {
            toggle(name: string, force?: boolean) {
              if (force) classes.add(name)
              else classes.delete(name)
              return Boolean(force)
            },
          },
        },
      },
      localStorage: {
        getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
      },
      navigator: {
        vibrate: (ms: number) => {
          vibrations.push(ms)
          return true
        },
      },
      addEventListener: (type: string, fn: (event: unknown) => void) => {
        ;(listeners[type] ??= []).push(fn)
      },
      console,
    }

    runInNewContext(PREFS_BOOT_SCRIPT, sandbox)
    const bridge = windowObj.VLPrefs as {
      get: () => Record<string, unknown>
      set: (next: Record<string, unknown>) => void
      test: () => void
    }

    return {
      classes,
      listeners,
      started,
      vibrations,
      store,
      window: windowObj,
      bridge,
      fire(type: string, event: unknown) {
        for (const fn of listeners[type] ?? []) fn(event)
      },
    }
  }

  it('applies stored classes and exposes the bridge', () => {
    const boot = runBoot({
      prefs: { contrast: true, still: true, hideTimers: true, sound: true, volume: 50 },
    })
    expect(boot.classes).toEqual(new Set(['vl-contrast', 'vl-still', 'vl-notime']))
    expect(boot.bridge.get()).toMatchObject({ contrast: true, still: true, hideTimers: true, sound: true })

    boot.bridge.set({ contrast: false, still: false, hideTimers: false })
    expect(boot.classes.size).toBe(0)

    const empty = runBoot()
    expect(empty.classes.size).toBe(0)
    expect(empty.bridge.get()).toEqual({})
  })

  it('patches only reduced-motion media queries while Reduce motion is on', () => {
    const boot = runBoot({ prefs: { still: true } })
    const matchMedia = boot.window.matchMedia as (query: string) => {
      matches: boolean
      addEventListener?: unknown
      removeEventListener?: unknown
    }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    expect(reduced.matches).toBe(true)
    expect(typeof reduced.addEventListener).toBe('function')
    expect(typeof reduced.removeEventListener).toBe('function')
    expect(matchMedia('(min-width: 1180px)').matches).toBe(false)

    boot.bridge.set({ still: false })
    expect(matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(false)
  })

  it('ticks once for buttons and printable keys, skipping the sound test control', () => {
    const boot = runBoot({ prefs: { sound: true, volume: 50, haptics: true } })
    const button = {
      closest(selector: string) {
        return selector === 'button,a' ? {} : null
      },
      matches() {
        return false
      },
    }
    const soundTest = {
      closest(selector: string) {
        return selector === '[data-vl-soundtest]' ? {} : null
      },
      matches(selector: string) {
        return selector.includes('[data-vl-soundtest]')
      },
    }

    boot.fire('pointerdown', { target: soundTest })
    expect(boot.started).toHaveLength(0)
    expect(boot.vibrations).toHaveLength(0)

    boot.fire('pointerdown', { target: button })
    expect(boot.started).toHaveLength(1)
    expect(boot.started[0].frequency).toBe(520)
    expect(boot.started[0].gainStart).toBeCloseTo(0.001 + (50 / 100) * 0.09, 6)
    expect(boot.vibrations).toEqual([12])

    boot.fire('keydown', { key: 'a', repeat: false, target: button })
    boot.fire('keydown', { key: 'ArrowUp', repeat: false, target: button })
    boot.fire('keydown', { key: 'Enter', repeat: false, target: button })
    expect(boot.started).toHaveLength(4)

    boot.fire('keydown', { key: 'a', repeat: true, target: button })
    boot.fire('keydown', { key: 'Shift', repeat: false, target: button })
    boot.fire('keydown', { key: 'a', repeat: false, target: soundTest })
    expect(boot.started).toHaveLength(4)

    // Sound off: neither direct ticks nor the test bridge make a sound.
    boot.bridge.set({ sound: false, haptics: false })
    boot.fire('pointerdown', { target: button })
    boot.bridge.test()
    expect(boot.started).toHaveLength(4)
    expect(boot.vibrations).toEqual([12])
  })

  it('re-reads prefs on storage events for its own key only', () => {
    const boot = runBoot({ prefs: { contrast: true } })
    boot.store.set(PREFS_KEY, JSON.stringify({ still: true }))
    boot.fire('storage', { key: 'other-key' })
    expect(boot.classes).toEqual(new Set(['vl-contrast']))

    boot.fire('storage', { key: PREFS_KEY })
    expect(boot.classes).toEqual(new Set(['vl-still']))
    expect(boot.bridge.get().still).toBe(true)

    boot.store.set(PREFS_KEY, JSON.stringify({ hideTimers: true }))
    boot.fire('storage', { key: null })
    expect(boot.classes).toEqual(new Set(['vl-notime']))
  })
})
