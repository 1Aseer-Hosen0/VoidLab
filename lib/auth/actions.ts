'use server'

import { redirect } from 'next/navigation'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { getSupabaseConfig } from '@/lib/supabase/config'
import { deleteAccountForCurrentUser, type DeleteAccountResult } from './delete-account'
import { mapAuthError } from './errors'
import type { AuthActionState, AuthField } from './types'
import {
  normalizeEmail,
  normalizeUsername,
  sanitizeNextPath,
  validateEmail,
  validateLoginPassword,
  validatePassword,
  validatePasswordConfirm,
  validateUsername,
} from './validation'

function fieldError(field: AuthField, message: string): AuthActionState {
  return { status: 'error', message, fieldErrors: { [field]: message } }
}

function formError(message: string): AuthActionState {
  return { status: 'error', message, fieldErrors: { form: message } }
}

function readField(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === 'string' ? value : ''
}

export async function signOutAction(redirectTo?: string): Promise<void> {
  const supabase = await createSupabaseServerClient()
  if (supabase) {
    try {
      // Local scope always clears this browser's session even if the network is down.
      await supabase.auth.signOut({ scope: 'local' })
    } catch {
      // Cookies are cleared below by redirecting; the proxy refreshes auth state.
    }
  }
  redirect(sanitizeNextPath(redirectTo, '/'))
}

export async function signUpAction(_prev: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const email = normalizeEmail(readField(formData, 'email'))
  const username = normalizeUsername(readField(formData, 'username'))
  const password = readField(formData, 'password')
  const confirmPassword = readField(formData, 'confirmPassword')

  const fieldErrors: Partial<Record<AuthField, string>> = {}
  const emailError = validateEmail(email)
  const usernameError = validateUsername(username)
  const passwordError = validatePassword(password)
  const confirmError = validatePasswordConfirm(password, confirmPassword)
  if (emailError) fieldErrors.email = emailError
  if (usernameError) fieldErrors.username = usernameError
  if (passwordError) fieldErrors.password = passwordError
  if (confirmError) fieldErrors.confirmPassword = confirmError
  if (Object.keys(fieldErrors).length > 0) {
    return { status: 'error', message: 'Check the highlighted fields and try again.', fieldErrors }
  }

  const { siteUrl } = getSupabaseConfig()
  const supabase = await createSupabaseServerClient()
  if (!supabase) return formError(mapAuthError('not_configured', 'signUp').message!)

  // Friendly availability check; the unique index + trigger remain the source of truth.
  const { data: available, error: availabilityError } = await supabase.rpc('is_username_available', { candidate: username })
  if (!availabilityError && available === false) {
    return fieldError('username', 'That username is already taken. Pick another one.')
  }

  const redirectTo = `${siteUrl}/auth/callback?next=${encodeURIComponent('/account')}`
  let result
  try {
    result = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { username },
        emailRedirectTo: redirectTo,
      },
    })
  } catch (err) {
    return formError(mapAuthError(err instanceof Error ? { message: err.message } : 'Failed to fetch', 'signUp').message!)
  }

  if (result.error) {
    const info = mapAuthError(result.error, 'signUp')
    if (info.field && info.field !== 'form') return fieldError(info.field, info.message)
    return formError(info.message)
  }

  // With email confirmation enabled, Supabase returns a user but no session.
  if (!result.data.session) {
    redirect(`/verify-email?email=${encodeURIComponent(email)}`)
  }
  redirect(sanitizeNextPath(readField(formData, 'next'), '/account'))
}

export async function signInAction(_prev: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const email = normalizeEmail(readField(formData, 'email'))
  const password = readField(formData, 'password')
  const fieldErrors: Partial<Record<AuthField, string>> = {}
  const emailError = validateEmail(email)
  const passwordError = validateLoginPassword(password)
  if (emailError) fieldErrors.email = emailError
  if (passwordError) fieldErrors.password = passwordError
  if (Object.keys(fieldErrors).length > 0) {
    return { status: 'error', message: 'Check the highlighted fields and try again.', fieldErrors }
  }

  const supabase = await createSupabaseServerClient()
  if (!supabase) return formError(mapAuthError('not_configured', 'signIn').message!)

  let result
  try {
    result = await supabase.auth.signInWithPassword({ email, password })
  } catch (err) {
    return formError(mapAuthError(err instanceof Error ? { message: err.message } : 'Failed to fetch', 'signIn').message!)
  }

  if (result.error) {
    const info = mapAuthError(result.error, 'signIn')
    if (info.field && info.field !== 'form') return fieldError(info.field, info.message)
    return formError(info.message)
  }

  redirect(sanitizeNextPath(readField(formData, 'next'), '/account'))
}

export async function requestPasswordResetAction(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = normalizeEmail(readField(formData, 'email'))
  const emailError = validateEmail(email)
  if (emailError) return fieldError('email', emailError)

  const { siteUrl } = getSupabaseConfig()
  const supabase = await createSupabaseServerClient()
  if (!supabase) return formError(mapAuthError('not_configured', 'reset').message!)

  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent('/reset-password')}`,
    })
    if (error) {
      const lower = (error.message ?? '').toLowerCase()
      if (
        error.status === 429 ||
        lower.includes('rate limit') ||
        lower.includes('failed to fetch') ||
        lower.includes('network')
      ) {
        return formError(mapAuthError(error, 'reset').message!)
      }
      // Unknown account / SMTP errors are not surfaced to avoid account enumeration.
    }
  } catch (err) {
    return formError(mapAuthError(err instanceof Error ? { message: err.message } : 'Failed to fetch', 'reset').message!)
  }

  return {
    status: 'success',
    message: 'If an account exists for that email, a password reset link is on its way.',
  }
}

export async function resendVerificationAction(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = normalizeEmail(readField(formData, 'email'))
  const emailError = validateEmail(email)
  if (emailError) return fieldError('email', emailError)

  const { siteUrl } = getSupabaseConfig()
  const supabase = await createSupabaseServerClient()
  if (!supabase) return formError(mapAuthError('not_configured', 'resend').message!)

  try {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent('/account')}` },
    })
    if (error) {
      const lower = (error.message ?? '').toLowerCase()
      if (
        error.status === 429 ||
        lower.includes('rate limit') ||
        lower.includes('failed to fetch') ||
        lower.includes('network')
      ) {
        return formError(mapAuthError(error, 'resend').message!)
      }
    }
  } catch (err) {
    return formError(mapAuthError(err instanceof Error ? { message: err.message } : 'Failed to fetch', 'resend').message!)
  }

  return {
    status: 'success',
    message: 'If that email still needs verification, a new link is on its way.',
  }
}

export async function updatePasswordAction(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const password = readField(formData, 'password')
  const confirmPassword = readField(formData, 'confirmPassword')
  const fieldErrors: Partial<Record<AuthField, string>> = {}
  const passwordError = validatePassword(password)
  const confirmError = validatePasswordConfirm(password, confirmPassword)
  if (passwordError) fieldErrors.password = passwordError
  if (confirmError) fieldErrors.confirmPassword = confirmError
  if (Object.keys(fieldErrors).length > 0) {
    return { status: 'error', message: 'Check the highlighted fields and try again.', fieldErrors }
  }

  const supabase = await createSupabaseServerClient()
  if (!supabase) return formError(mapAuthError('not_configured', 'updatePassword').message!)

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()
  if (claimsError || !claimsData?.claims?.sub) {
    return fieldError('form', 'Your reset link has expired. Request a new one.')
  }

  try {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      const info = mapAuthError(error, 'updatePassword')
      return info.field && info.field !== 'form' ? fieldError(info.field, info.message) : formError(info.message)
    }
  } catch (err) {
    return formError(mapAuthError(err instanceof Error ? { message: err.message } : 'Failed to fetch', 'updatePassword').message!)
  }

  return { status: 'success', message: 'Password updated. Use it next time you sign in.' }
}

export async function setPasswordAction(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const password = readField(formData, 'password')
  const confirmPassword = readField(formData, 'confirmPassword')
  const fieldErrors: Partial<Record<AuthField, string>> = {}
  const passwordError = validatePassword(password)
  const confirmError = validatePasswordConfirm(password, confirmPassword)
  if (passwordError) fieldErrors.password = passwordError
  if (confirmError) fieldErrors.confirmPassword = confirmError
  if (Object.keys(fieldErrors).length > 0) {
    return { status: 'error', message: 'Check the highlighted fields and try again.', fieldErrors }
  }

  const supabase = await createSupabaseServerClient()
  if (!supabase) return formError(mapAuthError('not_configured', 'updatePassword').message!)

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()
  if (claimsError || !claimsData?.claims?.sub) {
    return formError('Your session has expired. Sign in again to set a password.')
  }

  try {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      const info = mapAuthError(error, 'updatePassword')
      return info.field && info.field !== 'form' ? fieldError(info.field, info.message) : formError(info.message)
    }
  } catch (err) {
    return formError(mapAuthError(err instanceof Error ? { message: err.message } : 'Failed to fetch', 'updatePassword').message!)
  }

  return { status: 'success', message: 'Password set. Use it next time you sign in.' }
}

export async function changePasswordAction(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const currentPassword = readField(formData, 'currentPassword')
  const password = readField(formData, 'password')
  const confirmPassword = readField(formData, 'confirmPassword')
  const fieldErrors: Partial<Record<AuthField, string>> = {}
  if (!currentPassword) fieldErrors.currentPassword = 'Enter your current password.'
  const passwordError = validatePassword(password)
  const confirmError = validatePasswordConfirm(password, confirmPassword)
  if (passwordError) fieldErrors.password = passwordError
  if (confirmError) fieldErrors.confirmPassword = confirmError
  if (Object.keys(fieldErrors).length > 0) {
    return { status: 'error', message: 'Check the highlighted fields and try again.', fieldErrors }
  }

  const supabase = await createSupabaseServerClient()
  if (!supabase) return formError(mapAuthError('not_configured', 'updatePassword').message!)

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()
  const claims = !claimsError ? claimsData?.claims : null
  const email = typeof claims?.email === 'string' ? claims.email : null
  if (!claims?.sub || !email) {
    return formError('Your session has expired. Sign in again to change your password.')
  }

  try {
    const verify = await supabase.auth.signInWithPassword({ email, password: currentPassword })
    if (verify.error) {
      const info = mapAuthError(verify.error, 'signIn')
      if (info.field === 'form' || info.field === 'email' || info.field === 'password') {
        // Only invalid credentials should blame the current password.
        if ((verify.error.message ?? '').toLowerCase().includes('invalid login credentials')) {
          return fieldError('currentPassword', 'Current password is incorrect.')
        }
        if (verify.error.status === 429 || (verify.error.message ?? '').toLowerCase().includes('rate limit')) {
          return formError(mapAuthError(verify.error, 'signIn').message!)
        }
        return formError(mapAuthError(verify.error, 'signIn').message!)
      }
    }

    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      const info = mapAuthError(error, 'updatePassword')
      return info.field && info.field !== 'form' ? fieldError(info.field, info.message) : formError(info.message)
    }
  } catch (err) {
    return formError(mapAuthError(err instanceof Error ? { message: err.message } : 'Failed to fetch', 'updatePassword').message!)
  }

  return { status: 'success', message: 'Password changed. Use it next time you sign in.' }
}

export async function deleteAccountAction(): Promise<DeleteAccountResult> {
  const supabase = await createSupabaseServerClient()
  return deleteAccountForCurrentUser(supabase)
}

export async function updateUsernameAction(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const username = normalizeUsername(readField(formData, 'username'))
  const usernameError = validateUsername(username)
  if (usernameError) return fieldError('username', usernameError)

  const supabase = await createSupabaseServerClient()
  if (!supabase) return formError(mapAuthError('not_configured', 'updateUsername').message!)

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()
  const userId = !claimsError ? claimsData?.claims?.sub : null
  if (typeof userId !== 'string' || !userId) {
    return formError('Your session has expired. Sign in again to change your username.')
  }

  try {
    const { data, error } = await supabase
      .from('profiles')
      .update({ username })
      .eq('id', userId)
      .select('username')
      .single()
    if (error) {
      const info = mapAuthError(error, 'updateUsername')
      return info.field && info.field !== 'form' ? fieldError(info.field, info.message) : formError(info.message)
    }
    if (!data) return formError('Could not save your username right now. Try again in a moment.')
  } catch (err) {
    return formError(mapAuthError(err instanceof Error ? { message: err.message } : 'Failed to fetch', 'updateUsername').message!)
  }

  return { status: 'success', message: 'Username updated.' }
}
