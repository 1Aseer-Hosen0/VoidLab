import type { Metadata } from 'next'
import { LabView } from '@/components/games/lab-view'
import '../platform.css'

export const metadata: Metadata = {
  title: 'Lab | VoidLab',
  description: 'Browse every game on VoidLab. Filter by genre or session length, or search for a game.',
}

export default function LabPage() {
  return <LabView />
}
