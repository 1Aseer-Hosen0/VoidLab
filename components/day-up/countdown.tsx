'use client'

import { useEffect, useState } from 'react'

const pad = (n: number) => String(n).padStart(2, '0')

export function formatRemaining(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000)) % 86_400
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`
}

/** Ticking countdown to the next local midnight. Renders placeholders until mounted to avoid hydration drift. */
export function Countdown({ className }: { className?: string }) {
  const [text, setText] = useState('--:--:--')

  useEffect(() => {
    const tick = () => {
      const now = new Date()
      const midnight = new Date(now)
      midnight.setHours(24, 0, 0, 0)
      setText(formatRemaining(midnight.getTime() - now.getTime()))
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  return (
    <span className={className} role="timer" aria-live="off">
      {text}
    </span>
  )
}
