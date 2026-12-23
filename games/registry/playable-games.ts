export const playableSlugs = ['2048', 'verbal-memory', 'number-memory', 'blackjack', 'wordle', 'visual-memory', 'sudoku', 'minesweeper', 'signal', 'dropfour'] as const

export type PlayableSlug = (typeof playableSlugs)[number]

export function isPlayable(slug: string): slug is PlayableSlug {
  return (playableSlugs as readonly string[]).includes(slug)
}
