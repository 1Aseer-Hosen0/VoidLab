import Link from 'next/link'
import type { ReactNode } from 'react'

export function GameHeader({ actions }: { actions?: ReactNode }) {
  const back = (
    <Link className="back" href="/#library">
      <span>All games</span>
    </Link>
  )
  return (
    <header className="top">
      <Link href="/" aria-label="VoidLab home">
        <img src="/logo/voidlab-wordmark.png" alt="VoidLab" width={400} height={51} />
      </Link>
      {actions ? (
        <div className="hb">
          {actions}
          {back}
        </div>
      ) : (
        back
      )}
    </header>
  )
}
