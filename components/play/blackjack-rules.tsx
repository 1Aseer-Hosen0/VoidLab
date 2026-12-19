'use client'

import { useEffect, useRef } from 'react'

export function BlackjackRules({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    else if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="bj-rules"
      aria-labelledby="bj-rules-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="bj-rules-in">
        <div className="bj-rules-head">
          <h2 id="bj-rules-title">How to play</h2>
          <button type="button" className="btn" onClick={onClose}>
            Close <kbd>Esc</kbd>
          </button>
        </div>
        <div className="bj-rules-body">
          <section>
            <h3>The goal</h3>
            <p>Beat the dealer by getting a hand closer to 21 than theirs, without going over 21. Going over is a bust and you lose at once.</p>
            <h3>Card values</h3>
            <ul>
              <li>2 to 10 count at face value.</li>
              <li>Jack, Queen and King count as 10.</li>
              <li>
                An Ace counts as 1 or 11, whichever is better. A hand with an Ace counted as 11 is a <b>soft</b> hand.
              </li>
            </ul>
            <h3>A round</h3>
            <ol>
              <li>Choose your chips and press Deal.</li>
              <li>You get two cards face up. The dealer gets one face up and one face down.</li>
              <li>If the dealer shows an Ace or a 10, they check for blackjack.</li>
              <li>You play your hand. Then the dealer turns over the hidden card and draws until reaching 17 or more.</li>
              <li>The closer hand to 21 wins.</li>
            </ol>
          </section>
          <section>
            <h3>Your choices</h3>
            <ul>
              <li><b>Hit</b> to take another card.</li>
              <li><b>Stand</b> to keep your hand.</li>
              <li><b>Double</b> on your first two cards: double your bet, take exactly one more card, then stand.</li>
              <li>
                <b>Split</b> two cards of the same value (two 8s, or a King and a 10): a second bet equal to the first makes two hands. Up to four hands. Split Aces get one card each, and a 21 after a split pays 1 to 1, not as blackjack.
              </li>
              <li><b>Insurance</b> when the dealer shows an Ace: a side bet of half your bet, paying 2 to 1 if the dealer has blackjack.</li>
            </ul>
            <h3>Keys</h3>
            <ul>
              <li><b>1 to 4</b> add chips, <b>Backspace</b> clears, <b>Space</b> deals.</li>
              <li><b>H</b> hit, <b>S</b> stand, <b>D</b> double, <b>P</b> split.</li>
              <li><b>Y</b> or <b>N</b> for insurance.</li>
            </ul>
          </section>
          <section>
            <h3>Payouts</h3>
            <div className="bj-pay">
              <span>Blackjack</span>
              <span>3 to 2 (Ace and a 10-value card on your first two)</span>
              <span>Win</span>
              <span>1 to 1</span>
              <span>Push</span>
              <span>Your bet comes back</span>
              <span>Insurance</span>
              <span>2 to 1</span>
            </div>
            <h3>Table rules</h3>
            <ul>
              <li>Six decks. The shoe is reshuffled once about three quarters are dealt.</li>
              <li>The dealer stands on every 17, soft or hard.</li>
              <li>Double after a split is allowed. No surrender.</li>
              <li>The dealer’s blackjack beats everything but your own blackjack, which is a push.</li>
              <li>Table limits $10 to $500. Play money only. Your balance is saved on this device.</li>
            </ul>
          </section>
        </div>
      </div>
    </dialog>
  )
}
