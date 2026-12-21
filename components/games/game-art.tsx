import type { ReactNode } from 'react'
import type { GameArt as GameArtKind } from '@/games/registry/game-types'

type Pattern = (i: number, j: number) => number

function cells(cols: number, rows: number, size: number, pattern: Pattern): ReactNode[] {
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
      out.push(<rect key={`${i}-${j}`} x={a} y={b} width={size} height={size} className={`k${k}`} />)
    }
  }
  return out
}

const artwork: Record<GameArtKind, () => ReactNode> = {
  merge: () => cells(4, 4, 14, (i, j) => ((i * 5 + j * 3) % 7 == 0 ? 3 : (i + j) % 3 == 0 ? 2 : 1)),
  verbal: () => (
    <>
      <rect x="28" y="10" width="64" height="30" className="k1" />
      <rect x="40" y="22" width="40" height="6" className="k2" />
      <rect x="28" y="46" width="30" height="16" className="k2" />
      <rect x="62" y="46" width="30" height="16" className="k3" />
    </>
  ),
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
  twentyone: () => (
    <>
      <rect x="38" y="10" width="44" height="52" rx="3" className="k1" />
      <text x="60" y="45" textAnchor="middle" className="tx">21</text>
    </>
  ),
  wordle: () => (
    <>
      {[2, 3, 1, 2, 1].map((k, i) => (
        <path key={`a${i}`} d={`M${12 + i * 20} 16h13l3 3v13h-16z`} className={`k${k}`} />
      ))}
      {[1, 1, 2, 1, 3].map((k, i) => (
        <path key={`b${i}`} d={`M${12 + i * 20} 40h13l3 3v13h-16z`} className={`k${k}`} />
      ))}
    </>
  ),
  visual: () =>
    cells(5, 5, 9.5, (i, j) =>
      (i === 1 && j === 0) || (i === 3 && j === 2) || (i === 0 && j === 4) || (i === 4 && j === 4)
        ? 3
        : (i + j * 2) % 3 === 0
          ? 2
          : 1,
    ),
  sudoku: () =>
    cells(9, 9, 6, (i, j) => {
      if ((i === 2 && j === 2) || (i === 5 && j === 5) || (i === 7 && j === 1)) return 3
      return (i * 3 + j * 2 + ((i * j) % 3)) % 5 === 0 ? 2 : 1
    }),
}

export function GameArt({ kind }: { kind: GameArtKind }) {
  return (
    <svg className="art" viewBox="0 0 120 72" aria-hidden="true">
      {artwork[kind]()}
    </svg>
  )
}
