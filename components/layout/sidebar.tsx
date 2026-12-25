import Link from 'next/link'
import { Icon, type IconName } from '@/components/shared/icons'

export type PlatformSection = 'void' | 'day-up' | 'lab' | 'stats'

const links: { id: PlatformSection; label: string; href: string; icon: IconName }[] = [
  { id: 'void', label: 'Void', href: '/', icon: 'void' },
  { id: 'day-up', label: 'Day Up', href: '/day-up', icon: 'sun' },
  { id: 'lab', label: 'Lab', href: '/lab', icon: 'grid' },
  { id: 'stats', label: 'Stats', href: '/stats', icon: 'chart' },
]

const soon: { label: string; icon: IconName }[] = [
  { label: 'Settings', icon: 'set' },
]

export function Sidebar({ active, inert }: { active: PlatformSection; inert?: boolean }) {
  return (
    <aside className="nav" inert={inert || undefined}>
      <Link className="logo" href="/">
        <img src="/logo/voidlab-wordmark.png" alt="VoidLab" width={400} height={51} />
      </Link>
      <nav aria-label="Main">
        <ul>
          {links.map((l) => (
            <li key={l.id}>
              <Link href={l.href} aria-label={l.label} aria-current={active === l.id ? 'page' : undefined}>
                <Icon name={l.icon} />
                <span>{l.label}</span>
              </Link>
            </li>
          ))}
          {soon.map((s) => (
            <li key={s.label}>
              <span className="off" aria-disabled="true">
                <Icon name={s.icon} />
                <span>{s.label}</span>
                <small>Soon</small>
              </span>
            </li>
          ))}
        </ul>
      </nav>
      <p className="tip">
        Press <kbd>/</kbd> to search
      </p>
    </aside>
  )
}
