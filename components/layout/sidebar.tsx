import { Icon, type IconName } from '@/components/shared/icons'

export type SectionId = 'top' | 'resume' | 'library'

const links: { id: SectionId; label: string; icon: IconName }[] = [
  { id: 'top', label: 'Home', icon: 'home' },
  { id: 'resume', label: 'Continue', icon: 'play' },
  { id: 'library', label: 'Library', icon: 'grid' },
]

const soon: { label: string; icon: IconName }[] = [
  { label: 'Stats', icon: 'chart' },
  { label: 'Settings', icon: 'set' },
]

export function Sidebar({ active }: { active: SectionId }) {
  return (
    <aside className="nav">
      <a className="logo" href="#top">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo/voidlab-wordmark.png" alt="VoidLab" width={400} height={51} />
      </a>
      <nav aria-label="Main">
        <ul>
          {links.map((l) => (
            <li key={l.id}>
              <a href={`#${l.id}`} aria-label={l.label} aria-current={active === l.id ? 'page' : undefined}>
                <Icon name={l.icon} />
                <span>{l.label}</span>
              </a>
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
