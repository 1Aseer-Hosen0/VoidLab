import { rand } from './random'

export interface NumberState {
  seed: number
  level: number
  number: string
  score: number
  over: boolean
}

export type CellKind = 'ok' | 'bad' | 'extra' | 'missing'
export interface Cell {
  c: string
  k: CellKind
}

export type SubmitResult =
  | { state: NumberState; invalid: true }
  | { state: NumberState; invalid?: false; correct: true; expected: string }
  | { state: NumberState; invalid?: false; correct: false; expected: string; input: string; cells: Cell[] }

/** How long the number stays visible, in milliseconds. */
export const showMs = (level: number) => Math.min(12000, 1400 + level * 650)

/** Exactly `len` digits, never starting with 0. */
export function makeNumber(seed: number, len: number): [string, number] {
  let s = seed
  let out = ''
  let r: number
  for (let i = 0; i < len; i++) {
    ;[r, s] = rand(s)
    out += i ? Math.floor(r * 10) : 1 + Math.floor(r * 9)
  }
  return [out, s]
}

export function newRun(seed = Date.now()): NumberState {
  const [number, s] = makeNumber(seed, 1)
  return { seed: s, level: 1, number, score: 0, over: false }
}

/** Per position: ok, bad, extra (typed beyond the end), missing (typed too short). */
export function compare(a: string, b: string): Cell[] {
  return Array.from({ length: Math.max(a.length, b.length) }, (_, i) =>
    i >= a.length
      ? { c: b[i], k: 'extra' as const }
      : i >= b.length
        ? { c: a[i], k: 'missing' as const }
        : { c: b[i], k: a[i] === b[i] ? ('ok' as const) : ('bad' as const) },
  )
}

export function submit(st: NumberState, raw: string): SubmitResult {
  if (st.over) return { state: st, invalid: true }
  const input = String(raw).replace(/\s+/g, '')
  if (!/^\d+$/.test(input)) return { state: st, invalid: true }
  if (input === st.number) {
    const level = st.level + 1
    const [number, seed] = makeNumber(st.seed, level)
    return { state: { ...st, level, number, seed, score: st.level }, correct: true, expected: st.number }
  }
  return { state: { ...st, over: true }, correct: false, expected: st.number, input, cells: compare(st.number, input) }
}
