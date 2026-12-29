import { afterEach, describe, expect, it, vi } from 'vitest'
import { userFromClaims } from '@/lib/auth/claims'
import { callbackErrorMessage, mapAuthError, oauthCallbackErrorCode } from '@/lib/auth/errors'
import { getAuthProviders, parseAuthProviders } from '@/lib/auth/providers'
import {
  avatarInitial,
  getPasswordStrength,
  normalizeEmail,
  sanitizeNextPath,
  validateEmail,
  validateLoginPassword,
  validatePassword,
  validatePasswordConfirm,
  validateUsername,
} from '@/lib/auth/validation'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'
import { getSupabaseConfig, isSupabaseConfigured } from '@/lib/supabase/config'

const USER_ID = '11111111-1111-4111-8111-111111111111'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('Supabase configuration and guest fallback', () => {
  it('reports unconfigured and returns no browser client when env vars are missing', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', '')
    const config = getSupabaseConfig()
    expect(config.configured).toBe(false)
    expect(isSupabaseConfigured()).toBe(false)
    expect(getSupabaseBrowserClient()).toBeNull()
  })

  it('treats a URL without a publishable key, or an invalid URL, as unconfigured', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', '')
    expect(isSupabaseConfigured()).toBe(false)

    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'not-a-url')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
    expect(isSupabaseConfigured()).toBe(false)
  })

  it('normalises the configured URL and site URL', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co///')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://voidlab.example/')
    const config = getSupabaseConfig()
    expect(config).toEqual({
      url: 'https://project.supabase.co',
      publishableKey: 'sb_publishable_test',
      siteUrl: 'https://voidlab.example',
      configured: true,
    })
  })
})

describe('userFromClaims (session state derived from verified claims)', () => {
  it('builds a user from claims and metadata', () => {
    const user = userFromClaims({
      sub: USER_ID,
      email: 'Player@Example.com',
      email_verified: true,
      created_at: '2026-01-02T03:04:05Z',
      user_metadata: { username: '  pixel_pilot  ' },
    })
    expect(user).toEqual({
      id: USER_ID,
      email: 'Player@Example.com',
      username: 'pixel_pilot',
      emailVerified: true,
      hasPassword: true,
      profileMissing: undefined,
      createdAt: '2026-01-02T03:04:05Z',
    })
  })

  it('derives hasPassword from linked identity providers', () => {
    expect(userFromClaims({ sub: USER_ID, app_metadata: { providers: ['email'] } })?.hasPassword).toBe(true)
    expect(userFromClaims({ sub: USER_ID, app_metadata: { providers: ['google'] } })?.hasPassword).toBe(false)
    expect(userFromClaims({ sub: USER_ID, app_metadata: { providers: ['google', 'email'] } })?.hasPassword).toBe(true)
    expect(userFromClaims({ sub: USER_ID, app_metadata: { provider: 'google' } })?.hasPassword).toBe(false)
    // Missing metadata is treated as password-capable so nobody is offered the wrong form.
    expect(userFromClaims({ sub: USER_ID })?.hasPassword).toBe(true)
  })

  it('returns null without a subject claim', () => {
    expect(userFromClaims(null)).toBeNull()
    expect(userFromClaims({})).toBeNull()
    expect(userFromClaims({ sub: '' })).toBeNull()
    expect(userFromClaims({ sub: 42 })).toBeNull()
  })

  it('falls back from profile username to metadata to email prefix to Player', () => {
    expect(
      userFromClaims(
        { sub: USER_ID, email: 'a@b.co', user_metadata: { username: 'meta_name' } },
        { username: 'profile_name', profileMissing: false },
      )?.username,
    ).toBe('profile_name')
    expect(userFromClaims({ sub: USER_ID, user_metadata: { username: 'meta_name' } })?.username).toBe('meta_name')
    expect(userFromClaims({ sub: USER_ID, email: 'solver@example.com' })?.username).toBe('solver')
    expect(userFromClaims({ sub: USER_ID })?.username).toBe('Player')
    expect(userFromClaims({ sub: USER_ID, email: 'longlocalpart@example.com' })?.username).toBe('longlocalpart')
  })

  it('prefers explicit verification/created overrides over claims', () => {
    const user = userFromClaims(
      { sub: USER_ID, email_verified: true, created_at: '2020-01-01T00:00:00Z' },
      { emailVerified: false, createdAt: '2026-05-05T00:00:00Z' },
    )
    expect(user?.emailVerified).toBe(false)
    expect(user?.createdAt).toBe('2026-05-05T00:00:00Z')
  })
})

describe('auth form validation', () => {
  it('normalises and validates emails', () => {
    expect(normalizeEmail('  A@B.COM ')).toBe('a@b.com')
    expect(validateEmail('player@example.com')).toBeNull()
    expect(validateEmail('')).toBe('Enter your email address.')
    expect(validateEmail('not-an-email')).toBe('Enter a valid email address.')
    expect(validateEmail(`${'a'.repeat(250)}@example.com`)).toBe('That email address is too long.')
  })

  it('validates usernames', () => {
    expect(validateUsername('player_1')).toBeNull()
    expect(validateUsername('ab')).toBe('Use at least 3 characters.')
    expect(validateUsername('a'.repeat(21))).toBe('Use 20 characters or fewer.')
    expect(validateUsername('bad name')).toBe('Use letters, numbers, and underscores only.')
    expect(validateUsername('   ')).toBe('Choose a username.')
  })

  it('validates account passwords and login passwords', () => {
    expect(validatePassword('abc12345')).toBeNull()
    expect(validatePassword('')).toBe('Enter a password.')
    expect(validatePassword('abc123')).toBe('Use at least 8 characters.')
    expect(validatePassword('abcdefgh')).toBe('Include at least one letter and one number.')
    expect(validatePassword('a'.repeat(70) + '1234567')).toBe('Use 72 characters or fewer.')
    // Login must not lock out legacy passwords that predate the strength rule.
    expect(validateLoginPassword('short')).toBeNull()
    expect(validateLoginPassword('')).toBe('Enter your password.')
    expect(validatePasswordConfirm('abc12345', 'abc12345')).toBeNull()
    expect(validatePasswordConfirm('abc12345', '')).toBe('Re-enter your password.')
    expect(validatePasswordConfirm('abc12345', 'different1')).toBe('Passwords do not match.')
  })

  it('only allows same-origin paths as next redirect targets', () => {
    expect(sanitizeNextPath('/stats?tab=1')).toBe('/stats?tab=1')
    expect(sanitizeNextPath('/account')).toBe('/account')
    expect(sanitizeNextPath('https://evil.example/phish')).toBe('/account')
    expect(sanitizeNextPath('//evil.example')).toBe('/account')
    expect(sanitizeNextPath('/\\evil.example')).toBe('/account')
    expect(sanitizeNextPath('/login')).toBe('/account')
    expect(sanitizeNextPath('/register?x=1')).toBe('/account')
    expect(sanitizeNextPath('/auth/callback?code=1')).toBe('/account')
    expect(sanitizeNextPath('relative/path')).toBe('/account')
    expect(sanitizeNextPath(null, '/stats')).toBe('/stats')
    expect(sanitizeNextPath('javascript:alert(1)')).toBe('/account')
    expect(sanitizeNextPath('/stats\nSet-Cookie: x')).toBe('/account')
  })

  it('derives avatar initials', () => {
    expect(avatarInitial('pixel')).toBe('P')
    expect(avatarInitial('  guest')).toBe('G')
    expect(avatarInitial('')).toBe('G')
    expect(avatarInitial(null, 'P')).toBe('P')
  })
})

describe('friendly auth error mapping', () => {
  it('maps sign-in errors', () => {
    expect(mapAuthError({ message: 'Invalid login credentials' }, 'signIn')).toEqual({
      message: 'Email or password is incorrect.',
      field: 'form',
    })
    expect(mapAuthError({ code: 'email_not_confirmed', message: 'Email not confirmed' }, 'signIn')).toEqual({
      message: 'Verify your email before signing in. Check your inbox for the link.',
      field: 'email',
    })
    expect(mapAuthError({ message: 'unexpected' }, 'signIn').field).toBe('form')
  })

  it('maps sign-up errors including taken usernames and duplicate emails', () => {
    expect(mapAuthError({ code: 'user_already_exists', message: 'User already registered' }, 'signUp')).toEqual({
      message: 'An account with this email already exists. Sign in instead.',
      field: 'email',
    })
    expect(
      mapAuthError({ code: '23505', message: 'Database error saving new user' }, 'signUp'),
    ).toEqual({ message: 'That username is already taken. Pick another one.', field: 'username' })
    expect(mapAuthError({ code: 'weak_password' }, 'signUp').field).toBe('password')
    expect(mapAuthError({ code: 'email_address_invalid' }, 'signUp').field).toBe('email')
  })

  it('maps shared network, rate limit, and configuration failures', () => {
    expect(mapAuthError(new TypeError('Failed to fetch'), 'signIn')).toEqual({
      message: 'Could not reach the server. Check your connection and try again.',
      field: 'form',
    })
    expect(mapAuthError({ message: 'Request rate limit reached' }, 'signUp')).toEqual({
      message: 'Too many attempts. Wait a few minutes and try again.',
      field: 'form',
    })
    expect(mapAuthError({ status: 429 }, 'signIn').field).toBe('form')
    expect(mapAuthError({ code: 'not_configured' }, 'signIn')).toEqual({
      message: 'Accounts are not set up on this deployment yet. You can keep playing as a guest.',
      field: 'form',
    })
  })

  it('maps password reset, update, and username errors', () => {
    expect(mapAuthError({ code: 'same_password' }, 'updatePassword')).toEqual({
      message: 'Choose a password you have not used here before.',
      field: 'password',
    })
    expect(mapAuthError({ message: 'Auth session missing!' }, 'updatePassword').field).toBe('form')
    expect(mapAuthError({ message: 'JWT expired' }, 'updateUsername').field).toBe('form')
    expect(mapAuthError({ message: 'duplicate key value' }, 'updateUsername')).toEqual({
      message: 'That username is already taken. Pick another one.',
      field: 'username',
    })
    expect(mapAuthError({ message: 'anything' }, 'reset').field).toBe('form')
  })

  it('maps callback error codes', () => {
    expect(callbackErrorMessage('link_expired')).toMatch(/invalid or has expired/)
    expect(callbackErrorMessage('missing_code')).toMatch(/missing its sign-in code/)
    expect(callbackErrorMessage('not_configured')).toMatch(/not set up/)
    expect(callbackErrorMessage('callback_failed')).toMatch(/Could not finish signing you in/)
    expect(callbackErrorMessage('oauth_cancelled')).toMatch(/cancelled/i)
    expect(callbackErrorMessage('oauth_failed')).toMatch(/Google/i)
    expect(callbackErrorMessage('unknown')).toBeNull()
    expect(callbackErrorMessage(null)).toBeNull()
  })

  it('classifies OAuth callback errors', () => {
    expect(oauthCallbackErrorCode('access_denied', null, null)).toBe('oauth_cancelled')
    expect(oauthCallbackErrorCode(null, 'access_denied', null)).toBe('oauth_cancelled')
    expect(oauthCallbackErrorCode('server_error', 'oauth_failed', 'The user cancelled')).toBe('oauth_cancelled')
    expect(oauthCallbackErrorCode('server_error', 'unexpected_failure', 'Provider is not enabled')).toBe('oauth_failed')
    expect(oauthCallbackErrorCode(null, null, null)).toBe('oauth_failed')
  })
})

describe('social auth provider detection', () => {
  it('reads enabled providers from the public auth settings payload', () => {
    expect(parseAuthProviders({ external: { email: true, google: true } })).toEqual({ email: true, google: true })
    expect(parseAuthProviders({ external: { email: false, google: false } })).toEqual({ email: false, google: false })
    expect(parseAuthProviders({ external: { google: 'yes' } })).toEqual({ email: true, google: false })
  })

  it('fails closed for Google and falls back to email when the payload is missing or malformed', () => {
    expect(parseAuthProviders(null)).toEqual({ email: true, google: false })
    expect(parseAuthProviders({})).toEqual({ email: true, google: false })
    expect(parseAuthProviders({ external: 'nope' })).toEqual({ email: true, google: false })
  })

  it('returns disabled providers without fetching when Supabase is not configured', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', '')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await expect(getAuthProviders()).resolves.toEqual({ email: false, google: false })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('queries Supabase auth settings with the publishable key', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co/')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ external: { email: true, google: true } }), { status: 200 }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(getAuthProviders()).resolves.toEqual({ email: true, google: true })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://project.supabase.co/auth/v1/settings')
    expect(init.cache).toBe('no-store')
    expect((init.headers as Record<string, string>).apikey).toBe('sb_publishable_test')
  })

  it('falls back to email-only when auth settings cannot be loaded', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    await expect(getAuthProviders()).resolves.toEqual({ email: true, google: false })

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('nope', { status: 503 })))
    await expect(getAuthProviders()).resolves.toEqual({ email: true, google: false })
  })
})

describe('live password strength meter', () => {
  it('marks an empty password as neutral', () => {
    expect(getPasswordStrength('')).toEqual({
      score: 0,
      label: 'Strength',
      valid: false,
      checks: { length: false, letter: false, number: false },
    })
  })

  it('reports invalid passwords without claiming a strength tier', () => {
    expect(getPasswordStrength('abc123')).toMatchObject({ score: 1, label: 'Too short', valid: false })
    expect(getPasswordStrength('abcdefgh')).toMatchObject({ score: 1, label: 'Almost there', valid: false })
    expect(getPasswordStrength('12345678')).toMatchObject({ score: 1, label: 'Almost there', valid: false })
    expect(getPasswordStrength(`a1${'x'.repeat(71)}`)).toMatchObject({ score: 1, label: 'Too long', valid: false })
  })

  it('tracks progress from valid to elite as the password gets stronger', () => {
    expect(getPasswordStrength('abc12345')).toMatchObject({
      score: 2,
      label: 'Solid',
      valid: true,
      checks: { length: true, letter: true, number: true },
    })
    expect(getPasswordStrength('Abcdefg1')).toMatchObject({ score: 3, label: 'Strong', valid: true })
    expect(getPasswordStrength('abcdefg1!')).toMatchObject({ score: 3, label: 'Strong', valid: true })
    expect(getPasswordStrength('Abcdefghij1!')).toMatchObject({ score: 4, label: 'Elite', valid: true })
    // Every tier stays within the validator's base requirement.
    expect(validatePassword('abc12345')).toBeNull()
    expect(getPasswordStrength('abc12345').valid).toBe(true)
  })
})
