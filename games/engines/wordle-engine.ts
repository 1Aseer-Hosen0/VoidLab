import { ANSWERS, VALID } from './wordle-words'

export const TRIES = 6
export const WORD_LENGTH = 5
export const MAX_HINTS = 2
const EPOCH_UTC = Date.UTC(2026, 0, 1)
const DAY_MS = 86_400_000

export type LetterState = 'c' | 'p' | 'a'
export type GameMode = 'daily' | 'practice'
export type GameStatus = 'play' | 'won' | 'lost'
export type Hint = { t: 'has'; l: string } | { t: 'pos'; l: string; i: number }

export interface WordleState {
  answer: string
  mode: GameMode
  day: number | null
  guesses: string[]
  hints: Hint[]
  status: GameStatus
}

export interface Stats {
  played: number
  won: number
  streak: number
  best: number
  total: number
  lastWin: number | null
  dist: number[]
}

export interface LastResult {
  mode: GameMode
  tries: number
}

export interface WordleSave {
  stats: Record<GameMode, Stats>
  daily: WordleState | null
  practice: WordleState | null
  hard: boolean
  seen: boolean
  last: LastResult | null
}

export const dayNum = (d: Date): number =>
  Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH_UTC) / DAY_MS)

export const answerFor = (day: number): string =>
  ANSWERS[((day % ANSWERS.length) + ANSWERS.length) % ANSWERS.length]

export const newGame = (answer: string, mode: GameMode, day: number | null = null): WordleState => ({
  answer,
  mode,
  day,
  guesses: [],
  hints: [],
  status: 'play',
})

export function randomAnswer(rng: () => number = Math.random): string {
  const i = Math.floor(rng() * ANSWERS.length)
  return ANSWERS[Math.max(0, Math.min(ANSWERS.length - 1, i))]
}

/** c = right place, p = elsewhere in the word, a = absent. Repeated letters are counted correctly. */
export function evaluate(guess: string, answer: string): LetterState[] {
  const result: LetterState[] = Array.from({ length: WORD_LENGTH }, () => 'a')
  const left: Record<string, number> = {}
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (guess[i] === answer[i]) result[i] = 'c'
    else left[answer[i]] = (left[answer[i]] ?? 0) + 1
  }
  for (let i = 0; i < WORD_LENGTH; i++) {
    const n = left[guess[i]] ?? 0
    if (result[i] === 'a' && n > 0) {
      result[i] = 'p'
      left[guess[i]] = n - 1
    }
  }
  return result
}

const ORD = ['1st', '2nd', '3rd', '4th', '5th'] as const

export function hardError(state: WordleState, guess: string): string | null {
  for (const prev of state.guesses) {
    const ev = evaluate(prev, state.answer)
    for (let i = 0; i < WORD_LENGTH; i++) {
      if (ev[i] === 'c' && guess[i] !== prev[i]) return `${ORD[i]} letter must be ${prev[i].toUpperCase()}`
    }
    for (let i = 0; i < WORD_LENGTH; i++) {
      if (ev[i] === 'p' && !guess.includes(prev[i])) return `Guess must contain ${prev[i].toUpperCase()}`
    }
  }
  return null
}

export interface SubmitResult {
  state: WordleState
  error: string | null
}

export function submit(state: WordleState, guess: string, opts: { hard?: boolean } = {}): SubmitResult {
  if (state.status !== 'play') return { state, error: 'This game is over' }
  if (!/^[a-z]{5}$/.test(guess)) return { state, error: 'Not enough letters' }
  if (!VALID.has(guess)) return { state, error: 'Not in word list' }
  if (opts.hard) {
    const error = hardError(state, guess)
    if (error) return { state, error }
  }
  const guesses = [...state.guesses, guess]
  const won = guess === state.answer
  return {
    state: { ...state, guesses, status: won ? 'won' : guesses.length >= TRIES ? 'lost' : 'play' },
    error: null,
  }
}

/** First hint names an untried letter. The next gives the exact place of an unplaced letter. */
export function hint(state: WordleState): WordleState {
  if (state.status !== 'play' || state.hints.length >= MAX_HINTS) return state
  const answer = state.answer
  const tried = new Set(state.guesses.join(''))
  let next: Hint | undefined
  if (state.hints.length === 0) {
    const letter = [...answer].find((c) => !tried.has(c))
    if (letter) next = { t: 'has', l: letter }
  }
  if (!next) {
    const green = new Set<number>()
    const given = new Set(state.hints.filter((h) => h.t === 'pos').map((h) => h.i))
    state.guesses.forEach((g) => evaluate(g, answer).forEach((r, i) => { if (r === 'c') green.add(i) }))
    const i = [0, 1, 2, 3, 4].find((n) => !green.has(n) && !given.has(n))
    if (i === undefined) return state
    next = { t: 'pos', l: answer[i], i }
  }
  return { ...state, hints: [...state.hints, next] }
}

export function keyStates(state: WordleState): Partial<Record<string, LetterState>> {
  const map: Partial<Record<string, LetterState>> = {}
  const rank: Record<LetterState, number> = { a: 1, p: 2, c: 3 }
  for (const guess of state.guesses) {
    evaluate(guess, state.answer).forEach((state, i) => {
      const letter = guess[i]
      const prev = map[letter]
      if (!prev || rank[state] > rank[prev]) map[letter] = state
    })
  }
  return map
}

export const blankStats = (): Stats => ({
  played: 0,
  won: 0,
  streak: 0,
  best: 0,
  total: 0,
  lastWin: null,
  dist: [0, 0, 0, 0, 0, 0],
})

export function record(stats: Stats, result: { won: boolean; tries: number; day: number | null; daily: boolean }): Stats {
  const next: Stats = { ...stats, dist: [...stats.dist], played: stats.played + 1 }
  if (result.won) {
    const tries = Math.min(TRIES, Math.max(1, result.tries))
    next.won += 1
    next.dist[tries - 1] += 1
    next.total += tries
    next.streak =
      result.daily && result.day !== null
        ? stats.lastWin === result.day - 1
          ? stats.streak + 1
          : 1
        : stats.streak + 1
    next.best = Math.max(stats.best, next.streak)
    if (result.daily && result.day !== null) next.lastWin = result.day
  } else {
    next.streak = 0
  }
  return next
}

/** A missed daily breaks the visible streak before the next win is recorded. */
export const liveStreak = (stats: Stats, day: number, daily: boolean): number =>
  daily && stats.lastWin !== null && stats.lastWin < day - 1 ? 0 : stats.streak

export function shareText(state: WordleState, hard: boolean): string {
  const squares: Record<LetterState, string> = { c: '🟩', p: '🟨', a: '⬛' }
  const score = state.status === 'won' ? state.guesses.length : 'X'
  const label = state.mode === 'daily' ? `#${(state.day ?? 0) + 1}` : 'practice'
  const hints = state.hints.length ? ` 💡${state.hints.length}` : ''
  const rows = state.guesses.map((g) => evaluate(g, state.answer).map((r) => squares[r]).join('')).join('\n')
  return `Wordle ${label} ${score}/6${hard ? '*' : ''}${hints}\n\n${rows}`
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0

export const isStats = (v: unknown): v is Stats => {
  if (!isRecord(v)) return false
  return (
    isCount(v.played) &&
    isCount(v.won) &&
    isCount(v.streak) &&
    isCount(v.best) &&
    isCount(v.total) &&
    (v.lastWin === null || isCount(v.lastWin)) &&
    Array.isArray(v.dist) &&
    v.dist.length === 6 &&
    v.dist.every(isCount)
  )
}

const isHint = (v: unknown): v is Hint => {
  if (!isRecord(v)) return false
  if (typeof v.l !== 'string' || !/^[a-z]$/.test(v.l)) return false
  if (v.t === 'has') return true
  return v.t === 'pos' && isCount(v.i) && v.i < WORD_LENGTH
}

export const isState = (v: unknown): v is WordleState => {
  if (!isRecord(v)) return false
  const { answer, mode, day, guesses, hints, status } = v
  if (typeof answer !== 'string' || !ANSWERS.includes(answer)) return false
  if (mode !== 'daily' && mode !== 'practice') return false
  if (mode === 'daily' ? !isCount(day) : day !== null) return false
  if (!Array.isArray(guesses) || guesses.length > TRIES) return false
  if (!guesses.every((g) => typeof g === 'string' && /^[a-z]{5}$/.test(g))) return false
  if (!Array.isArray(hints) || hints.length > MAX_HINTS || !hints.every(isHint)) return false
  if (status !== 'play' && status !== 'won' && status !== 'lost') return false
  if (status === 'won' && guesses[guesses.length - 1] !== answer) return false
  if (status === 'lost' && guesses.length !== TRIES) return false
  if (status === 'play' && guesses.length >= TRIES) return false
  return true
}

const isLast = (v: unknown): v is LastResult =>
  isRecord(v) &&
  (v.mode === 'daily' || v.mode === 'practice') &&
  isCount(v.tries) &&
  v.tries >= 1 &&
  v.tries <= TRIES

export function loadSave(raw: string | null, today: number): WordleSave {
  const save: WordleSave = {
    stats: { daily: blankStats(), practice: blankStats() },
    daily: null,
    practice: null,
    hard: false,
    seen: false,
    last: null,
  }
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (isRecord(parsed)) {
      if (isRecord(parsed.stats)) {
        const daily = parsed.stats.daily
        const practice = parsed.stats.practice
        if (isStats(daily)) save.stats.daily = { ...blankStats(), ...daily, dist: [...daily.dist] }
        if (isStats(practice)) save.stats.practice = { ...blankStats(), ...practice, dist: [...practice.dist] }
      }
      const daily = parsed.daily
      const practice = parsed.practice
      if (isState(daily) && daily.mode === 'daily') save.daily = daily
      if (isState(practice) && practice.mode === 'practice') save.practice = practice
      save.hard = parsed.hard === true
      save.seen = parsed.seen === true
      if (isLast(parsed.last)) save.last = parsed.last
    }
  } catch {}
  if (!save.daily || save.daily.day !== today) save.daily = newGame(answerFor(today), 'daily', today)
  return save
}
