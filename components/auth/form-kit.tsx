'use client'

import { useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import type { AuthActionState } from '@/lib/auth/types'
import { getPasswordStrength } from '@/lib/auth/validation'
import { Icon } from '@/components/shared/icons'

export function FormAlert({
  state,
  initialError,
}: {
  state: AuthActionState | null | undefined
  initialError?: string | null
}) {
  let tone: 'bad' | 'ok' | null = null
  let message: string | null = null

  if (state && state.status !== 'idle' && state.message) {
    const errorKeys = Object.keys(state.fieldErrors ?? {})
    const formLevelOnly = errorKeys.length === 0 || errorKeys.every((key) => key === 'form')
    if (state.status === 'success') {
      tone = 'ok'
      message = state.message
    } else if (formLevelOnly) {
      tone = 'bad'
      message = state.message
    }
  } else if (initialError) {
    tone = 'bad'
    message = initialError
  }

  if (!tone || !message) return null
  return (
    <p className={`au-alert ${tone}`} role={tone === 'bad' ? 'alert' : 'status'}>
      {message}
    </p>
  )
}

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'name' | 'type'> & {
  id: string
  name: string
  label: string
  type?: string
  error?: string
  hint?: string
}

function describedBy(id: string, error?: string, hint?: string, extra?: string): string | undefined {
  const ids = [extra, hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean)
  return ids.length > 0 ? ids.join(' ') : undefined
}

export function TextField({ id, name, label, type = 'text', error, hint, className, ...rest }: FieldProps) {
  const described = describedBy(id, error, hint)
  return (
    <div className="au-field">
      <div className="au-labelrow">
        <label htmlFor={id}>{label}</label>
      </div>
      <div className="au-control">
        <input
          id={id}
          name={name}
          type={type}
          className={className}
          aria-invalid={error ? true : undefined}
          aria-describedby={described}
          {...rest}
        />
      </div>
      {hint && (
        <p className="au-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="au-err" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  )
}

export function PasswordField({
  id,
  name,
  label,
  error,
  hint,
  meter = false,
  labelAction,
  onChange,
  defaultValue,
  ...rest
}: FieldProps & { meter?: boolean; labelAction?: ReactNode }) {
  const [visible, setVisible] = useState(false)
  const [value, setValue] = useState(typeof defaultValue === 'string' ? defaultValue : '')
  const strength = meter ? getPasswordStrength(value) : null
  const meterId = meter ? `${id}-meter` : undefined
  const reqsId = meter ? `${id}-reqs` : undefined
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const described = describedBy(id, error, hint, meter ? `${reqsId} ${meterId}` : undefined)

  return (
    <div className="au-field">
      <div className="au-labelrow">
        <label htmlFor={id}>{label}</label>
        {labelAction}
      </div>
      <div className="au-control has-trail">
        <input
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          aria-invalid={error ? true : undefined}
          aria-describedby={described}
          {...rest}
          {...(meter
            ? {
                value,
                onChange: (event) => {
                  setValue(event.target.value)
                  onChange?.(event)
                },
              }
            : { defaultValue, onChange })}
        />
        <button
          type="button"
          className="au-eye"
          aria-controls={id}
          aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          aria-pressed={visible}
          onClick={() => setVisible((v) => !v)}
        >
          <Icon name={visible ? 'eye-off' : 'eye'} />
        </button>
      </div>
      {strength && (
        <div className="au-meter-wrap">
          <div
            className="au-meter"
            id={meterId}
            data-score={strength.score}
            role="meter"
            aria-label={`${label} strength`}
            aria-valuemin={0}
            aria-valuemax={4}
            aria-valuenow={strength.score}
            aria-valuetext={strength.label}
          >
            <div className="au-meter-head">
              <span className="au-meter-bars" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </span>
              <span className="au-meter-label" aria-hidden="true">
                {strength.label}
              </span>
            </div>
          </div>
          <ul className="au-meter-reqs" id={reqsId}>
            <li className={strength.checks.length ? 'ok' : undefined}>
              8+ characters
              <span className="sr">{strength.checks.length ? ' (met)' : ' (not met yet)'}</span>
            </li>
            <li className={strength.checks.letter ? 'ok' : undefined}>
              One letter
              <span className="sr">{strength.checks.letter ? ' (met)' : ' (not met yet)'}</span>
            </li>
            <li className={strength.checks.number ? 'ok' : undefined}>
              One number
              <span className="sr">{strength.checks.number ? ' (met)' : ' (not met yet)'}</span>
            </li>
          </ul>
        </div>
      )}
      {hint && (
        <p className="au-hint" id={hintId}>
          {hint}
        </p>
      )}
      {error && (
        <p className="au-err" id={errorId}>
          {error}
        </p>
      )}
    </div>
  )
}

export function SubmitButton({
  label,
  pendingLabel,
  disabled,
  className = '',
}: {
  label: string
  pendingLabel?: string
  disabled?: boolean
  className?: string
}) {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      className={`btn pri au-submit ${className}`.trim()}
      disabled={pending || disabled}
      aria-disabled={pending || disabled || undefined}
    >
      {pending ? (pendingLabel ?? 'Please wait…') : label}
    </button>
  )
}
