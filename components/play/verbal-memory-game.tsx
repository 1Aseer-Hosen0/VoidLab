'use client'

import { useEffect, useRef, useState } from 'react'
import { GameHeader } from './game-header'
import { ShareModal } from '@/components/share/share-modal'
import type { SharePayload } from '@/components/share/share-card'
import { recordResult } from '@/lib/stats/service'
import { LIVES, answer, newRun, type Choice, type VerbalState } from '@/games/engines/verbal-memory-engine'
import './game.css'

const KEY = 'voidlab:verbal-memory'
type Mode = 'ready' | 'play' | 'over'

interface Feedback {
  text: string
  correct: boolean
}

export function VerbalMemoryGame() {
  const [mode, setMode] = useState<Mode>('ready')
  const [st, setSt] = useState<VerbalState | null>(null)
  const [best, setBest] = useState(0)
  const [newBest, setNewBest] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [flash, setFlash] = useState<'ok' | 'no' | null>(null)
  const [wordKey, setWordKey] = useState(0)
  const [live, setLive] = useState('')
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null)
  const againRef = useRef<HTMLButtonElement>(null)
  const stRef = useRef<VerbalState | null>(null)
  const modeRef = useRef<Mode>('ready')
  const bestRef = useRef(0)

  useEffect(() => {
    try {
      const b = +JSON.parse(localStorage.getItem(KEY) || '{}').best || 0
      bestRef.current = b
      setBest(b)
    } catch {}
  }, [])

  useEffect(() => {
    if (!flash) return
    const timer = setTimeout(() => setFlash(null), 400)
    return () => clearTimeout(timer)
  }, [flash, wordKey])

  useEffect(() => {
    if (mode === 'over') againRef.current?.focus()
  }, [mode])

  const commit = (next: VerbalState, nextMode: Mode) => {
    stRef.current = next
    modeRef.current = nextMode
    setSt(next)
    setMode(nextMode)
  }

  const start = () => {
    const run = newRun()
    commit(run, 'play')
    setNewBest(false)
    setFeedback(null)
    setWordKey((k) => k + 1)
    setLive(`Word: ${run.word}.`)
  }

  const pick = (choice: Choice) => {
    const cur = stRef.current
    if (modeRef.current !== 'play' || !cur) return
    const r = answer(cur, choice)
    const next = r.state
    const msg = r.correct ? 'Correct' : r.wasSeen ? 'Wrong, you had seen that word.' : 'Wrong, that word was new.'
    setFlash(r.correct ? 'ok' : 'no')
    setFeedback({ text: msg, correct: !!r.correct })
    if (next.over) {
      const isBest = next.score > bestRef.current
      if (isBest) {
        bestRef.current = next.score
        setBest(next.score)
        try {
          localStorage.setItem(KEY, JSON.stringify({ best: next.score }))
        } catch {}
      }
      setNewBest(isBest)
      commit(next, 'over')
      recordResult({
        gameId: 'verbal-memory',
        mode: 'solo',
        outcome: 'score',
        score: next.score,
        details: { score: next.score, top: next.top, shown: next.shown },
      })
      setLive(`Run over. Score ${next.score}.${isBest ? ' New best.' : ''}`)
      return
    }
    commit(next, 'play')
    setWordKey((k) => k + 1)
    const livesMsg = r.correct ? '' : ` ${next.lives} ${next.lives === 1 ? 'life' : 'lives'} left.`
    setLive(`${msg}${livesMsg} Next word: ${next.word}.`)
  }

  const pickRef = useRef(pick)
  const startRef = useRef(start)
  pickRef.current = pick
  startRef.current = start

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return
      const k = e.key.length > 1 ? e.key : e.key.toLowerCase()
      if (modeRef.current === 'play') {
        if (e.repeat) return
        if (k === 's' || k === 'ArrowLeft') {
          e.preventDefault()
          pickRef.current('seen')
        } else if (k === 'n' || k === 'ArrowRight') {
          e.preventDefault()
          pickRef.current('new')
        }
      } else if (k === ' ' && document.activeElement === document.body) {
        e.preventDefault()
        startRef.current()
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  const openShare = () => {
    if (!st) return
    const acc = st.shown ? `${Math.round((100 * st.score) / st.shown)}%` : '0%'
    setSharePayload({
      slug: 'verbal-memory',
      gameName: 'Verbal Memory',
      modeLabel: 'Run summary',
      headline: 'Run over',
      heroValue: String(st.score),
      heroLabel: 'Words judged correctly',
      badge: newBest ? 'New best' : undefined,
      stats: [
        { label: 'Best', value: String(best), accent: newBest },
        { label: 'Accuracy', value: acc },
        { label: 'Streak', value: String(st.top) },
      ],
      text: `VoidLab Verbal Memory\nScore ${st.score} (best ${best}) · ${acc} accuracy · Longest streak ${st.top}`,
    })
  }

  const lives = st ? st.lives : LIVES
  const playing = mode === 'play'

  return (
    <div className="gp">
      <GameHeader />
      <main className="vm">
        <div className="col">
          <div>
            <h1>Verbal memory</h1>
            <p className="glead">Seen it, or is it new?</p>
          </div>

          <div className="hud">
            <div className="cut box">
              <span className="in">
                <small>Score</small>
                <b>{st?.score ?? 0}</b>
              </span>
            </div>
            <div className="cut box">
              <span className="in">
                <small>Lives</small>
                <b role="img" aria-label={`${lives} ${lives === 1 ? 'life' : 'lives'} left`}>
                  {Array.from({ length: LIVES }, (_, i) => (
                    <i key={i} className={`pip${i < lives ? '' : ' off'}`} />
                  ))}
                </b>
              </span>
            </div>
            <div className="cut box">
              <span className="in">
                <small>Best</small>
                <b>{best}</b>
              </span>
            </div>
          </div>

          <div className={`cut vcard${flash ? ` ${flash}` : ''}`}>
            <div className="in">
              {mode === 'ready' && (
                <div>
                  <h2>Ready when you are</h2>
                  <p className="intro">
                    Words appear one at a time. Press Seen if a word has already come up in this run, or New if it
                    hasn&apos;t. Each right answer scores a point. Each mistake costs a life, and three lost lives end
                    the run.
                  </p>
                  <button className="btn pri" onClick={start}>
                    Start <kbd>Space</kbd>
                  </button>
                </div>
              )}
              {mode === 'play' && (
                <div>
                  <p className="ask">Have you seen this word?</p>
                  <p key={wordKey} className="word" aria-hidden="true">
                    {st?.word ?? '\u00a0'}
                  </p>
                  <p className={`fb${feedback ? (feedback.correct ? ' ok' : ' no') : ''}`}>{feedback?.text}</p>
                </div>
              )}
              {mode === 'over' && st && (
                <div>
                  <h2>Run over</h2>
                  {newBest && <p className="tag">New best</p>}
                  <div className="vstats">
                    <div>
                      <b>{st.score}</b>
                      <small>Score</small>
                    </div>
                    <div>
                      <b>{st.shown}</b>
                      <small>Words shown</small>
                    </div>
                    <div>
                      <b>{`${Math.round((100 * st.score) / st.shown)}%`}</b>
                      <small>Accuracy</small>
                    </div>
                    <div>
                      <b>{st.top}</b>
                      <small>Longest streak</small>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                    <button ref={againRef} className="btn pri" onClick={start}>
                      Try again <kbd>Space</kbd>
                    </button>
                    <button type="button" className="btn" onClick={openShare}>
                      Share result
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="ans">
            <button className="cut" aria-keyshortcuts="S" disabled={!playing} onClick={() => pick('seen')}>
              <span className="in">
                Seen <kbd>S</kbd>
              </span>
            </button>
            <button className="cut" aria-keyshortcuts="N" disabled={!playing} onClick={() => pick('new')}>
              <span className="in">
                New <kbd>N</kbd>
              </span>
            </button>
          </div>
          <p className="how">
            Use the buttons, or press S for Seen and N for New. The left and right arrow keys work too.
          </p>
        </div>
      </main>
      <p className="sr" role="status" aria-live="polite">
        {live}
      </p>
      <noscript>Verbal memory needs JavaScript to run.</noscript>
      <ShareModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </div>
  )
}
