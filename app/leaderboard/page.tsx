import type { Metadata } from 'next'
import { LeaderboardView } from '@/components/leaderboard/leaderboard-view'
import '../platform.css'
import './leaderboard.css'

export const metadata: Metadata = {
  title: 'Leaderboard | VoidLab',
  description: 'Global top 50 leaderboards for every VoidLab game, with each player’s place and percentile.',
}

export default function LeaderboardPage() {
  return <LeaderboardView />
}
