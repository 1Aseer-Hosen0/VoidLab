import { rand } from './random'
import { WORDS } from './verbal-memory-words'

export const LIVES = 3
const P_SEEN = 0.5
// after 3 words have been seen, about half of the words are repeats
const WARMUP = 3

export type Choice = 'seen' | 'new'

export interface VerbalState {
  seed: number
  lives: number
  score: number
  seen: string[]
  word: string | null
  isSeen: boolean
  over: boolean
  shown: number
  streak: number
  top: number
}

export interface AnswerResult {
  state: VerbalState
  correct: boolean | null
  wasSeen: boolean
}

function nextWord(st: VerbalState): VerbalState {
  const fresh = WORDS.filter((w) => !st.seen.includes(w))
  // never the same word twice in a row
  const repeats = st.seen.length > 1 ? st.seen.filter((w) => w !== st.word) : st.seen
  let [r, s] = rand(st.seed)
  const useSeen = repeats.length > 0 && (!fresh.length || (st.seen.length >= WARMUP && r < P_SEEN))
  ;[r, s] = rand(s)
  const pool = useSeen ? repeats : fresh
  const word = pool[(r * pool.length) | 0]
  return { ...st, seed: s, word, isSeen: st.seen.includes(word) }
}

export const newRun = (seed = Date.now()): VerbalState =>
  nextWord({ seed, lives: LIVES, score: 0, seen: [], word: null, isSeen: false, over: false, shown: 0, streak: 0, top: 0 })

export function answer(st: VerbalState, choice: Choice): AnswerResult {
  if (st.over || !st.word) return { state: st, correct: null, wasSeen: st.isSeen }
  const correct = (choice === 'seen') === st.isSeen
  const ns: VerbalState = {
    ...st,
    shown: st.shown + 1,
    seen: st.isSeen ? st.seen : [...st.seen, st.word],
    score: st.score + (correct ? 1 : 0),
    lives: st.lives - (correct ? 0 : 1),
    streak: correct ? st.streak + 1 : 0,
  }
  ns.top = Math.max(st.top, ns.streak)
  ns.over = ns.lives <= 0
  return { state: ns.over ? { ...ns, word: null } : nextWord(ns), correct, wasSeen: st.isSeen }
}
