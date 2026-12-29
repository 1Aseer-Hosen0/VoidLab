'use client'

import type { RefObject } from 'react'
import { Icon } from '@/components/shared/icons'

export const SETTINGS_SECTIONS = [
  ['account', 'Account'],
  ['display', 'Display'],
  ['feel', 'Sound and feel'],
  ['games', 'Gameplay'],
  ['privacy', 'Privacy'],
  ['data', 'Your data'],
  ['keys', 'Shortcuts'],
  ['about', 'About'],
] as const

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number][0]

interface SettingsNavProps {
  active: SettingsSectionId
  open: boolean
  onClose: () => void
  closeRef: RefObject<HTMLButtonElement | null>
}

/**
 * Right-hand section menu. Lives in the profile panel's slot (`.me`) so the
 * desktop layout keeps its three columns and small screens reuse the drawer.
 */
export function SettingsNav({ active, open, onClose, closeRef }: SettingsNavProps) {
  return (
    <aside className={`me stg-nav${open ? ' open' : ''}`} id="me" aria-label="Settings menu">
      <button ref={closeRef} className="x" type="button" aria-label="Close settings menu" onClick={onClose}>
        <Icon name="x" />
      </button>
      <div className="stg-nav-head">
        <h3>On this page</h3>
        <p className="note">Jump to a section.</p>
      </div>
      <nav aria-label="Settings sections">
        <ul className="stg-nav-list">
          {SETTINGS_SECTIONS.map(([id, label]) => (
            <li key={id}>
              <a
                href={`#${id}`}
                className={active === id ? 'on' : undefined}
                aria-current={active === id ? 'location' : undefined}
                onClick={onClose}
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  )
}
