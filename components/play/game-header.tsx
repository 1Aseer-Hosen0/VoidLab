import Link from 'next/link'

export function GameHeader() {
  return (
    <header className="top">
      <Link href="/" aria-label="VoidLab home">
        <img src="/logo/voidlab-wordmark.png" alt="VoidLab" width={400} height={51} />
      </Link>
      <Link className="back" href="/#library">
        All games
      </Link>
    </header>
  )
}
