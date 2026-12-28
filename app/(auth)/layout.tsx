import type { Metadata } from 'next'
import Link from 'next/link'
import { Icon, IconSprite } from '@/components/shared/icons'
import './auth.css'

export const metadata: Metadata = {
  title: 'Account | VoidLab',
  description: 'Sign in or create a VoidLab account to keep your stats and progress across devices.',
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="au">
      <IconSprite />
      <header className="au-rail">
        <Link className="au-logo" href="/" aria-label="VoidLab home">
          <img src="/logo/voidlab-wordmark.png" alt="VoidLab" width={400} height={51} />
        </Link>
        <Link className="au-back" href="/">
          <Icon name="arrow-left" />
          <span className="au-back-full">Back to VoidLab</span>
          <span className="au-back-short">Back</span>
        </Link>
      </header>
      <main className="au-main">{children}</main>
    </div>
  )
}
