import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { deleteAccountForCurrentUser } from '@/lib/auth/delete-account'
import { mapAuthError } from '@/lib/auth/errors'
import type { Database } from '@/lib/supabase/database.types'
import {
  STATS_KEYS,
  emptyCache,
  purgeDeletedAccountData,
  readAccountCache,
  readDeviceOwner,
  readFrozenBaseline,
  readImportState,
  readLocalSessions,
  setDeviceOwner,
  writeAccountCache,
  writeFrozenBaseline,
  writeImportState,
} from '@/lib/stats/store'
import {
  USER_A,
  USER_B,
  installBrowserHelper,
  makeFrozenBaseline,
  makeLocalSession,
  makeSession,
  uuid,
  type BrowserHandle,
} from './helpers/harness'

interface FakeClientOptions {
  claims?: () => Promise<unknown>
  rpc?: () => Promise<{ data: unknown; error: unknown }>
  signOut?: () => Promise<unknown>
}

function makeClient(options: FakeClientOptions = {}) {
  const calls: { rpc: { name: string; args: unknown[] }[]; signOut: unknown[] } = { rpc: [], signOut: [] }
  const client = {
    auth: {
      getClaims:
        options.claims ?? (async () => ({ data: { claims: { sub: USER_A } }, error: null })),
      signOut: async (opts: unknown) => {
        calls.signOut.push(opts)
        return options.signOut ? options.signOut() : { error: null }
      },
    },
    rpc: async (name: string, ...args: unknown[]) => {
      calls.rpc.push({ name, args })
      return options.rpc ? options.rpc() : { data: true, error: null }
    },
  }
  return { client: client as unknown as SupabaseClient<Database>, calls }
}

describe('deleteAccountForCurrentUser', () => {
  it('fails honestly when Supabase is not configured', async () => {
    const result = await deleteAccountForCurrentUser(null)
    expect(result.ok).toBe(false)
    expect(result.message).toContain('Accounts are not set up')
  })

  it('requires a verified session claim before calling the RPC', async () => {
    for (const claims of [
      async () => ({ data: { claims: {} }, error: null }),
      async () => ({ data: null, error: { message: 'no session' } }),
      async () => {
        throw new Error('offline')
      },
    ]) {
      const { client, calls } = makeClient({ claims })
      const result = await deleteAccountForCurrentUser(client)
      expect(result).toEqual({
        ok: false,
        message: 'Your session has expired. Sign in again to delete your account.',
      })
      expect(calls.rpc).toHaveLength(0)
      expect(calls.signOut).toHaveLength(0)
    }
  })

  it('deletes through the RPC with no arguments, then clears the local server session', async () => {
    const { client, calls } = makeClient()
    const result = await deleteAccountForCurrentUser(client)
    expect(result).toEqual({ ok: true })
    expect(calls.rpc).toEqual([{ name: 'delete_account', args: [] }])
    expect(calls.signOut).toEqual([{ scope: 'local' }])
  })

  it('treats a false RPC result (account already gone) as complete', async () => {
    const { client, calls } = makeClient({ rpc: async () => ({ data: false, error: null }) })
    expect(await deleteAccountForCurrentUser(client)).toEqual({ ok: true })
    expect(calls.signOut).toHaveLength(1)
  })

  it('still succeeds if clearing the local server session throws after the account is gone', async () => {
    const { client } = makeClient({
      signOut: async () => {
        throw new Error('no auth session')
      },
    })
    expect(await deleteAccountForCurrentUser(client)).toEqual({ ok: true })
  })

  it('maps missing-function, auth, and network RPC failures', async () => {
    const missing = makeClient({
      rpc: async () => ({
        data: null,
        error: {
          code: 'PGRST202',
          message: 'Could not find the function public.delete_account without parameters in the schema cache',
        },
      }),
    })
    expect(await deleteAccountForCurrentUser(missing.client)).toEqual({
      ok: false,
      message: 'Account deletion is not available right now. Try again later.',
    })
    expect(missing.calls.signOut).toHaveLength(0)

    const expired = makeClient({
      rpc: async () => ({ data: null, error: { code: '42501', message: 'not_authenticated' } }),
    })
    expect(await deleteAccountForCurrentUser(expired.client)).toEqual({
      ok: false,
      message: 'Your session has expired. Sign in again to delete your account.',
    })

    const offline = makeClient({
      rpc: async () => {
        throw new Error('Failed to fetch')
      },
    })
    expect(await deleteAccountForCurrentUser(offline.client)).toEqual({
      ok: false,
      message: 'Could not reach the server. Check your connection and try again.',
    })

    const unexpected = makeClient({ rpc: async () => ({ data: null, error: null }) })
    expect(await deleteAccountForCurrentUser(unexpected.client)).toEqual({
      ok: false,
      message: 'Could not delete your account right now. Try again in a moment.',
    })
    expect(unexpected.calls.signOut).toHaveLength(0)

    const thrownOffline = makeClient({
      claims: async () => ({ data: { claims: { sub: USER_A } }, error: null }),
      rpc: async () => {
        throw new TypeError('Load failed')
      },
    })
    expect(await deleteAccountForCurrentUser(thrownOffline.client)).toEqual({
      ok: false,
      message: 'Could not reach the server. Check your connection and try again.',
    })
  })

  it('maps generic delete-account errors to a retryable message', () => {
    expect(mapAuthError({ code: 'XX000', message: 'boom' }, 'deleteAccount')).toEqual({
      message: 'Could not delete your account right now. Try again in a moment.',
      field: 'form',
    })
  })
})

describe('purgeDeletedAccountData', () => {
  let browser: BrowserHandle

  beforeEach(() => {
    browser = installBrowserHelper()
  })

  afterEach(() => {
    browser.restore()
  })

  it('removes the deleted account footprint and keeps guest and other-account data', () => {
    writeFrozenBaseline(makeFrozenBaseline())
    writeAccountCache(USER_A, emptyCache(new Date('2026-05-01T10:00:00.000Z')))
    writeImportState(USER_A, {
      baselineId: uuid(1),
      deviceId: uuid(2),
      status: 'complete',
      at: '2026-05-01T10:00:00.000Z',
    })
    writeImportState(USER_B, {
      baselineId: uuid(3),
      deviceId: uuid(4),
      status: 'complete',
      at: '2026-05-01T10:00:00.000Z',
    })
    setDeviceOwner(USER_A)
    const guest = makeLocalSession(makeSession({ clientId: uuid(10) }), null)
    const mine = makeLocalSession(makeSession({ clientId: uuid(11) }), USER_A)
    const theirs = makeLocalSession(makeSession({ clientId: uuid(12) }), USER_B)
    browser.storage.setItem(STATS_KEYS.sessions, JSON.stringify([guest, mine, theirs]))

    purgeDeletedAccountData(USER_A)

    expect(readAccountCache(USER_A)).toBeNull()
    expect(readImportState(USER_A)).toBeNull()
    expect(readImportState(USER_B)?.baselineId).toBe(uuid(3))
    expect(readDeviceOwner()).toBeNull()
    expect(readFrozenBaseline()?.baselineId).toBe(uuid(700))
    expect(readLocalSessions().map((s) => s.clientId)).toEqual([uuid(10), uuid(12)])
  })

  it('leaves another account as device owner and ignores invalid ids', () => {
    writeAccountCache(USER_A, emptyCache())
    writeImportState(USER_A, {
      baselineId: uuid(5),
      deviceId: uuid(6),
      status: 'pending',
      at: '2026-05-01T10:00:00.000Z',
    })
    setDeviceOwner(USER_B)

    purgeDeletedAccountData(USER_A)
    expect(readDeviceOwner()).toBe(USER_B)
    expect(readAccountCache(USER_A)).toBeNull()
    expect(readImportState(USER_A)).toBeNull()

    writeAccountCache(USER_A, emptyCache())
    purgeDeletedAccountData('not-a-uuid')
    expect(readAccountCache(USER_A)).not.toBeNull()
  })
})
