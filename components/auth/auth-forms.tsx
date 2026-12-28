'use client'

import Link from 'next/link'
import { useActionState, useEffect, useState, type FormEvent } from 'react'
import {
  changePasswordAction,
  requestPasswordResetAction,
  resendVerificationAction,
  setPasswordAction,
  signInAction,
  signUpAction,
  updatePasswordAction,
  updateUsernameAction,
} from '@/lib/auth/actions'
import { IDLE_AUTH_STATE } from '@/lib/auth/types'
import { useAuth } from './auth-provider'
import { FormAlert, PasswordField, SubmitButton, TextField } from './form-kit'

type Draft = Record<string, string>

/**
 * React resets uncontrolled form fields after a form action finishes. Keeping
 * the submitted values as the inputs' defaults means a validation or server
 * error does not wipe what the person typed.
 */
function useFormDraft() {
  const [draft, setDraft] = useState<Draft>({})
  const remember = (event: FormEvent<HTMLFormElement>) => {
    const next: Draft = {}
    new FormData(event.currentTarget).forEach((value, key) => {
      if (typeof value === 'string') next[key] = value
    })
    setDraft(next)
  }
  return { draft, remember }
}

export function LoginForm({ next, initialError }: { next: string; initialError?: string | null }) {
  const [state, formAction] = useActionState(signInAction, IDLE_AUTH_STATE)
  const { draft, remember } = useFormDraft()
  return (
    <form action={formAction} className="au-form" noValidate onSubmit={remember}>
      <input type="hidden" name="next" value={next} />
      <FormAlert state={state} initialError={initialError} />
      <TextField
        id="login-email"
        name="email"
        label="Email"
        type="email"
        placeholder="you@example.com"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        defaultValue={draft.email}
        error={state.fieldErrors?.email}
      />
      <PasswordField
        id="login-password"
        name="password"
        label="Password"
        placeholder="Your password"
        autoComplete="current-password"
        defaultValue={draft.password}
        error={state.fieldErrors?.password}
        labelAction={
          <Link className="au-link-quiet" href="/forgot-password">
            Forgot password?
          </Link>
        }
      />
      <SubmitButton label="Sign in" pendingLabel="Signing in…" />
    </form>
  )
}

export function RegisterForm({ next }: { next: string }) {
  const [state, formAction] = useActionState(signUpAction, IDLE_AUTH_STATE)
  const { draft, remember } = useFormDraft()
  return (
    <form action={formAction} className="au-form" noValidate onSubmit={remember}>
      <input type="hidden" name="next" value={next} />
      <FormAlert state={state} />
      <TextField
        id="reg-email"
        name="email"
        label="Email"
        type="email"
        placeholder="you@example.com"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        defaultValue={draft.email}
        error={state.fieldErrors?.email}
      />
      <TextField
        id="reg-username"
        name="username"
        label="Username"
        placeholder="e.g. pixel_pilot"
        autoComplete="nickname"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={20}
        hint="3 to 20 characters. Letters, numbers, and underscores."
        defaultValue={draft.username}
        error={state.fieldErrors?.username}
      />
      <PasswordField
        id="reg-password"
        name="password"
        label="Password"
        placeholder="Create a password"
        autoComplete="new-password"
        meter
        defaultValue={draft.password}
        error={state.fieldErrors?.password}
      />
      <PasswordField
        id="reg-confirm"
        name="confirmPassword"
        label="Confirm password"
        placeholder="Repeat your password"
        autoComplete="new-password"
        defaultValue={draft.confirmPassword}
        error={state.fieldErrors?.confirmPassword}
      />
      <SubmitButton label="Create account" pendingLabel="Creating account…" />
    </form>
  )
}

export function ForgotPasswordForm() {
  const [state, formAction] = useActionState(requestPasswordResetAction, IDLE_AUTH_STATE)
  const { draft, remember } = useFormDraft()
  if (state.status === 'success') {
    return (
      <div className="au-done">
        <FormAlert state={state} />
        <Link className="btn pri au-submit" href="/login">
          Back to sign in
        </Link>
      </div>
    )
  }
  return (
    <form action={formAction} className="au-form" noValidate onSubmit={remember}>
      <FormAlert state={state} />
      <TextField
        id="forgot-email"
        name="email"
        label="Email"
        type="email"
        placeholder="you@example.com"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        defaultValue={draft.email}
        error={state.fieldErrors?.email}
      />
      <SubmitButton label="Send reset link" pendingLabel="Sending…" />
    </form>
  )
}

export function ResetPasswordForm() {
  const [state, formAction] = useActionState(updatePasswordAction, IDLE_AUTH_STATE)
  const { draft, remember } = useFormDraft()
  if (state.status === 'success') {
    return (
      <div className="au-done">
        <FormAlert state={state} />
        <p className="au-note">You are signed in on this device. Your other devices will use the new password next time they sign in.</p>
        <Link className="btn pri au-submit" href="/account">
          Go to your account
        </Link>
      </div>
    )
  }
  return (
    <form action={formAction} className="au-form" noValidate onSubmit={remember}>
      <FormAlert state={state} />
      <PasswordField
        id="reset-password"
        name="password"
        label="New password"
        placeholder="Create a new password"
        autoComplete="new-password"
        meter
        defaultValue={draft.password}
        error={state.fieldErrors?.password}
      />
      <PasswordField
        id="reset-confirm"
        name="confirmPassword"
        label="Confirm new password"
        placeholder="Repeat your new password"
        autoComplete="new-password"
        defaultValue={draft.confirmPassword}
        error={state.fieldErrors?.confirmPassword}
      />
      <SubmitButton label="Update password" pendingLabel="Updating…" />
    </form>
  )
}

export function ResendVerificationForm({ email = '' }: { email?: string }) {
  const [state, formAction] = useActionState(resendVerificationAction, IDLE_AUTH_STATE)
  const { draft, remember } = useFormDraft()
  return (
    <form action={formAction} className="au-form" noValidate onSubmit={remember}>
      <FormAlert state={state} />
      <TextField
        id="verify-email"
        name="email"
        label="Email"
        type="email"
        placeholder="you@example.com"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        defaultValue={draft.email ?? email}
        error={state.fieldErrors?.email}
      />
      <SubmitButton label="Resend verification email" pendingLabel="Sending…" />
    </form>
  )
}

export function ChangePasswordForm() {
  const [state, formAction] = useActionState(changePasswordAction, IDLE_AUTH_STATE)
  const { draft, remember } = useFormDraft()
  return (
    <form action={formAction} className="au-form au-form-compact" noValidate onSubmit={remember}>
      <FormAlert state={state} />
      <PasswordField
        id="acct-current"
        name="currentPassword"
        label="Current password"
        autoComplete="current-password"
        defaultValue={draft.currentPassword}
        error={state.fieldErrors?.currentPassword}
      />
      <PasswordField
        id="acct-new"
        name="password"
        label="New password"
        autoComplete="new-password"
        meter
        defaultValue={draft.password}
        error={state.fieldErrors?.password}
      />
      <PasswordField
        id="acct-confirm"
        name="confirmPassword"
        label="Confirm new password"
        autoComplete="new-password"
        defaultValue={draft.confirmPassword}
        error={state.fieldErrors?.confirmPassword}
      />
      <div className="au-form-actions">
        <SubmitButton label="Change password" pendingLabel="Updating…" className="au-submit-inline" />
      </div>
    </form>
  )
}

export function SetPasswordForm() {
  const [state, formAction] = useActionState(setPasswordAction, IDLE_AUTH_STATE)
  const { draft, remember } = useFormDraft()
  if (state.status === 'success') {
    return (
      <div className="au-done">
        <FormAlert state={state} />
        <p className="au-note">You can now sign in with your email and password as well as Google.</p>
      </div>
    )
  }
  return (
    <form action={formAction} className="au-form au-form-compact" noValidate onSubmit={remember}>
      <FormAlert state={state} />
      <PasswordField
        id="acct-set"
        name="password"
        label="New password"
        autoComplete="new-password"
        meter
        defaultValue={draft.password}
        error={state.fieldErrors?.password}
      />
      <PasswordField
        id="acct-set-confirm"
        name="confirmPassword"
        label="Confirm new password"
        autoComplete="new-password"
        defaultValue={draft.confirmPassword}
        error={state.fieldErrors?.confirmPassword}
      />
      <div className="au-form-actions">
        <SubmitButton label="Set password" pendingLabel="Saving…" className="au-submit-inline" />
      </div>
    </form>
  )
}

export function UsernameForm({ currentUsername }: { currentUsername: string }) {
  const [state, formAction] = useActionState(updateUsernameAction, IDLE_AUTH_STATE)
  const { refreshUser } = useAuth()
  const { draft, remember } = useFormDraft()

  useEffect(() => {
    if (state.status === 'success') void refreshUser()
  }, [state, refreshUser])

  return (
    <form action={formAction} className="au-form au-form-compact" noValidate onSubmit={remember}>
      <FormAlert state={state} />
      <div className="au-inline-form">
        <TextField
          id="acct-username"
          name="username"
          label="Username"
          autoComplete="nickname"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={20}
          defaultValue={draft.username ?? currentUsername}
          hint="3 to 20 characters. Letters, numbers, and underscores."
          error={state.fieldErrors?.username}
        />
        <SubmitButton label="Save" pendingLabel="Saving…" className="au-submit-inline" />
      </div>
    </form>
  )
}
