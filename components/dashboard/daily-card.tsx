'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { Icon } from '@/components/shared/icons'
import { gameHref } from '@/games/registry/game-registry'

const guesses: { letters: string[]; states: string }[] = [
  { letters: ['B', 'R', 'A', 'I', 'N'], states: 'npnnp' },
  { letters: ['V', 'O', 'I', 'D', 'S'], states: 'pnpnc' },
]

function timeUntilMidnight() {
  const now = new Date()
  const midnight = new Date(now)
  midnight.setHours(24, 0, 0, 0)
  const s = Math.round((midnight.getTime() - now.getTime()) / 1e3)
  const pad = (v: number) => String(v).padStart(2, '0')
  return `${pad((s / 3600) | 0)}:${pad(((s % 3600) / 60) | 0)}:${pad(s % 60)}`
}

function Countdown() {
  const [value, setValue] = useState('00:00:00')
  useEffect(() => {
    const tick = () => setValue(timeUntilMidnight())
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])
  return <b>{value}</b>
}

const tileStyle = (n: number) => ({ '--n': n }) as CSSProperties

export function DailyCard() {
  return (
    <article className="cut daily">
      <div className="in">
        <h2>{'Today\u2019s Cipher'}</h2>
        <p>One five-letter word, six tries. Everyone gets the same word today.</p>
        <div className="board" aria-hidden="true">
          {guesses.flatMap((row, y) =>
            [...row.states].map((state, x) => (
              <span key={`${y}-${x}`} className={`tile ${state}`} style={tileStyle(y * 5 + x)}>
                {row.letters[x]}
              </span>
            )),
          )}
          {[0, 1, 2, 3, 4].map((x) => (
            <span key={`cur-${x}`} className={`tile${x ? '' : ' cur'}`} style={tileStyle(10 + x)} />
          ))}
        </div>
        <div className="dft">
          <span className="cdw">
            <Icon name="clock" />
            New word in <Countdown />
          </span>
          <a className="btn pri" href={gameHref('cipher')} target="_blank" rel="noopener">
            <Icon name="play" />
            Play daily
          </a>
        </div>
      </div>
    </article>
  )
}
