import { rand } from './random'

export const SIZE = 4
export const GOAL = 2048
const DIRS: [number, number][] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
]
export const DIRECTION_NAMES = ['up', 'right', 'down', 'left'] as const
export type Direction = 0 | 1 | 2 | 3

export interface Tile {
  id: number
  x: number
  y: number
  v: number
  merged?: boolean
}

export interface MergeState {
  tiles: Tile[]
  score: number
  won: boolean
  keep: boolean
  over: boolean
  seed: number
  nid: number
}

export interface GoneTile {
  id: number
  x: number
  y: number
  v: number
}

export interface MoveResult {
  state: MergeState
  moved: boolean
  gone: GoneTile[]
  gain: number
}

const inBounds = (x: number, y: number) => x >= 0 && y >= 0 && x < SIZE && y < SIZE

export const canMove = (tiles: Tile[]) =>
  tiles.length < SIZE * SIZE ||
  tiles.some((a) => tiles.some((b) => a.v === b.v && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1))

function spawn(st: MergeState): MergeState {
  const free: [number, number][] = []
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) if (!st.tiles.some((t) => t.x === x && t.y === y)) free.push([x, y])
  if (!free.length) return st
  let [r, s] = rand(st.seed)
  const [x, y] = free[(r * free.length) | 0]
  ;[r, s] = rand(s)
  // a 2 nine times in ten, otherwise a 4
  return { ...st, seed: s, nid: st.nid + 1, tiles: [...st.tiles, { id: st.nid, x, y, v: r < 0.9 ? 2 : 4 }] }
}

export const newGame = (seed = Date.now()): MergeState =>
  spawn(spawn({ tiles: [], score: 0, won: false, keep: false, over: false, seed, nid: 1 }))

export function move(st: MergeState, d: Direction): MoveResult {
  const [dx, dy] = DIRS[d]
  const g: (Tile | null)[][] = Array.from({ length: SIZE }, () => Array<Tile | null>(SIZE).fill(null))
  st.tiles.forEach((t) => {
    g[t.y][t.x] = { id: t.id, x: t.x, y: t.y, v: t.v }
  })
  const xs = [0, 1, 2, 3]
  const ys = [0, 1, 2, 3]
  if (dx > 0) xs.reverse()
  if (dy > 0) ys.reverse()
  let moved = false
  let gain = 0
  let nid = st.nid
  let won = st.won
  const gone: GoneTile[] = []
  for (const y of ys)
    for (const x of xs) {
      const t = g[y][x]
      if (!t) continue
      let cx = x
      let cy = y
      while (inBounds(cx + dx, cy + dy) && !g[cy + dy][cx + dx]) {
        cx += dx
        cy += dy
      }
      const nx = cx + dx
      const ny = cy + dy
      const o = inBounds(nx, ny) ? g[ny][nx] : null
      g[y][x] = null
      // a tile merges at most once per move
      if (o && o.v === t.v && !o.merged) {
        const m: Tile = { id: nid++, x: nx, y: ny, v: t.v * 2, merged: true }
        g[ny][nx] = m
        gone.push({ id: t.id, x: nx, y: ny, v: t.v }, { id: o.id, x: nx, y: ny, v: o.v })
        gain += m.v
        moved = true
        if (m.v === GOAL) won = true
      } else {
        t.x = cx
        t.y = cy
        g[cy][cx] = t
        if (cx !== x || cy !== y) moved = true
      }
    }
  if (!moved) return { state: st, moved: false, gone: [], gain: 0 }
  const ns = spawn({ ...st, tiles: g.flat().filter((t): t is Tile => Boolean(t)), score: st.score + gain, nid, won })
  ns.over = !canMove(ns.tiles)
  return { state: ns, moved: true, gone, gain }
}

const isTile = (t: unknown): t is Tile => {
  if (!t || typeof t !== 'object') return false
  const { id, x, y, v } = t as Partial<Tile>
  return (
    typeof id === 'number' && Number.isInteger(id) &&
    typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < SIZE &&
    typeof y === 'number' && Number.isInteger(y) && y >= 0 && y < SIZE &&
    typeof v === 'number' && Number.isInteger(v) && v >= 2 && (v & (v - 1)) === 0
  )
}

export const isValidState = (s: unknown): s is MergeState => {
  if (!s || typeof s !== 'object') return false
  const st = s as Partial<MergeState>
  return (
    Array.isArray(st.tiles) &&
    st.tiles.every(isTile) &&
    typeof st.score === 'number' && Number.isFinite(st.score) &&
    typeof st.seed === 'number' && Number.isInteger(st.seed) &&
    typeof st.nid === 'number' && Number.isInteger(st.nid) &&
    new Set(st.tiles.map((t) => t.y * SIZE + t.x)).size === st.tiles.length
  )
}
