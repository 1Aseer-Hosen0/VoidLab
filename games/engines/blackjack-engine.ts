import { buildShoe, type Card, type Rank } from './cards/deck'

export const MIN_BET = 10
export const MAX_BET = 500
export const START_BANK = 1000
const DECKS = 6
const CUT = 0.75

export type Phase = 'bet' | 'insure' | 'player' | 'dealer' | 'done'
export type HandResult = 'blackjack' | 'win' | 'push' | 'lose' | 'bust'

export interface Hand {
  cards: Card[]
  bet: number
  done: boolean
  split: boolean
  doubled: boolean
  aces?: boolean
  result?: HandResult
  pay?: number
}

export interface Table {
  shoe: Card[]
  seed: number
  gen: number
  pos: number
  bank: number
  phase: Phase
  hands: Hand[]
  dealer: Card[]
  active: number
  ins: number
  reveal: boolean
  reshuffle: boolean
  last: number
  net: number
}

export interface Options {
  hit: boolean
  stand: boolean
  double: boolean
  split: boolean
}

export const points = (r: Rank) => (r === 'A' ? 11 : r === '10' || r === 'J' || r === 'Q' || r === 'K' ? 10 : +r)

export function total(cards: Card[]) {
  let t = 0
  let aces = 0
  for (const c of cards) {
    t += points(c.r)
    if (c.r === 'A') aces++
  }
  while (t > 21 && aces) {
    t -= 10
    aces--
  }
  return { t, soft: aces > 0 }
}

export const isBlackjack = (cards: Card[]) => cards.length === 2 && total(cards).t === 21
export const isNatural = (h: Hand) => !h.split && isBlackjack(h.cards)

export function newTable(seed: number, bank = START_BANK): Table {
  const [shoe, s] = buildShoe(DECKS, seed, 0)
  return { shoe, seed: s, gen: 0, pos: 0, bank, phase: 'bet', hands: [], dealer: [], active: 0, ins: 0, reveal: false, reshuffle: false, last: 0, net: 0 }
}

const clone = (s: Table): Table => ({ ...s, hands: s.hands.map((h) => ({ ...h, cards: [...h.cards] })), dealer: [...s.dealer] })

function reshuffle(s: Table) {
  ;[s.shoe, s.seed] = buildShoe(DECKS, s.seed, s.gen + 1)
  s.gen++
  s.pos = 0
}

function draw(s: Table) {
  if (s.pos >= s.shoe.length) reshuffle(s)
  return s.shoe[s.pos++]
}

export const cutReached = (s: Table) => s.pos >= s.shoe.length * CUT
export const cardsLeft = (s: Table) => s.shoe.length - s.pos
export const canBet = (s: Table) => s.phase === 'bet' || s.phase === 'done'

export function deal(st: Table, bet: number): Table {
  if (!canBet(st) || bet < MIN_BET || bet > MAX_BET || bet > st.bank || bet % 10) return st
  const s = clone(st)
  s.reshuffle = false
  if (cutReached(s)) {
    reshuffle(s)
    s.reshuffle = true
  }
  s.bank -= bet
  s.last = bet
  s.ins = 0
  s.reveal = false
  s.net = 0
  s.active = 0
  const p = [draw(s)]
  const d = [draw(s)]
  p.push(draw(s))
  d.push(draw(s))
  s.hands = [{ cards: p, bet, done: false, split: false, doubled: false }]
  s.dealer = d
  if (d[0].r === 'A') {
    s.phase = 'insure'
    return s
  }
  return peek(s)
}

/** The dealer checks for blackjack, then a player blackjack is paid at once. */
function peek(s: Table): Table {
  if (isBlackjack(s.dealer) || isNatural(s.hands[0])) return settle(s)
  s.phase = 'player'
  return s
}

export function insurance(st: Table, take: boolean): Table {
  if (st.phase !== 'insure') return st
  const s = clone(st)
  const cost = s.hands[0].bet / 2
  if (take && s.bank >= cost) {
    s.bank -= cost
    s.ins = cost
  }
  return peek(s)
}

export function options(st: Table): Options {
  const o = { hit: false, stand: false, double: false, split: false }
  if (st.phase !== 'player') return o
  const h = st.hands[st.active]
  const two = h.cards.length === 2
  o.hit = o.stand = true
  o.double = two && st.bank >= h.bet
  o.split = two && points(h.cards[0].r) === points(h.cards[1].r) && st.hands.length < 4 && st.bank >= h.bet
  return o
}

/** Moves to the next hand, dealing a split hand its second card when its turn comes. */
function advance(s: Table): Table {
  while (s.active < s.hands.length) {
    const h = s.hands[s.active]
    if (h.cards.length === 1) {
      h.cards.push(draw(s))
      if (total(h.cards).t === 21 || h.aces) h.done = true
    }
    if (!h.done) return s
    s.active++
  }
  if (s.hands.every((h) => total(h.cards).t > 21)) return settle(s)
  s.phase = 'dealer'
  return s
}

function act(st: Table, name: keyof Options, fn: (s: Table, h: Hand) => void): Table {
  if (!options(st)[name]) return st
  const s = clone(st)
  fn(s, s.hands[s.active])
  return s
}

export const hit = (st: Table) =>
  act(st, 'hit', (s, h) => {
    h.cards.push(draw(s))
    if (total(h.cards).t >= 21) h.done = true
    advance(s)
  })

export const stand = (st: Table) =>
  act(st, 'stand', (s, h) => {
    h.done = true
    advance(s)
  })

export const double = (st: Table) =>
  act(st, 'double', (s, h) => {
    s.bank -= h.bet
    h.bet *= 2
    h.doubled = true
    h.cards.push(draw(s))
    h.done = true
    advance(s)
  })

export const split = (st: Table) =>
  act(st, 'split', (s, h) => {
    const [a, b] = h.cards
    const aces = a.r === 'A'
    s.bank -= h.bet
    s.hands.splice(s.active + 1, 0, { cards: [b], bet: h.bet, done: false, split: true, doubled: false, aces })
    h.cards = [a]
    h.split = true
    h.aces = aces
    h.cards.push(draw(s))
    if (total(h.cards).t === 21 || aces) h.done = true
    advance(s)
  })

export const revealHole = (st: Table): Table => ({ ...st, reveal: true })

/** Draws one card if the dealer must, otherwise settles. The dealer stands on all 17s. */
export function dealerStep(st: Table): { state: Table; drew: boolean } {
  if (st.phase !== 'dealer') return { state: st, drew: false }
  const s = clone(st)
  s.reveal = true
  if (total(s.dealer).t < 17) {
    s.dealer.push(draw(s))
    return { state: s, drew: true }
  }
  return { state: settle(s), drew: false }
}

function settle(s: Table): Table {
  s.reveal = true
  s.phase = 'done'
  const d = total(s.dealer).t
  const dealerBJ = isBlackjack(s.dealer)
  let pay = 0
  let staked = s.ins
  for (const h of s.hands) {
    const t = total(h.cards).t
    staked += h.bet
    let r: HandResult
    let p: number
    if (t > 21) [r, p] = ['bust', 0]
    else if (isNatural(h)) [r, p] = dealerBJ ? ['push', h.bet] : ['blackjack', h.bet * 2.5]
    else if (dealerBJ) [r, p] = ['lose', 0]
    else if (d > 21 || t > d) [r, p] = ['win', h.bet * 2]
    else if (t === d) [r, p] = ['push', h.bet]
    else [r, p] = ['lose', 0]
    h.result = r
    h.pay = p
    pay += p
  }
  if (s.ins && dealerBJ) pay += s.ins * 3
  s.bank += pay
  s.net = pay - staked
  return s
}

export function handLabel(h: Hand) {
  const { t, soft } = total(h.cards)
  if (isNatural(h)) return 'Blackjack'
  if (t > 21) return `Bust ${t}`
  return soft && t < 21 ? `Soft ${t}` : String(t)
}
