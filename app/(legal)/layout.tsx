import type { Metadata } from 'next'
import Link from 'next/link'
import { Icon, IconSprite } from '@/components/shared/icons'
import { BackToTop } from '@/components/legal/back-to-top'
import './legal.css'

export const metadata: Metadata = {
  title: { default: 'Legal | VoidLab', template: '%s | VoidLab' },
  description: 'VoidLab’s Terms & Conditions and Privacy Policy.',
}

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="lg">
      <IconSprite />
      <header className="lg-rail">
        <Link className="lg-logo" href="/" aria-label="VoidLab home" prefetch={false}>
          <img src="/logo/voidlab-wordmark.png" alt="VoidLab" width={400} height={51} />
        </Link>
        <div className="lg-rail-foot">
          <nav className="lg-rail-links" aria-label="Legal pages">
            <Link href="/terms">Terms &amp; Conditions</Link>
            <Link href="/privacy">Privacy Policy</Link>
          </nav>
          <Link className="lg-back" href="/" prefetch={false}>
            <Icon name="arrow-left" />
            <span className="lg-back-full">Back to VoidLab</span>
            <span className="lg-back-short">Back</span>
          </Link>
        </div>
      </header>
      <main className="lg-main" id="legal-main">
        {children}
        <footer className="lg-foot">
          <p>© 2026 VoidLab</p>
          <nav aria-label="Legal">
            <Link href="/terms">Terms &amp; Conditions</Link>
            <Link href="/privacy">Privacy Policy</Link>
          </nav>
          <BackToTop />
        </footer>
      </main>
    </div>
  )
}
