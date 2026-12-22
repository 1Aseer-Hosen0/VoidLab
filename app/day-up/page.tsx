import type { Metadata } from 'next'
import { DayUpView } from '@/components/day-up/day-up-view'
import '../platform.css'

export const metadata: Metadata = {
  title: 'Day Up | VoidLab',
  description: 'Today’s daily puzzles in one place, with a countdown to the next reset at midnight.',
}

export default function DayUpPage() {
  return <DayUpView />
}
