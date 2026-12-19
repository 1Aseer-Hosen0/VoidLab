export type Suit = 'S' | 'H' | 'D' | 'C'
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K'

export interface Card {
  r: Rank
  s: Suit
  id: number
}

export const RANKS: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
export const SUITS: Suit[] = ['S', 'H', 'D', 'C']

export const RANK_NAMES: Record<Rank, string> = {
  A: 'Ace', '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9', '10': '10',
  J: 'Jack', Q: 'Queen', K: 'King',
}
export const SUIT_NAMES: Record<Suit, string> = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' }

export const isRed = (s: Suit) => s === 'H' || s === 'D'
export const cardName = (c: Pick<Card, 'r' | 's'>) => `${RANK_NAMES[c.r]} of ${SUIT_NAMES[c.s]}`

export const CARD_BACK = '/cards/back.svg'
export const cardImage = (c: Pick<Card, 'r' | 's'>) => `/cards/${c.r}${c.s}.svg`
export const ALL_CARD_IMAGES = [...SUITS.flatMap((s) => RANKS.map((r) => cardImage({ r, s }))), CARD_BACK]

/** Seeded PRNG (mulberry32). Returns the next float in [0, 1) and the advanced seed. */
export function nextRandom(seed: number): [number, number] {
  const a = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(a ^ (a >>> 15), 1 | a)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, a]
}

/** Builds `decks` standard 52-card decks, shuffled with Fisher-Yates. Card ids stay unique across reshuffles via `gen`. */
export function buildShoe(decks: number, seed: number, gen: number): [Card[], number] {
  const cards: Omit<Card, 'id'>[] = []
  for (let d = 0; d < decks; d++) for (const s of SUITS) for (const r of RANKS) cards.push({ r, s })
  let x = seed
  for (let i = cards.length - 1; i > 0; i--) {
    let r: number
    ;[r, x] = nextRandom(x)
    const j = (r * (i + 1)) | 0
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return [cards.map((c, i) => ({ ...c, id: gen * 1000 + i })), x]
}
