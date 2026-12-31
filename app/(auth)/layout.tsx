import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthShowcase } from '@/components/auth/auth-showcase'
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
        <AuthShowcase />
        <Link className="au-back" href="/">
          <Icon name="arrow-left" />
          <span className="au-back-full">Back to VoidLab</span>
          <span className="au-back-short">Back</span>
        </Link>
      </header>
      <main className="au-main">
        {children}
        <footer className="au-legal" aria-label="Legal">
          <Link href="/terms">Terms &amp; Conditions</Link>
          <span aria-hidden="true">·</span>
          <Link href="/privacy">Privacy Policy</Link>
        </footer>
      </main>
    </div>
  )
}
