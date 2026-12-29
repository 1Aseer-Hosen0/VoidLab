export type AuthStatus = 'loading' | 'guest' | 'authenticated'

export interface AuthUser {
  id: string
  email: string | null
  username: string
  emailVerified: boolean
  /** False for OAuth-only accounts that have no email/password identity yet. */
  hasPassword: boolean
  /** True when the profile row could not be loaded (e.g. offline); username is a fallback. */
  profileMissing?: boolean
  createdAt?: string | null
}

export type AuthField = 'email' | 'username' | 'password' | 'confirmPassword' | 'currentPassword' | 'form'

export interface AuthActionState {
  status: 'idle' | 'error' | 'success'
  message?: string
  fieldErrors?: Partial<Record<AuthField, string>>
}

export const IDLE_AUTH_STATE: AuthActionState = { status: 'idle' }
