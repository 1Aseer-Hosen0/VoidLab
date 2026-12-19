import type { ReactNode } from 'react'
import type { GameArt as GameArtKind } from '@/games/registry/game-types'

type Pattern = (i: number, j: number) => number | boolean

function cells(cols: number, rows: number, size: number, pattern: Pattern, round = false): ReactNode[] {
  const gap = size * 0.2
  const w = cols * size + (cols - 1) * gap
  const h = rows * size + (rows - 1) * gap
  const x = (120 - w) / 2
  const y = (72 - h) / 2
  const out: ReactNode[] = []
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = Number(pattern(i, j))
      if (!k) continue
      const a = x + i * (size + gap)
      const b = y + j * (size + gap)
      out.push(
        round ? (
          <circle key={`${i}-${j}`} cx={a + size / 2} cy={b + size / 2} r={size / 2} className={`k${k}`} />
        ) : (
          <rect key={`${i}-${j}`} x={a} y={b} width={size} height={size} className={`k${k}`} />
        ),
      )
    }
  }
  return out
}

const artwork: Record<GameArtKind, () => ReactNode> = {
  cipher: () => cells(5, 3, 15, (i, j) => (j ? (j == 1 ? (i == 0 ? 3 : i == 3 ? 2 : 1) : 1) : i == 1 || i == 3 ? 3 : 2)),
  scramble: () => cells(5, 2, 15, (i, j) => (i == 2 && !j ? 3 : (i + j) % 2 ? 2 : 1)),
  verbal: () => (
    <>
      <rect x="28" y="10" width="64" height="30" className="k1" />
      <rect x="40" y="22" width="40" height="6" className="k2" />
      <rect x="28" y="46" width="30" height="16" className="k2" />
      <rect x="62" y="46" width="30" height="16" className="k3" />
    </>
  ),
  sudoku: () => cells(9, 9, 6.2, (i, j) => ((i * 7 + j * 3) % 11 == 0 ? 3 : (i + j) % 4 == 0 ? 2 : 1)),
  sweeper: () => cells(7, 5, 9, (i, j) => (i == 3 && j == 2 ? 3 : (i * 3 + j * 5) % 7 < 2 ? 2 : 1)),
  number: () => (
    <>
      <rect x="20" y="20" width="18" height="26" className="k3" />
      <rect x="42" y="20" width="18" height="26" className="k2" />
      <rect x="64" y="20" width="18" height="26" className="k2" />
      <rect x="86" y="20" width="14" height="26" className="k1" />
      <rect x="20" y="54" width="80" height="5" className="k1" />
      <rect x="20" y="54" width="46" height="5" className="k3" />
    </>
  ),
  merge: () => cells(4, 4, 14, (i, j) => ((i * 5 + j * 3) % 7 == 0 ? 3 : (i + j) % 3 == 0 ? 2 : 1)),
  lights: () => cells(5, 5, 10, (i, j) => ((i + j) % 2 ? 1 : i == 2 && j == 2 ? 3 : 2), true),
  chess: () => cells(8, 4, 9, (i, j) => (i == 5 && j == 1 ? 3 : (i + j) % 2 ? 2 : 1)),
  drop: () => cells(7, 6, 9, (i, j) => (j < 3 ? 1 : (i * j) % 5 == 1 ? 3 : 2), true),
  cards: () => (
    <>
      <rect x="34" y="12" width="32" height="46" rx="3" className="k1" transform="rotate(-9 50 35)" />
      <rect x="54" y="12" width="32" height="46" rx="3" className="k2" transform="rotate(7 70 35)" />
      <rect x="62" y="22" width="8" height="8" className="k3" transform="rotate(7 70 35)" />
    </>
  ),
  twentyone: () => (
    <>
      <rect x="38" y="10" width="44" height="52" rx="3" className="k1" />
      <text x="60" y="45" textAnchor="middle" className="tx">21</text>
    </>
  ),
  snake: () => (
    <>
      <path d="M18 56H46V30H78V50H100" fill="none" stroke="currentColor" strokeWidth="5" opacity=".4" />
      <rect x="98" y="45" width="10" height="10" className="k3" />
      <rect x="58" y="12" width="7" height="7" className="k3" />
    </>
  ),
  breaker: () => (
    <>
      {cells(8, 3, 9, (i, j) => ((i * 2 + j) % 5 == 0 ? 3 : 2))}
      <circle cx="74" cy="54" r="3" className="k3" />
      <rect x="46" y="64" width="32" height="4" className="k1" />
    </>
  ),
}

export function GameArt({ kind }: { kind: GameArtKind }) {
  return (
    <svg className="art" viewBox="0 0 120 72" aria-hidden="true">
      {artwork[kind]()}
    </svg>
  )
}
