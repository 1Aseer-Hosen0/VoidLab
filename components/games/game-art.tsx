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
  minesweeper: () => (
    <>
      {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => {
        const i = n % 4
        const j = (n / 4) | 0
        const k = i === 1 && j === 1 ? 3 : (i + j) % 3 === 0 ? 2 : 1
        return <rect key={n} x={18 + i * 13.4} y={24 + j * 13.4} width={11} height={11} className={`k${k}`} />
      })}
      <circle cx="92" cy="36" r="10" className="k3" />
      <path
        d="M92 17v9M92 46v9M73 36h9M102 36h9M78.6 22.6l5.6 5.6M99.8 43.8l5.6 5.6M105.4 22.6l-5.6 5.6M84.2 43.8l-5.6 5.6"
        className="k1"
        strokeWidth="2.4"
      />
    </>
  ),
  signal: () => (
    <>
      <path d="M10 54h32V24h44" className="k1" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M36 60l12-12M36 18l12 12" className="k1" strokeWidth="2.6" strokeLinecap="round" />
      <rect x="80" y="19" width="10" height="10" transform="rotate(45 85 24)" className="k3" />
      <rect x="62" y="47" width="11" height="11" className="k2" />
      <rect x="94" y="45" width="8" height="8" transform="rotate(45 98 49)" className="k2" />
    </>
  ),
  // A 7 by 6 grid with discs stacked from the bottom and a diagonal four for the player.
  dropfour: () => {
    const stacks = [
      [1],
      [2, 1],
      [2, 2, 1],
      [1, 2, 2, 1],
      [2, 1],
      [1, 2, 2],
      [2, 2],
    ]
    const out: ReactNode[] = []
    for (let i = 0; i < 7; i++) {
      for (let j = 0; j < 6; j++) {
        const disc = stacks[i][5 - j]
        const k = disc === 1 ? 3 : disc === 2 ? 2 : 1
        out.push(
          <circle
            key={`${i}-${j}`}
            cx={33.4 + 3.8 + i * 7.6}
            cy={13.2 + 3.8 + j * 7.6}
            r={disc ? 2.9 : 2.5}
            className={`k${k}`}
          />,
        )
      }
    }
    return <>{out}</>
  },
  // A small level: walls, a plate, a lime you, trailing echo rings, a barred door and the exit.
  echo: () => {
    const x = (i: number) => 23.5 + i * 15
    const y = (j: number) => 14.5 + j * 15
    const out: ReactNode[] = []
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 5; i++) out.push(<rect key={`f${i}-${j}`} x={x(i)} y={y(j)} width="13" height="13" className="k1" opacity=".4" />)
    }
    for (const [i, j] of [
      [0, 0],
      [1, 0],
      [0, 1],
    ] as const) {
      out.push(<rect key={`w${i}-${j}`} x={x(i)} y={y(j)} width="13" height="13" className="k2" />)
    }
    return (
      <>
        {out}
        <circle cx={x(2) + 6.5} cy={y(2) + 6.5} r="4" className="k1" strokeWidth="1.4" />
        <path
          d="M43 31.5H47L49.5 34V40.5H43L40.5 38V34Z"
          className="k3"
        />
        <circle cx={x(2) + 6.5} cy={y(1) + 6.5} r="5" className="k1" strokeWidth="1.8" strokeDasharray="2.6 2.4" />
        <circle cx={x(3) + 6.5} cy={y(1) + 6.5} r="5" className="k1" strokeWidth="1.8" strokeDasharray="2.6 2.4" opacity=".55" />
        <path d="M85.5 29.5v13M89.2 29.5v13M92.9 29.5v13" className="k1" strokeWidth="2.4" />
        <rect x={x(4)} y={y(0)} width="13" height="13" className="k3" />
        <rect x={x(4) + 3} y={y(0) + 3} width="7" height="7" fill="var(--s2)" />
        <rect x={x(4) + 4.2} y={y(0) + 4.2} width="4.6" height="4.6" className="k3" transform={`rotate(45 ${x(4) + 6.5} ${y(0) + 6.5})`} />
      </>
    )
  },
}

export function GameArt({ kind }: { kind: GameArtKind }) {
  return (
    <svg className="art" viewBox="0 0 120 72" aria-hidden="true">
      {artwork[kind]()}
    </svg>
  )
}
