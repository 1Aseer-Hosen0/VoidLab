import type { Ref } from 'react'
import { Icon } from '@/components/shared/icons'

interface ProfilePanelProps {
  open: boolean
  onClose: () => void
  closeRef: Ref<HTMLButtonElement>
}

export function ProfilePanel({ open, onClose, closeRef }: ProfilePanelProps) {
  return (
    <aside className={`me${open ? ' open' : ''}`} id="me" aria-label="Your profile">
      <button ref={closeRef} className="x" type="button" aria-label="Close profile" onClick={onClose}>
        <Icon name="x" />
      </button>
      <div className="who">
        <div className="cut avatar" aria-hidden="true">
          <span className="in">G</span>
        </div>
        <div>
          <b>Guest player</b>
          <small>No account needed</small>
        </div>
      </div>
      <section>
        <h3>Your stats</h3>
        <p className="note">No stats yet. Pick a game from the library to start playing.</p>
      </section>
    </aside>
  )
}
