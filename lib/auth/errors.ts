import type { AuthField } from './types'

export type AuthErrorContext =
  | 'signIn'
  | 'signUp'
  | 'reset'
  | 'resend'
  | 'updatePassword'
  | 'updateUsername'
  | 'deleteAccount'
  | 'generic'

export interface AuthErrorInfo {
  message: string
  field?: AuthField
}

interface ErrorLike {
  message?: string
  code?: string
  status?: number
}

const NETWORK_MESSAGE = 'Could not reach the server. Check your connection and try again.'
const NOT_CONFIGURED_MESSAGE = 'Accounts are not set up on this deployment yet. You can keep playing as a guest.'

function isNetworkError(message: string): boolean {
  return /failed to fetch|networkerror|network request failed|fetch failed|load failed|offline/i.test(message)
}

function asError(error: ErrorLike | string | null | undefined): ErrorLike {
  if (!error) return {}
  return typeof error === 'string' ? { message: error } : error
}

/** Turns Supabase / fetch errors into short, user-facing copy. */
export function mapAuthError(
  error: ErrorLike | string | null | undefined,
  context: AuthErrorContext = 'generic',
): AuthErrorInfo {
  const { message = '', code = '', status } = asError(error)
  const lower = message.toLowerCase()
  const codeLower = code.toLowerCase()

  if (codeLower === 'not_configured' || lower === 'not_configured' || lower.includes('not configured')) {
    return { message: NOT_CONFIGURED_MESSAGE, field: 'form' }
  }
  if (isNetworkError(message) || status === 0) {
    return { message: NETWORK_MESSAGE, field: 'form' }
  }
  if (
    codeLower === 'over_request_rate_limit' ||
    code === '429' ||
    status === 429 ||
    lower.includes('rate limit') ||
    lower.includes('too many requests')
  ) {
    return { message: 'Too many attempts. Wait a few minutes and try again.', field: 'form' }
  }

  switch (context) {
    case 'signIn': {
      if (codeLower === 'invalid_credentials' || lower.includes('invalid login credentials')) {
        return { message: 'Email or password is incorrect.', field: 'form' }
      }
      if (codeLower === 'email_not_confirmed' || lower.includes('email not confirmed')) {
        return { message: 'Verify your email before signing in. Check your inbox for the link.', field: 'email' }
      }
      return { message: 'Could not sign in right now. Try again in a moment.', field: 'form' }
    }
    case 'signUp': {
      if (
        codeLower === 'user_already_exists' ||
        codeLower === 'email_exists' ||
        lower.includes('already registered') ||
        lower.includes('already been registered')
      ) {
        return { message: 'An account with this email already exists. Sign in instead.', field: 'email' }
      }
      if (codeLower === 'weak_password' || lower.includes('password should be')) {
        return { message: 'That password is too weak. Use at least 8 characters with a letter and a number.', field: 'password' }
      }
      if (codeLower === '23505' || lower.includes('database error saving new user') || lower.includes('username')) {
        return { message: 'That username is already taken. Pick another one.', field: 'username' }
      }
      if (codeLower === 'email_address_invalid' || lower.includes('invalid email')) {
        return { message: 'Enter a valid email address.', field: 'email' }
      }
      return { message: 'Could not create the account right now. Try again in a moment.', field: 'form' }
    }
    case 'reset': {
      return { message: 'Could not send the reset email right now. Try again in a moment.', field: 'form' }
    }
    case 'resend': {
      return { message: 'Could not resend the email right now. Try again in a moment.', field: 'form' }
    }
    case 'updatePassword': {
      if (codeLower === 'same_password' || lower.includes('should be different')) {
        return { message: 'Choose a password you have not used here before.', field: 'password' }
      }
      if (codeLower === 'weak_password' || lower.includes('password should be')) {
        return { message: 'That password is too weak. Use at least 8 characters with a letter and a number.', field: 'password' }
      }
      if (codeLower === 'not_authenticated' || lower.includes('session') || lower.includes('not authenticated')) {
        return { message: 'Your session has expired. Sign in again to change your password.', field: 'form' }
      }
      return { message: 'Could not update your password right now. Try again in a moment.', field: 'form' }
    }
    case 'updateUsername': {
      if (codeLower === '23505' || lower.includes('duplicate key') || lower.includes('unique') || lower.includes('taken')) {
        return { message: 'That username is already taken. Pick another one.', field: 'username' }
      }
      if (codeLower === 'not_authenticated' || lower.includes('jwt') || lower.includes('session')) {
        return { message: 'Your session has expired. Sign in again to change your username.', field: 'form' }
      }
      return { message: 'Could not save your username right now. Try again in a moment.', field: 'form' }
    }
    case 'deleteAccount': {
      if (
        codeLower === 'not_authenticated' ||
        codeLower === '42501' ||
        lower.includes('not_authenticated') ||
        lower.includes('jwt') ||
        lower.includes('session')
      ) {
        return { message: 'Your session has expired. Sign in again to delete your account.', field: 'form' }
      }
      if (
        codeLower === 'pgrst202' ||
        codeLower === '42883' ||
        lower.includes('could not find the function') ||
        lower.includes('schema cache') ||
        lower.includes('does not exist')
      ) {
        return { message: 'Account deletion is not available right now. Try again later.', field: 'form' }
      }
      return { message: 'Could not delete your account right now. Try again in a moment.', field: 'form' }
    }
    default:
      return { message: 'Something went wrong. Try again in a moment.', field: 'form' }
  }
}

export type CallbackErrorCode =
  | 'link_expired'
  | 'missing_code'
  | 'not_configured'
  | 'callback_failed'
  | 'oauth_cancelled'
  | 'oauth_failed'

/**
 * Normalises the error parameters Supabase appends when an OAuth callback
 * fails (for example when the user closes the Google consent screen).
 */
export function oauthCallbackErrorCode(
  error: string | null | undefined,
  errorCode?: string | null,
  errorDescription?: string | null,
): CallbackErrorCode {
  const rawError = (error ?? '').toLowerCase()
  const rawCode = (errorCode ?? '').toLowerCase()
  const description = (errorDescription ?? '').toLowerCase()
  if (rawError === 'access_denied' || rawCode === 'access_denied' || description.includes('cancel')) {
    return 'oauth_cancelled'
  }
  return 'oauth_failed'
}

/** Friendly message for `?error=` codes produced by auth route handlers. */
export function callbackErrorMessage(code: string | null | undefined): string | null {
  switch (code) {
    case 'link_expired':
      return 'That link is invalid or has expired. Request a new one and try again.'
    case 'missing_code':
      return 'That link is missing its sign-in code. Request a new email and try again.'
    case 'not_configured':
      return NOT_CONFIGURED_MESSAGE
    case 'callback_failed':
      return 'Could not finish signing you in. Try again.'
    case 'oauth_cancelled':
      return 'Google sign-in was cancelled. Try again, or sign in with your email and password.'
    case 'oauth_failed':
      return 'We could not finish signing you in with Google. Try again, or use your email and password.'
    default:
      return null
  }
}
