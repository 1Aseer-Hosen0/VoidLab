import type { ReactNode } from 'react'
import { CardBack } from './playing-card'

/** Felt table that fills the space it is given. Every card game lays its zones out inside it. */
export function CardTable({ label, arcs = [], children, className = '' }: { label: string; arcs?: string[]; children: ReactNode; className?: string }) {
  return (
    <section className={`cut ctable ${className}`} aria-label={label}>
      <div className="in">
        {arcs.length > 0 && (
          <svg className="ctable-arcs" viewBox="0 0 800 420" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
            <defs>
              <path id="ct-a1" d="M90 150Q400 300 710 150" />
              <path id="ct-a2" d="M150 205Q400 330 650 205" />
            </defs>
            {arcs.slice(0, 2).map((t, i) => (
              <text key={t} textAnchor="middle" style={i ? { fontSize: 18 } : undefined}>
                <textPath href={`#ct-a${i + 1}`} startOffset="50%">
                  {t}
                </textPath>
              </text>
            ))}
          </svg>
        )}
        {children}
      </div>
    </section>
  )
}

/** The dealing shoe. Cards animate in from here. */
export function CardShoe({ note }: { note: string }) {
  return (
    <div className="cshoe">
      <small>{note}</small>
      <span className="cshoe-deck" aria-hidden="true">
        <CardBack />
        <CardBack />
        <CardBack />
      </span>
    </div>
  )
}
