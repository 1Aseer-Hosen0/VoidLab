import type { GameDefinition, ResumeEntry } from './game-types'

export const games: GameDefinition[] = [
  { slug: 'cipher', name: 'Cipher', genre: 'Word', desc: 'Find the hidden five-letter word in six tries.', mins: 3, ai: false, art: 'cipher' },
  { slug: 'scramble', name: 'Scramble', genre: 'Word', desc: 'Unjumble as many words as you can before time runs out.', mins: 3, ai: false, art: 'scramble' },
  { slug: 'sudoku', name: 'Sudoku', genre: 'Logic', desc: 'Fill the grid so every row, column and box holds 1 to 9.', mins: 15, ai: false, art: 'sudoku' },
  { slug: 'sweeper', name: 'Sweeper', genre: 'Logic', desc: 'Clear the field using number clues. One wrong tap ends the run.', mins: 5, ai: false, art: 'sweeper' },
  { slug: 'verbal-memory', name: 'Verbal Memory', genre: 'Word', desc: 'Seen it, or is it new? Three wrong calls end the run.', mins: 3, ai: false, art: 'verbal' },
  { slug: '2048', name: '2048', genre: 'Puzzle', desc: 'Slide matching tiles together and reach 2048. Undo is always on.', mins: 8, ai: false, art: 'merge' },
  { slug: 'number-memory', name: 'Number Memory', genre: 'Logic', desc: 'Hold the digits, then type them back. One mistake ends the run.', mins: 3, ai: false, art: 'number' },
  { slug: 'lights', name: 'Lights Out', genre: 'Puzzle', desc: 'Switch every light off. Each tap flips its neighbours too.', mins: 5, ai: false, art: 'lights' },
  { slug: 'chess', name: 'Chess', genre: 'Strategy', desc: 'Play the CPU at your level, from beginner to club strength.', mins: 30, ai: true, art: 'chess' },
  { slug: 'drop', name: 'Drop Four', genre: 'Strategy', desc: 'Line up four discs before the CPU does.', mins: 5, ai: true, art: 'drop' },
  { slug: 'solitaire', name: 'Solitaire', genre: 'Card', desc: 'Build four suits from ace to king. Undo is always on.', mins: 12, ai: false, art: 'cards' },
  { slug: 'blackjack', name: 'Twenty-One', genre: 'Card', desc: 'Beat the dealer without going over. Chips carry between rounds.', mins: 10, ai: true, art: 'twentyone' },
  { slug: 'serpent', name: 'Serpent', genre: 'Arcade', desc: 'Eat, grow, and stay off your own tail. Speeds up as you go.', mins: 3, ai: false, art: 'snake' },
  { slug: 'breaker', name: 'Breaker', genre: 'Arcade', desc: 'Bounce the ball, clear the wall, catch the power-ups.', mins: 6, ai: false, art: 'breaker' },
]

export const gamesBySlug: Record<string, GameDefinition> = Object.fromEntries(games.map((g) => [g.slug, g]))

export const resumeEntries: ResumeEntry[] = [
  { slug: 'sudoku', note: 'Hard, 62% solved', progress: 62 },
  { slug: 'chess', note: 'Move 23 against the CPU', progress: 40 },
  { slug: 'solitaire', note: 'Round 3, 14 cards left', progress: 78 },
]

export const genres = ['All', 'Puzzle', 'Word', 'Strategy', 'Card', 'Logic', 'Arcade'] as const

export const lengthFilters: { label: string; max: number }[] = [
  { label: 'Any length', max: 99 },
  { label: 'Up to 5 min', max: 5 },
  { label: 'Up to 15 min', max: 15 },
]

export const quickStartBuckets = [
  { minutes: 2, title: 'Quick hit', range: 'Under 3 minutes', min: 0, max: 3 },
  { minutes: 10, title: 'Warm-up', range: '4 to 10 minutes', min: 4, max: 10 },
  { minutes: 30, title: 'Settle in', range: 'Over 10 minutes', min: 11, max: 99 },
] as const

export function gameHref(slug: string) {
  return `/games/${slug}`
}
