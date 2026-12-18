'use client'

import { useEffect, useState, type Ref } from 'react'
import { Icon } from '@/components/shared/icons'

const personalBests = [
  { name: 'Tile Merge', value: '8,192' },
  { name: 'Serpent', value: '214' },
  { name: 'Sudoku, hard', value: '4:12' },
  { name: 'Breaker', value: '12,450' },
]

const allTime = [
  { value: '148', label: 'Games played' },
  { value: '62%', label: 'Win rate' },
  { value: '11', label: 'Best streak' },
  { value: '34h', label: 'Time played' },
]

function WeekStrip() {
  const [days, setDays] = useState<string[] | null>(null)
  useEffect(() => {
    const d = new Date()
    setDays(
      [6, 5, 4, 3, 2, 1, 0].map((n) => {
        const t = new Date(d)
        t.setDate(d.getDate() - n)
        return 'SMTWTFS'[t.getDay()]
      }),
    )
  }, [])
  return (
    <div className="week">
      {days?.map((letter, idx) => (
        <i key={idx} className={idx === 6 ? 'now' : 'on'}>
          {letter}
        </i>
      ))}
    </div>
  )
}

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
        <div className="cut avatar">
          <span className="in">P4</span>
        </div>
        <div>
          <b>Guest player</b>
          <small>Level 12</small>
        </div>
      </div>
      <div className="xp">
        <div>
          <span>2,340 XP</span>
          <span>660 to level 13</span>
        </div>
        <div className="prog">
          <i style={{ width: '78%' }} />
        </div>
      </div>
      <section>
        <h3>Streak</h3>
        <p className="big">
          <b>7</b>days in a row
        </p>
        <WeekStrip />
      </section>
      <section>
        <h3>All time</h3>
        <div className="stats">
          {allTime.map((s) => (
            <div key={s.label}>
              <b>{s.value}</b>
              <small>{s.label}</small>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h3>Personal bests</h3>
        <ul className="best">
          {personalBests.map((p) => (
            <li key={p.name}>
              <span>{p.name}</span>
              <b>{p.value}</b>
            </li>
          ))}
        </ul>
      </section>
      <p className="note">Progress saves to this device. No account needed.</p>
    </aside>
  )
}
