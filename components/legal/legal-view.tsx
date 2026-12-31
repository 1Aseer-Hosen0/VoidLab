'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { PlatformShell } from '@/components/layout/platform-shell'
import { BackToTop } from './back-to-top'

interface LegalViewProps {
  active: 'terms' | 'privacy'
  children: ReactNode
}

export function LegalView({ active, children }: LegalViewProps) {
  return (
    <PlatformShell active={active} shellClass="shell-legal">
      {() => (
        <div className="lg">
          <article className="lg-doc">{children}</article>
          <footer className="lg-foot">
            <p>© 2026 VoidLab</p>
            <nav aria-label="Legal">
              <Link href="/terms">Terms &amp; Conditions</Link>
              <Link href="/privacy">Privacy Policy</Link>
            </nav>
            <BackToTop />
          </footer>
        </div>
      )}
    </PlatformShell>
  )
}
