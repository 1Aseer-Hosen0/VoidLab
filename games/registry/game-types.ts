export type GameGenre = 'Puzzle' | 'Word' | 'Logic' | 'Card'

export type GameArt = 'merge' | 'verbal' | 'number' | 'twentyone' | 'wordle' | 'visual' | 'sudoku' | 'minesweeper' | 'signal' | 'dropfour' | 'echo'

export interface GameDefinition {
  slug: string
  name: string
  genre: GameGenre
  desc: string
  mins: number
  ai: boolean
  art: GameArt
  daily?: boolean
}
