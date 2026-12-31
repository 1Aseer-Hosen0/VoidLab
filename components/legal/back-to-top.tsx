'use client'

/**
 * Legal documents scroll inside their own main region rather than the window,
 * so an anchor link cannot reach the top. Scroll the region directly and move
 * focus to the heading for keyboard and screen-reader users.
 */
export function BackToTop() {
  const handleClick = () => {
    const main = document.getElementById('legal-main')
    const title = document.getElementById('legal-title')
    if (!main) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    main.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
    title?.focus({ preventScroll: true })
  }

  return (
    <button type="button" className="lg-top" onClick={handleClick}>
      Back to top
    </button>
  )
}
