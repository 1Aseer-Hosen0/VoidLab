import type { Card } from '@/games/engines/cards/deck'
import { PlayingCard } from './playing-card'

export interface CardHandProps {
  cards: Card[]
  /** Return true for cards that should be shown face down. */
  isFaceDown?: (card: Card, index: number) => boolean
  /** Per-card deal delays in seconds, keyed by card id. */
  delays?: ReadonlyMap<number, number>
  /** Number of empty card outlines to show when the hand is empty. */
  placeholders?: number
  label?: string
}

/** A row of overlapping cards, offset so each corner index stays readable, like a hand dealt on felt. */
export function CardHand({ cards, isFaceDown, delays, placeholders = 2, label }: CardHandProps) {
  if (!cards.length) {
    return (
      <div className="chand" role="group" aria-label={label}>
        {Array.from({ length: placeholders }, (_, i) => (
          <span key={i} className="cslot" />
        ))}
      </div>
    )
  }
  return (
    <div className="chand" role="group" aria-label={label}>
      {cards.map((c, i) => (
        <PlayingCard key={c.id} card={c} faceDown={isFaceDown?.(c, i)} delay={delays?.get(c.id) ?? 0} />
      ))}
    </div>
  )
}
