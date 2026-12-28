/**
 * Auth form validation. Pure functions shared by server actions, client
 * forms, and unit tests. Each validator returns an error message or null.
 */

export const USERNAME_MIN = 3
export const USERNAME_MAX = 20
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 72
export const USERNAME_PATTERN = /^[A-Za-z0-9_]+$/
export const EMAIL_MAX = 254

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

export function normalizeUsername(value: string): string {
  return value.trim()
}

export function validateEmail(value: string): string | null {
  const email = normalizeEmail(value)
  if (!email) return 'Enter your email address.'
  if (email.length > EMAIL_MAX) return 'That email address is too long.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return 'Enter a valid email address.'
  return null
}

export function validateUsername(value: string): string | null {
  const username = normalizeUsername(value)
  if (!username) return 'Choose a username.'
  if (username.length < USERNAME_MIN) return `Use at least ${USERNAME_MIN} characters.`
  if (username.length > USERNAME_MAX) return `Use ${USERNAME_MAX} characters or fewer.`
  if (!USERNAME_PATTERN.test(username)) return 'Use letters, numbers, and underscores only.'
  return null
}

export function validatePassword(value: string): string | null {
  if (!value) return 'Enter a password.'
  if (value.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`
  if (value.length > PASSWORD_MAX) return `Use ${PASSWORD_MAX} characters or fewer.`
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return 'Include at least one letter and one number.'
  return null
}

export function validateLoginPassword(value: string): string | null {
  if (!value) return 'Enter your password.'
  if (value.length > PASSWORD_MAX) return `Passwords are at most ${PASSWORD_MAX} characters.`
  return null
}

export interface PasswordStrength {
  /** 0 = empty, 1 = not valid yet, 2 = valid, 3 = strong, 4 = elite. */
  score: 0 | 1 | 2 | 3 | 4
  label: string
  valid: boolean
  checks: {
    length: boolean
    letter: boolean
    number: boolean
  }
}

/**
 * Live password meter shown while choosing a password. The base requirement
 * matches `validatePassword` (8+ characters, one letter, one number); longer
 * passwords, symbols, and mixed case push the score higher.
 */
export function getPasswordStrength(value: string): PasswordStrength {
  const checks = {
    length: value.length >= PASSWORD_MIN,
    letter: /[A-Za-z]/.test(value),
    number: /\d/.test(value),
  }
  const valid = checks.length && checks.letter && checks.number && value.length <= PASSWORD_MAX

  if (!value) return { score: 0, label: 'Strength', valid: false, checks }
  if (!valid) {
    const label = !checks.length ? 'Too short' : value.length > PASSWORD_MAX ? 'Too long' : 'Almost there'
    return { score: 1, label, valid: false, checks }
  }

  const extra = (value.length >= 12 ? 1 : 0) + (/[^A-Za-z0-9]/.test(value) || (/[a-z]/.test(value) && /[A-Z]/.test(value)) ? 1 : 0)
  const score = Math.min(4, 2 + extra) as 2 | 3 | 4
  const label = score === 2 ? 'Solid' : score === 3 ? 'Strong' : 'Elite'
  return { score, label, valid: true, checks }
}

export function validatePasswordConfirm(password: string, confirm: string): string | null {
  if (!confirm) return 'Re-enter your password.'
  if (password !== confirm) return 'Passwords do not match.'
  return null
}

/**
 * Only allow same-origin absolute paths as post-auth redirect targets.
 * Anything suspicious falls back to `fallback`.
 */
export function sanitizeNextPath(next: string | null | undefined, fallback = '/account'): string {
  if (typeof next !== 'string') return fallback
  const value = next.trim()
  if (!value || value.length > 512) return fallback
  if (!value.startsWith('/') || value.startsWith('//')) return fallback
  if (value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return fallback
  try {
    const url = new URL(value, 'http://voidlab.local')
    if (url.origin !== 'http://voidlab.local') return fallback
    const path = `${url.pathname}${url.search}${url.hash}`
    if (path.startsWith('/login') || path.startsWith('/register') || path.startsWith('/auth/')) return fallback
    return path
  } catch {
    return fallback
  }
}

/** First character for the avatar tile. */
export function avatarInitial(name: string | null | undefined, fallback = 'G'): string {
  const trimmed = (name ?? '').trim()
  if (!trimmed) return fallback
  return trimmed[0]!.toUpperCase()
}
