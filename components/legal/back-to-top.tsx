'use client'

import type { MouseEvent } from 'react'

/**
 * Legal documents scroll inside the platform shell's content region rather
 * than the window, so an anchor link cannot reach the top. Scroll the region
 * directly and move focus to the heading for keyboard and screen-reader users.
 */
export function BackToTop() {
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    const scroller = event.currentTarget.closest<HTMLElement>('.scroll')
    if (!scroller) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    scroller.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
    document.getElementById('legal-title')?.focus({ preventScroll: true })
  }

  return (
    <button type="button" className="lg-top" onClick={handleClick}>
      Back to top
    </button>
  )
}
