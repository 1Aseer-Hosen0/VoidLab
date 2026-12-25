import type { GameDefinition } from './game-types'

export const games: GameDefinition[] = [
  { slug: '2048', name: '2048', genre: 'Puzzle', desc: 'Slide matching tiles together and reach 2048. Undo is always on.', mins: 8, ai: false, art: 'merge' },
  { slug: 'verbal-memory', name: 'Verbal Memory', genre: 'Word', desc: 'Seen it, or is it new? Three wrong calls end the run.', mins: 3, ai: false, art: 'verbal' },
  { slug: 'number-memory', name: 'Number Memory', genre: 'Logic', desc: 'Hold the digits, then type them back. One mistake ends the run.', mins: 3, ai: false, art: 'number' },
  { slug: 'blackjack', name: 'Blackjack', genre: 'Card', desc: 'Beat the dealer without going over. Chips carry between rounds.', mins: 10, ai: true, art: 'twentyone' },
  { slug: 'wordle', name: 'Wordle', genre: 'Word', desc: 'Guess the hidden five-letter word in six tries. One daily puzzle, plus unlimited practice.', mins: 3, ai: false, art: 'wordle', daily: true },
  { slug: 'visual-memory', name: 'Visual Memory', genre: 'Logic', desc: 'Squares flash, then the board goes dark. Tap the ones you saw before three misses cost a life.', mins: 3, ai: false, art: 'visual' },
  { slug: 'sudoku', name: 'Sudoku', genre: 'Puzzle', desc: 'Fill the grid so every row, column and box holds 1 to 9. A fresh daily puzzle, plus six practice levels.', mins: 8, ai: false, art: 'sudoku', daily: true },
  { slug: 'minesweeper', name: 'Minesweeper', genre: 'Puzzle', desc: 'Open every safe square without hitting a mine. A fresh daily board, plus three practice levels.', mins: 5, ai: false, art: 'minesweeper', daily: true },
  { slug: 'signal', name: 'Signal', genre: 'Puzzle', desc: 'Turn mirrors to guide a laser and light every node at once. A fresh daily puzzle, plus three practice levels.', mins: 3, ai: false, art: 'signal', daily: true },
  { slug: 'dropfour', name: 'Drop Four', genre: 'Puzzle', desc: 'Drop discs and line up four. Take on the computer, or solve the daily win-in-three puzzle.', mins: 5, ai: true, art: 'dropfour', daily: true },
  { slug: 'echo', name: 'Echo', genre: 'Puzzle', desc: 'Walk to the exit, record echoes of your steps, and hold plates to open doors. A daily puzzle, plus endless levels that keep getting harder.', mins: 5, ai: false, art: 'echo', daily: true },
]

export const gamesBySlug: Record<string, GameDefinition> = Object.fromEntries(games.map((g) => [g.slug, g]))

export const genres: string[] = ['All', ...new Set(games.map((g) => g.genre))]

export const lengthFilters: { label: string; max: number }[] = [
  { label: 'Any length', max: Number.POSITIVE_INFINITY },
  { label: 'Up to 5 min', max: 5 },
  { label: 'Up to 15 min', max: 15 },
]

export const quickStartBuckets = [
  { minutes: 2, title: 'Quick hit', range: 'Under 3 minutes', min: 0, max: 3 },
  { minutes: 10, title: 'Warm-up', range: '4 to 10 minutes', min: 4, max: 10 },
  { minutes: 30, title: 'Settle in', range: 'Over 10 minutes', min: 11, max: Number.POSITIVE_INFINITY },
] as const

export function gameHref(slug: string) {
  return `/games/${slug}`
}
