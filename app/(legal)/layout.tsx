import type { Metadata } from 'next'
import '../platform.css'
import './legal.css'

export const metadata: Metadata = {
  title: { default: 'Legal | VoidLab', template: '%s | VoidLab' },
  description: 'VoidLab’s Terms & Conditions and Privacy Policy.',
}

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return children
}
