import type { Metadata } from 'next'
import { SettingsView } from '@/components/settings/settings-view'
import '../platform.css'
import '../(auth)/auth.css'
import './settings.css'

export const metadata: Metadata = {
  title: 'Settings | VoidLab',
  description: 'Manage your VoidLab account, display, sound, gameplay, privacy, saved data and keyboard shortcuts.',
}

export default function SettingsPage() {
  return <SettingsView />
}
