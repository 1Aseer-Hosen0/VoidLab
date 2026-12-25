'use client'

import dynamic from 'next/dynamic'
import type { ComponentType } from 'react'
import { isPlayable, type PlayableSlug } from '@/games/registry/playable-games'

// One lazy chunk per game keeps every game page from downloading the whole library.
const playable: Record<PlayableSlug, ComponentType> = {
  '2048': dynamic(() => import('./merge-game').then((m) => m.MergeGame)),
  'verbal-memory': dynamic(() => import('./verbal-memory-game').then((m) => m.VerbalMemoryGame)),
  'number-memory': dynamic(() => import('./number-memory-game').then((m) => m.NumberMemoryGame)),
  blackjack: dynamic(() => import('./blackjack-game').then((m) => m.BlackjackGame)),
  wordle: dynamic(() => import('./wordle-game').then((m) => m.WordleGame)),
  'visual-memory': dynamic(() => import('./visual-memory-game').then((m) => m.VisualMemoryGame)),
  sudoku: dynamic(() => import('./sudoku-game').then((m) => m.SudokuGame)),
  minesweeper: dynamic(() => import('./minesweeper-game').then((m) => m.MinesweeperGame)),
  signal: dynamic(() => import('./signal-game').then((m) => m.SignalGame)),
  dropfour: dynamic(() => import('./dropfour-game').then((m) => m.DropFourGame)),
  echo: dynamic(() => import('./echo-game').then((m) => m.EchoGame)),
}

export function GamePlayer({ slug }: { slug: string }) {
  if (!isPlayable(slug)) return null
  const Game = playable[slug]
  return <Game />
}
