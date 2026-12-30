'use client'

import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@/components/auth/auth-provider'
import { Icon } from '@/components/shared/icons'
import { deleteAccountAction } from '@/lib/auth/actions'
import { purgeDeletedAccountData } from '@/lib/stats/store'

const FALLBACK_ERROR = 'Could not delete your account right now. Try again in a moment.'

export function DeleteAccountBox() {
  const { user, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      // Safer default than the destructive button: focus lands on "Keep my account".
      cancelRef.current?.focus()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  useEffect(() => {
    // Disabling the focused confirm button during the request can drop focus;
    // keep focus in the dialog while pending, then return it to the retry
    // action once an error is shown.
    if (busy) dialogRef.current?.focus()
    else if (error) confirmRef.current?.focus()
  }, [error, busy])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      const dialog = dialogRef.current
      if (!dialog) return
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0)
      if (focusables.length === 0) {
        event.preventDefault()
        dialog.focus()
        return
      }
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement
      if (!active || active === dialog || !dialog.contains(active)) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
      } else if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }
    // Capture on the document so Tab stays trapped even if focus momentarily
    // lands on the dialog container while the request disables its buttons.
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [open])

  const close = () => {
    if (busy) return
    setError('')
    setOpen(false)
  }

  const openDialog = () => {
    if (!user) return
    setError('')
    setOpen(true)
  }

  const handleDelete = async () => {
    if (busy || !user) return
    const userId = user.id
    setBusy(true)
    setError('')
    try {
      const result = await deleteAccountAction()
      if (!result.ok) {
        setError(result.message || FALLBACK_ERROR)
        return
      }
      purgeDeletedAccountData(userId)
      // Clears the account cache, the browser session, and returns the visitor home as a guest.
      await signOut('/')
      setOpen(false)
    } catch {
      setError('Could not reach the server. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <section className="cut acct-card acct-danger" aria-labelledby="acct-delete-title">
        <div className="in">
          <div className="acct-card-head">
            <h2 id="acct-delete-title">Delete account</h2>
            <p>Permanently delete your account, synced stats, and leaderboard entries. This cannot be undone.</p>
          </div>
          <div className="acct-actions">
            <button type="button" className="btn acct-danger-btn" onClick={openDialog} disabled={!user}>
              Delete account
            </button>
          </div>
        </div>
      </section>

      <dialog
        ref={dialogRef}
        className="acct-dlg"
        tabIndex={-1}
        aria-labelledby="acct-delg-title"
        aria-describedby="acct-delg-desc"
        aria-busy={busy || undefined}
        onCancel={(event) => {
          event.preventDefault()
          close()
        }}
        onClose={() => {
          setOpen(false)
          if (!busy) setError('')
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) close()
        }}
      >
        <div className="cut acct-dlg-card">
          <div className="in">
            <div className="acct-dlg-head">
              <div>
                <h2 id="acct-delg-title">Delete account?</h2>
                <p className="acct-dlg-lead" id="acct-delg-desc">
                  This permanently deletes your account and everything tied to it. It cannot be undone.
                </p>
              </div>
              <button
                type="button"
                className="acct-dlg-x"
                aria-label="Close delete account dialog"
                onClick={close}
                disabled={busy}
              >
                <Icon name="x" />
              </button>
            </div>

            <ul className="acct-del-list" aria-label="Deleted with your account">
              <li>Email, profile, and username</li>
              <li>Synced rounds, stats, and achievements</li>
              <li>Leaderboard entries and account settings</li>
              <li>Local rounds saved for this account on this device</li>
            </ul>

            <p className="acct-dlg-note">
              Guest progress recorded before signing in, and guest sessions not linked to an account, stay on this device.
            </p>

            {error && (
              <p className="au-alert bad" role="alert">
                {error}
              </p>
            )}

            <div className="acct-dlg-actions">
              <button ref={cancelRef} type="button" className="btn" onClick={close} disabled={busy}>
                Keep my account
              </button>
              <button
                ref={confirmRef}
                type="button"
                className="btn bad"
                onClick={handleDelete}
                disabled={busy || !user}
              >
                {busy ? 'Deleting account…' : 'Delete account permanently'}
              </button>
            </div>
          </div>
        </div>
      </dialog>
    </>
  )
}
