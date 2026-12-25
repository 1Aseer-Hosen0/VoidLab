import type { Metadata } from 'next'
import { StatsView } from '@/components/stats/stats-view'
import '../platform.css'
import './stats.css'

export const metadata: Metadata = {
  title: 'Stats | VoidLab',
  description: 'Comprehensive statistics across every VoidLab game: streaks, win rates, guess distributions, best times, records, and saved runs.',
}

export default function StatsPage() {
  return <StatsView />
}
