'use client'

import { useEffect, useRef, useState } from 'react'
import { GameHeader } from './game-header'
import { BlackjackRules } from './blackjack-rules'
import { ShareModal } from '@/components/share/share-modal'
import type { SharePayload } from '@/components/share/share-card'
import { recordResult } from '@/lib/stats/service'
import { CardTable, CardShoe } from '@/components/cards/card-table'
import { CardHand } from '@/components/cards/card-hand'
import { CHIP_VALUES, ChipButton, ChipStack } from '@/components/cards/chips'
import { RANK_NAMES } from '@/games/engines/cards/deck'
import '@/components/cards/cards.css'
import {
  MAX_BET, MIN_BET, START_BANK, canBet, cardsLeft, cutReached, deal, dealerStep, double, handLabel, hit, insurance,
  isBlackjack, newTable, options, revealHole, split, stand, total, type Hand, type Table,
} from '@/games/engines/blackjack-engine'
import './game.css'

const KEY = 'voidlab:blackjack'
const CHIP_KEYS: Record<string, number> = { '1': 10, '2': 50, '3': 100, '4': 500 }
const RESULT_TEXT = { blackjack: 'Blackjack', win: 'Win', push: 'Push', lose: 'Lose', bust: 'Bust' } as const
const money = (n: number) => '$' + n.toLocaleString('en-US')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const prefill = (s: Table) => {
  const b = Math.min(s.last, MAX_BET, Math.floor(s.bank / 10) * 10)
  return b >= MIN_BET ? b : 0
}
const upcard = (s: Table) => RANK_NAMES[s.dealer[0].r]
const playMsg = (s: Table) =>
  s.hands.length > 1
    ? `Hand ${s.active + 1}: ${handLabel(s.hands[s.active])} against a dealer ${upcard(s)}.`
    : `You have ${handLabel(s.hands[0])} against a dealer ${upcard(s)}.`

function resultMsg(s: Table) {
  const dt = total(s.dealer).t
  const dBJ = isBlackjack(s.dealer)
  let t: string
  if (s.hands.length === 1) {
    const h = s.hands[0]
    const n = (h.pay ?? 0) - h.bet
    t = {
      blackjack: `Blackjack. You win ${money(n)}.`,
      win: dt > 21 ? `Dealer busts with ${dt}. You win ${money(n)}.` : `You win ${money(n)}. ${total(h.cards).t} beats ${dt}.`,
      push: dBJ ? 'Push. You both have blackjack.' : 'Push. Your bet comes back.',
      bust: `Bust. The dealer takes your ${money(h.bet)}.`,
      lose: dBJ ? `Dealer has blackjack. You lose ${money(h.bet)}.` : `Dealer wins with ${dt}. You lose ${money(h.bet)}.`,
    }[h.result ?? 'lose']
  } else t = `Round over. ${s.net < 0 ? 'You lose' : 'Net'} ${money(Math.abs(s.net))} across ${s.hands.length} hands.`
  if (s.ins) t += dBJ ? ` Insurance pays ${money(s.ins * 2)}.` : ` Insurance lost ${money(s.ins)}.`
  return t
}

export function BlackjackGame() {
  const [st, setSt] = useState<Table | null>(null)
  const [bet, setBet] = useState(0)
  const [busy, setBusy] = useState(false)
  const [holdHole, setHoldHole] = useState(false)
  const [peak, setPeak] = useState(0)
  const [msg, setMsg] = useState('Place your bet.')
  const [rulesOpen, setRulesOpen] = useState(false)
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null)
  const stRef = useRef<Table | null>(null)
  const betRef = useRef(0)
  const busyRef = useRef(false)
  const peakRef = useRef(0)
  const recordedRoundRef = useRef<Table | null>(null)
  const delays = useRef<Map<number, number>>(new Map())

  const commit = (s: Table) => {
    stRef.current = s
    setSt(s)
  }
  const setBetValue = (b: number) => {
    betRef.current = b
    setBet(b)
  }
  const setBusyValue = (b: boolean) => {
    busyRef.current = b
    setBusy(b)
  }
  const save = (s: Table) => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ bank: s.bank, peak: peakRef.current, last: s.last }))
    } catch {}
  }

  useEffect(() => {
    let saved: { bank?: number; peak?: number; last?: number } = {}
    try {
      saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}
    } catch {}
    const bank = Number.isFinite(saved.bank) && (saved.bank as number) >= 0 ? (saved.bank as number) : START_BANK
    const t = newTable(Date.now(), bank)
    const last = saved.last ?? 0
    t.last = last >= MIN_BET && last <= MAX_BET && last % 10 === 0 ? last : 0
    peakRef.current = Math.max(+(saved.peak ?? 0) || 0, bank)
    setPeak(peakRef.current)
    commit(t)
    const b = prefill(t)
    setBetValue(b)
    setMsg(t.bank < MIN_BET ? 'You’re out of chips.' : b ? `Place your bet. Your last bet was ${money(b)}.` : 'Place your bet.')
  }, [])

  const finishRound = (s: Table) => {
    peakRef.current = Math.max(peakRef.current, s.bank)
    setPeak(peakRef.current)
    if (recordedRoundRef.current !== s) {
      recordedRoundRef.current = s
      recordResult({
        gameId: 'blackjack',
        mode: 'free',
        outcome: s.net > 0 ? 'win' : s.net < 0 ? 'loss' : 'draw',
        details: { net: s.net, bet: s.last, bank: s.bank, hands: s.hands.length },
      })
    }
    save(s)
    setBetValue(prefill(s))
    setMsg(resultMsg(s) + (s.bank < MIN_BET ? ' You’re out of chips.' : ''))
  }

  /** The round ended without the dealer drawing: turn the hole card, then show the result. */
  const settleView = async () => {
    setBusyValue(true)
    setHoldHole(true)
    await sleep(550)
    setHoldHole(false)
    await sleep(800)
    setBusyValue(false)
    if (stRef.current) finishRound(stRef.current)
  }

  const dealerPlay = async (start: Table) => {
    setBusyValue(true)
    setHoldHole(false)
    setMsg('The dealer turns over the hole card.')
    let s = revealHole(start)
    commit(s)
    await sleep(850)
    setMsg(`Dealer has ${total(s.dealer).t}.`)
    for (;;) {
      await sleep(550)
      const r = dealerStep(s)
      s = r.state
      commit(s)
      if (!r.drew) break
      setMsg(`Dealer draws and has ${total(s.dealer).t}.`)
      await sleep(600)
    }
    setBusyValue(false)
    finishRound(s)
  }

  const after = async (s: Table) => {
    if (s.phase === 'dealer') return dealerPlay(s)
    if (s.phase === 'done') return settleView()
    setMsg(playMsg(s))
  }

  const doDeal = async () => {
    const s = stRef.current
    if (!s || busyRef.current || !canBet(s)) return
    const next = deal(s, betRef.current)
    if (next === s) return
    save(next)
    setBusyValue(true)
    setHoldHole(next.phase === 'done')
    const p = next.hands[0].cards
    const d = next.dealer
    delays.current = new Map([[p[0].id, 0], [d[0].id, 0.25], [p[1].id, 0.5], [d[1].id, 0.75]])
    commit(next)
    setMsg('Dealing.')
    await sleep(1150)
    delays.current = new Map()
    if (next.phase === 'done') return settleView()
    setBusyValue(false)
    setMsg(next.phase === 'insure' ? 'Dealer shows an Ace. Insurance?' : playMsg(next))
  }

  const play = async (fn: (s: Table) => Table) => {
    const s = stRef.current
    if (!s || busyRef.current) return
    const next = fn(s)
    if (next === s) return
    save(next)
    commit(next)
    await after(next)
  }

  const takeInsurance = async (take: boolean) => {
    const s = stRef.current
    if (!s || busyRef.current || s.phase !== 'insure') return
    const taken = take && s.bank >= s.hands[0].bet / 2
    const next = insurance(s, take)
    save(next)
    commit(next)
    if (next.phase === 'done') return settleView()
    setMsg((taken ? 'No dealer blackjack. Insurance lost. ' : 'Dealer checks. No blackjack. ') + playMsg(next))
  }

  const addChip = (v: number) => {
    const s = stRef.current
    if (!s || busyRef.current || !canBet(s)) return
    if (betRef.current + v <= Math.min(MAX_BET, s.bank)) setBetValue(betRef.current + v)
  }
  const clearBet = () => {
    const s = stRef.current
    if (!s || busyRef.current || !canBet(s)) return
    setBetValue(0)
  }
  const rebuy = () => {
    const s = stRef.current
    if (!s) return
    const next: Table = { ...s, bank: START_BANK, phase: s.phase === 'done' ? 'done' : 'bet' }
    commit(next)
    save(next)
    setBetValue(prefill(next))
    setMsg('Fresh stack. Place your bet.')
  }

  const handlers = useRef({ addChip, clearBet, doDeal, play, takeInsurance })
  handlers.current = { addChip, clearBet, doDeal, play, takeInsurance }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || busyRef.current) return
      const s = stRef.current
      if (!s || document.querySelector('dialog[open]')) return
      const h = handlers.current
      const k = e.key.length > 1 ? e.key : e.key.toLowerCase()
      const onButton = document.activeElement instanceof HTMLButtonElement
      if (canBet(s)) {
        if (CHIP_KEYS[k]) h.addChip(CHIP_KEYS[k])
        else if (k === 'Backspace') {
          e.preventDefault()
          h.clearBet()
        } else if ((k === ' ' || k === 'Enter') && !onButton) {
          e.preventDefault()
          h.doDeal()
        }
      } else if (s.phase === 'insure') {
        if (k === 'y') h.takeInsurance(true)
        else if (k === 'n') h.takeInsurance(false)
      } else if (s.phase === 'player') {
        if (k === 'h') h.play(hit)
        else if (k === 's') h.play(stand)
        else if (k === 'd') h.play(double)
        else if (k === 'p') h.play(split)
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  const openShare = () => {
    if (!st) return
    const net = st.bank - START_BANK
    const netStr = `${net > 0 ? '+' : net < 0 ? '−' : ''}${money(Math.abs(net))}`
    const roundNet = st.net
    const roundStr = `${roundNet > 0 ? '+' : roundNet < 0 ? '−' : ''}${money(Math.abs(roundNet))}`
    setSharePayload({
      slug: 'blackjack',
      gameName: 'Blackjack',
      modeLabel: broke ? 'Out of chips' : 'Table summary',
      headline: broke ? 'Out of chips' : roundNet > 0 ? `Won ${money(roundNet)}` : roundNet < 0 ? `Lost ${money(Math.abs(roundNet))}` : 'Push',
      heroValue: money(st.bank),
      heroLabel: 'Current chip balance',
      badge: st.bank >= peak && st.bank > START_BANK ? 'Peak bankroll' : undefined,
      stats: [
        { label: 'Peak chips', value: money(peak), accent: true },
        { label: 'Net vs $1k', value: netStr },
        { label: 'Last round', value: roundStr },
      ],
      text: `VoidLab Blackjack\nBalance ${money(st.bank)} (peak ${money(peak)}) · Net ${netStr} vs ${money(START_BANK)} start.`,
    })
  }

  const phase = st?.phase ?? 'bet'
  const hole = holdHole || !st?.reveal
  const bettable = !st || canBet(st)
  const broke = !!st && bettable && st.bank < MIN_BET
  const cap = st ? Math.min(MAX_BET, st.bank) : 0
  const opts = st ? options(st) : { hit: false, stand: false, double: false, split: false }
  const live = phase === 'player' || phase === 'dealer' || phase === 'insure'
  const atRisk = st ? st.hands.reduce((a, h) => a + h.bet, 0) + st.ins : 0
  const showResults = phase === 'done' && !holdHole

  let dealerTotal = ''
  if (st?.dealer.length) {
    const t = total(st.dealer).t
    dealerTotal = hole ? `Shows ${st.dealer[0].r}` : isBlackjack(st.dealer) ? 'Blackjack' : t > 21 ? `Bust ${t}` : String(t)
  }
  const shoeNote = !st ? '' : st.reshuffle ? 'New shoe shuffled' : cutReached(st) ? 'Cut card reached' : `${cardsLeft(st)} cards in the shoe`

  return (
    <div className="gp bj-page">
      <GameHeader />
      <main className="bj">
        <CardTable label="Blackjack table" arcs={['Blackjack pays 3 to 2', 'Dealer stands on 17. Insurance pays 2 to 1.']}>
          <div className="bj-grid">
            <div className="bj-bar">
              <div className="bj-hud">
                <div className="bj-stat">
                  <small>Balance</small>
                  <b>{money(st?.bank ?? 0)}</b>
                </div>
                <div className="bj-stat">
                  <small>Bet</small>
                  <b>{money(live ? atRisk : bet)}</b>
                </div>
                <div className="bj-stat">
                  <small>Peak</small>
                  <b>{money(peak)}</b>
                </div>
              </div>
              <div className="bj-bar-r">
                <button type="button" className="bj-link" onClick={() => setRulesOpen(true)}>
                  How to play
                </button>
                <CardShoe note={shoeNote} />
              </div>
            </div>

            <div className="bj-zone bj-dealer">
              <div className="bj-lbl">
                <span>Dealer</span>
                {dealerTotal && <b className="bj-tot">{dealerTotal}</b>}
              </div>
              <CardHand cards={st?.dealer ?? []} isFaceDown={(_, i) => i === 1 && hole} delays={delays.current} label="Dealer hand" />
            </div>

            <p className="bj-msg" role="status" aria-live="polite">
              {msg}
            </p>

            <div className={`bj-zone bj-player${(st?.hands.length ?? 0) > 2 ? ' many' : ''}`}>
              {st?.hands.length ? (
                st.hands.map((h, i) => (
                  <PlayerHand
                    key={i}
                    hand={h}
                    index={i}
                    active={phase === 'player' && i === st.active}
                    multi={st.hands.length > 1}
                    showResult={showResults}
                    delays={delays.current}
                  />
                ))
              ) : (
                <div className="bj-hand">
                  <CardHand cards={[]} label="Your hand" />
                  <div className="bj-spot" role="img" aria-label={`Bet ${money(bet)}`}>
                    {bet > 0 ? <ChipStack amount={bet} /> : <span>Bet</span>}
                  </div>
                </div>
              )}
            </div>

            <div className="bj-tray" inert={busy}>
              {broke ? (
                <div className="bj-row">
                  <span className="bj-note">You’re out of chips.</span>
                  <button type="button" className="btn" onClick={openShare}>
                    Share
                  </button>
                  <button type="button" className="btn pri" onClick={rebuy}>
                    Rebuy {money(START_BANK)}
                  </button>
                </div>
              ) : bettable ? (
                <div className="bj-row">
                  <div className="bj-rack" role="group" aria-label="Chips">
                    {CHIP_VALUES.map((v, i) => (
                      <ChipButton key={v} value={v} onAdd={addChip} disabled={bet + v > cap} shortcut={String(i + 1)} />
                    ))}
                  </div>
                  <div className="bj-betctl">
                    <b className="bj-betamt">{bet ? money(bet) : 'No bet'}</b>
                    {phase === 'done' && (
                      <button type="button" className="btn" onClick={openShare}>
                        Share
                      </button>
                    )}
                    <button type="button" className="btn" onClick={clearBet} disabled={!bet}>
                      Clear <kbd>Bksp</kbd>
                    </button>
                    <button type="button" className="btn pri" onClick={doDeal} disabled={bet < MIN_BET || bet > cap}>
                      {phase === 'done' ? 'Deal again' : 'Deal'} <kbd>Space</kbd>
                    </button>
                  </div>
                </div>
              ) : phase === 'insure' ? (
                <div className="bj-row">
                  <span className="bj-note">Insurance costs {money((st?.hands[0].bet ?? 0) / 2)}. Pays 2 to 1.</span>
                  <button type="button" className="btn" onClick={() => takeInsurance(true)} disabled={!st || st.bank < st.hands[0].bet / 2}>
                    Take <kbd>Y</kbd>
                  </button>
                  <button type="button" className="btn" onClick={() => takeInsurance(false)}>
                    No thanks <kbd>N</kbd>
                  </button>
                </div>
              ) : (
                <div className="bj-acts">
                  <button type="button" className="btn pri" onClick={() => play(hit)} disabled={!opts.hit}>
                    Hit <kbd>H</kbd>
                  </button>
                  <button type="button" className="btn" onClick={() => play(stand)} disabled={!opts.stand}>
                    Stand <kbd>S</kbd>
                  </button>
                  <button type="button" className="btn" onClick={() => play(double)} disabled={!opts.double}>
                    Double <kbd>D</kbd>
                  </button>
                  <button type="button" className="btn" onClick={() => play(split)} disabled={!opts.split}>
                    Split <kbd>P</kbd>
                  </button>
                </div>
              )}
            </div>
          </div>
        </CardTable>
      </main>
      <BlackjackRules open={rulesOpen} onClose={() => setRulesOpen(false)} />
      <ShareModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </div>
  )
}

function PlayerHand({ hand, index, active, multi, showResult, delays }: { hand: Hand; index: number; active: boolean; multi: boolean; showResult: boolean; delays: ReadonlyMap<number, number> }) {
  const label = handLabel(hand)
  const net = (hand.pay ?? 0) - hand.bet
  return (
    <div className={`bj-hand${active ? ' on' : ''}`} role="group" aria-label={`Hand ${index + 1}, ${label}, bet ${money(hand.bet)}`} aria-current={active || undefined}>
      <CardHand cards={hand.cards} delays={delays} />
      <div className="bj-hinfo">
        <b className="bj-tot">{label}</b>
        <ChipStack amount={hand.bet} max={6} />
        <span className="bj-amt">{money(hand.bet)}</span>
      </div>
      {showResult && hand.result ? (
        <b className={`bj-res ${hand.result}`}>
          {RESULT_TEXT[hand.result]}
          {net ? ` ${net > 0 ? '+' : '−'}${money(Math.abs(net))}` : ''}
        </b>
      ) : active && multi ? (
        <span className="bj-turn">Playing this hand</span>
      ) : null}
    </div>
  )
}
