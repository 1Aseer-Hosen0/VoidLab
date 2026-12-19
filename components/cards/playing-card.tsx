import type { CSSProperties } from 'react'
import { CARD_BACK, cardImage, cardName, type Card } from '@/games/engines/cards/deck'

export interface PlayingCardProps {
  card: Card
  faceDown?: boolean
  /** Animate the card sliding in from the shoe when it mounts. */
  deal?: boolean
  /** Seconds to wait before the deal animation starts. */
  delay?: number
  className?: string
}

/** A slight, stable tilt per card so a hand looks placed by a dealer, not laid on a grid. */
const tiltFor = (id: number) => (((id * 2654435761) >>> 0) % 7) * 0.5 - 1.5

export function PlayingCard({ card, faceDown = false, deal = true, delay = 0, className = '' }: PlayingCardProps) {
  const style = { '--d': `${delay}s`, '--tilt': `${tiltFor(card.id)}deg` } as CSSProperties
  return (
    <div
      className={`pcard${faceDown ? ' down' : ''}${deal ? ' deal' : ''} ${className}`}
      style={style}
      role="img"
      aria-label={faceDown ? 'Face-down card' : cardName(card)}
    >
      <div className="pcard-in">
        <img className="pcard-face" src={cardImage(card)} alt="" draggable={false} decoding="async" />
        <img className="pcard-back" src={CARD_BACK} alt="" draggable={false} decoding="async" />
      </div>
    </div>
  )
}

export function CardBack({ className = '' }: { className?: string }) {
  return <img className={`pcard-back-static ${className}`} src={CARD_BACK} alt="" draggable={false} />
}
