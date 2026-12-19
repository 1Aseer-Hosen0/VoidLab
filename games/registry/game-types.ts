export type GameGenre = 'Word' | 'Logic' | 'Puzzle' | 'Strategy' | 'Card' | 'Arcade'

export type GameArt =
  | 'cipher'
  | 'scramble'
  | 'verbal'
  | 'sudoku'
  | 'sweeper'
  | 'merge'
  | 'number'
  | 'lights'
  | 'chess'
  | 'drop'
  | 'cards'
  | 'twentyone'
  | 'snake'
  | 'breaker'

export interface GameDefinition {
  slug: string
  name: string
  genre: GameGenre
  desc: string
  mins: number
  ai: boolean
  art: GameArt
}

export interface ResumeEntry {
  slug: string
  note: string
  progress: number
}
