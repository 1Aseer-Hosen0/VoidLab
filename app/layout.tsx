import type { Metadata, Viewport } from 'next'
import { Chakra_Petch } from 'next/font/google'
import { AuthProvider } from '@/components/auth/auth-provider'
import { StatsRuntime } from '@/components/stats/stats-runtime'
import './globals.css'

const chakra = Chakra_Petch({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: 'normal',
  display: 'swap',
  variable: '--font-chakra',
})

const chakraDisplay = Chakra_Petch({
  subsets: ['latin'],
  weight: '700',
  style: 'italic',
  display: 'swap',
  variable: '--font-chakra-display',
})

export const metadata: Metadata = {
  title: 'VoidLab: pick a game and start playing',
  description: 'One platform. Countless ways to play. Pick a length and VoidLab opens a single-player game that fits. No account, no setup.',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  colorScheme: 'dark',
  themeColor: '#0B0E0B',
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={`${chakra.variable} ${chakraDisplay.variable} bg-background`}>
      <body>
        <AuthProvider>
          <StatsRuntime />
          {children}
        </AuthProvider>
      </body>
    </html>
  )
}
