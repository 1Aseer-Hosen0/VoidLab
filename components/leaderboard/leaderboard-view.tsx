'use client'

import Link from 'next/link'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '@/components/auth/auth-provider'
import { PlatformShell } from '@/components/layout/platform-shell'
import { gameHref, gamesBySlug } from '@/games/registry/game-registry'
import { fetchLeaderboard } from '@/lib/leaderboard/api'
import {
  LEADERBOARD_BATCH,
  LEADERBOARD_LIMIT,
  formatMetric,
  isGameId,
  metricFor,
  nextShownCount,
  progressLabel,
  revealLabel,
  standingText,
  totalLabel,
  type GameId,
  type LeaderboardBoard,
} from '@/lib/leaderboard/model'
import { LeaderboardGames } from './leaderboard-games'

const DEFAULT_GAME: GameId = '2048'
const ROUTE = '/leaderboard'
const SKELETON_ROWS = 6

/** Runs before paint in the browser so a deep link never flashes the default board. */
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

type BoardStatus = 'loading' | 'unavailable' | 'error' | 'ready'

interface BoardState {
  gameId: GameId
  status: BoardStatus
  board: LeaderboardBoard | null
}

function boardPath(gameId: GameId): string {
  return gameId === DEFAULT_GAME ? ROUTE : `${ROUTE}?game=${gameId}`
}

function authHref(mode: 'login' | 'register', next: string): string {
  return `/${mode}?next=${encodeURIComponent(next)}`
}

function BoardHeading({ gameName, basis, total }: { gameName: string; basis: string; total?: string }) {
  return (
    <header className="lb-board-head">
      <div className="lb-board-title">
        <h2 id="lb-game-title">{gameName}</h2>
        <p>{basis}</p>
      </div>
      {total ? <p className="lb-total">{total}</p> : null}
    </header>
  )
}

/**
 * Global leaderboard page body. The chosen game lives in `?game=` so a board
 * can be linked to directly; rows arrive as the top 50 and are uncovered ten
 * at a time.
 */
export function LeaderboardView() {
  const { configured, loading: authLoading, user } = useAuth()
  const [selected, setSelected] = useState<GameId | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [shown, setShown] = useState(LEADERBOARD_BATCH)
  const [state, setState] = useState<BoardState>(() => ({
    gameId: DEFAULT_GAME,
    status: configured ? 'loading' : 'unavailable',
    board: null,
  }))
  const rootRef = useRef<HTMLDivElement>(null)
  const pendingFocus = useRef<number | null>(null)

  const gameId = selected ?? DEFAULT_GAME
  const game = gamesBySlug[gameId] ?? gamesBySlug[DEFAULT_GAME]!
  const metric = metricFor(gameId)
  const userId = user?.id ?? null

  // Read `?game=` before paint so static rendering and hydration agree without a flash.
  useBeforePaint(() => {
    const raw = new URLSearchParams(window.location.search).get('game')
    if (raw !== null && !isGameId(raw)) {
      window.history.replaceState(window.history.state, '', ROUTE)
    }
    setSelected(raw && isGameId(raw) ? raw : DEFAULT_GAME)
  }, [])

  // A board that has not caught up with the selected game is still loading.
  const current: BoardState =
    state.gameId === gameId
      ? state
      : { gameId, status: configured ? 'loading' : 'unavailable', board: null }
  const readyBoard = current.status === 'ready' ? current.board : null

  // One persistent polite live region covers loading, loads, empty boards and
  // reveal progress, so switching games or uncovering rows is announced once.
  let liveMessage = ''
  if (selected !== null) {
    if (current.status === 'loading') liveMessage = `Loading the ${game.name} leaderboard…`
    else if (current.status === 'error') liveMessage = `Couldn’t load the ${game.name} leaderboard.`
    else if (readyBoard && readyBoard.totalPlayers === 0) liveMessage = `No one has posted a score for ${game.name} yet.`
    else if (readyBoard) {
      liveMessage = `${game.name} leaderboard. ${progressLabel(shown, readyBoard.rows.length, readyBoard.totalPlayers)}.`
    }
  }

  useEffect(() => {
    if (selected === null || authLoading) return
    if (!configured) {
      setState({ gameId: selected, status: 'unavailable', board: null })
      return
    }
    const controller = new AbortController()
    setState({ gameId: selected, status: 'loading', board: null })
    setShown(LEADERBOARD_BATCH)
    void fetchLeaderboard(selected, controller.signal).then((result) => {
      if (controller.signal.aborted || result.status === 'aborted') return
      if (result.status === 'ok') {
        setState({ gameId: selected, status: 'ready', board: result.board })
      } else {
        setState({ gameId: selected, status: result.status, board: null })
      }
    })
    return () => controller.abort()
  }, [selected, configured, authLoading, userId, reloadKey])

  // Move focus to the first newly uncovered row so keyboard and screen-reader
  // users continue from where the list grew.
  useEffect(() => {
    const position = pendingFocus.current
    if (position === null) return
    pendingFocus.current = null
    const row = document.getElementById(`lb-row-${position}`)
    if (!row) return
    row.focus({ preventScroll: true })
    row.scrollIntoView({ block: 'nearest' })
  }, [shown])

  const selectGame = useCallback((next: GameId) => {
    pendingFocus.current = null
    setSelected(next)
    window.history.replaceState(window.history.state, '', boardPath(next))
    const scroller = rootRef.current?.closest<HTMLElement>('.scroll')
    if (scroller) scroller.scrollTop = 0
  }, [])

  const retry = () => setReloadKey((key) => key + 1)

  const reveal = () => {
    if (!readyBoard || shown >= readyBoard.rows.length) return
    pendingFocus.current = readyBoard.rows[shown]!.position
    setShown(nextShownCount(shown, readyBoard.rows.length))
  }

  let standing: ReactNode = null
  if (readyBoard && readyBoard.totalPlayers > 0) {
    const me = readyBoard.me
    if (me) {
      const figure = formatMetric(gameId, me.value)
      standing = (
        <section className="lb-you-wrap" aria-labelledby="lb-you-title">
          <div className="cut lb-you">
            <div className="in lb-you-in">
              <div className="lb-you-lead">
                <h2 className="lb-you-k" id="lb-you-title">
                  Your standing
                </h2>
                <p className="lb-you-rank">
                  <b>Top {me.percentile}%</b> <span>globally</span>
                </p>
                {me.position > LEADERBOARD_LIMIT ? (
                  <p className="lb-you-note">Your place sits outside the top {LEADERBOARD_LIMIT} shown below.</p>
                ) : null}
              </div>
              <dl className="lb-you-facts">
                <div>
                  <dt>Place</dt>
                  <dd>
                    {me.place} <small>of {readyBoard.totalPlayers}</small>
                  </dd>
                </div>
                <div>
                  <dt>{metric.label}</dt>
                  <dd>
                    {figure.value}
                    {figure.unit ? (
                      <>
                        {' '}
                        <small>{figure.unit}</small>
                      </>
                    ) : null}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>
      )
    } else if (user) {
      standing = (
        <section className="lb-you-wrap" aria-labelledby="lb-you-title">
          <div className="cut lb-you">
            <div className="in lb-you-in">
              <div className="lb-you-lead">
                <h2 className="lb-you-k" id="lb-you-title">
                  Your standing
                </h2>
                <p className="lb-you-empty">You’re not on this board yet.</p>
                <p className="lb-you-note">
                  Finish a round of {game.name} while signed in and your best result shows up here.
                </p>
              </div>
              <div className="lb-you-acts">
                <a className="btn pri" href={gameHref(game.slug)} target="_blank" rel="noopener">
                  Play {game.name}
                </a>
              </div>
            </div>
          </div>
        </section>
      )
    } else {
      standing = (
        <section className="lb-you-wrap" aria-labelledby="lb-you-title">
          <div className="cut lb-you">
            <div className="in lb-you-in">
              <div className="lb-you-lead">
                <h2 className="lb-you-k" id="lb-you-title">
                  Your standing
                </h2>
                <p className="lb-you-empty">Sign in to rank on this board.</p>
                <p className="lb-you-note">Rounds played while signed in are added to the board automatically.</p>
              </div>
              <div className="lb-you-acts">
                <Link className="btn pri" href={authHref('login', boardPath(gameId))}>
                  Sign in
                </Link>
                <Link className="btn" href={authHref('register', boardPath(gameId))}>
                  Create account
                </Link>
              </div>
            </div>
          </div>
        </section>
      )
    }
  }

  return (
    <PlatformShell
      active="leaderboard"
      shellClass="shell-lb"
      panelName="game list"
      panel={({ open, onClose, closeRef }) => (
        <LeaderboardGames
          active={gameId}
          open={open}
          onClose={onClose}
          closeRef={closeRef}
          onSelect={selectGame}
        />
      )}
    >
      {() => (
        <div className="lb" ref={rootRef}>
          <p className="sr" role="status" aria-live="polite">
            {liveMessage}
          </p>
          <header className="lb-head">
            <h1>Global leaderboard</h1>
            <p className="lead">The top 50 players in every game, ranked by what counts in each one.</p>
          </header>

          {current.status === 'loading' && (
            <>
              <div className="cut lb-you lb-skel" aria-hidden="true">
                <div className="in lb-you-in">
                  <div className="lb-you-lead">
                    <span className="sk sk-k" />
                    <span className="sk sk-rank" />
                  </div>
                  <div className="lb-you-facts">
                    <div>
                      <span className="sk sk-fact" />
                      <span className="sk sk-fact-sm" />
                    </div>
                    <div>
                      <span className="sk sk-fact" />
                      <span className="sk sk-fact-sm" />
                    </div>
                  </div>
                </div>
              </div>
              <section className="lb-board" aria-busy="true" aria-labelledby="lb-game-title">
                <BoardHeading gameName={game.name} basis={metric.basis} />
                <div className="lb-rows lb-skel-rows" aria-hidden="true">
                  {Array.from({ length: SKELETON_ROWS }, (_, index) => (
                    <div className="lb-row lb-skrow" key={index}>
                      <span className="sk sk-pos" />
                      <div className="lb-who">
                        <span className="sk sk-name" />
                        <span className="sk sk-sub" />
                      </div>
                      <span className="sk sk-val" />
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {current.status === 'unavailable' && (
            <div className="cut lb-msg">
              <div className="in lb-msg-in">
                <h2>Global boards aren’t available on this deployment yet.</h2>
                <p>You can still play and track your stats in this browser.</p>
              </div>
            </div>
          )}

          {current.status === 'error' && (
            <div className="cut lb-msg">
              <div className="in lb-msg-in">
                <h2>Couldn’t load the {game.name} leaderboard.</h2>
                <p>The request didn’t go through. Check your connection and try again.</p>
                <div className="lb-msg-acts">
                  <button type="button" className="btn pri" onClick={retry}>
                    Try again
                  </button>
                </div>
              </div>
            </div>
          )}

          {readyBoard && readyBoard.totalPlayers === 0 && (
            <section className="lb-board" aria-labelledby="lb-game-title">
              <BoardHeading gameName={game.name} basis={metric.basis} />
              <div className="lb-empty-pad">
                <div className="cut lb-empty">
                  <div className="in lb-empty-in">
                    <h3 className="lb-empty-title">No one has posted a score for {game.name} yet.</h3>
                    {user ? (
                      <>
                        <p>Play a round while signed in and your name will be first on the board.</p>
                        <div className="lb-empty-acts">
                          <a className="btn pri" href={gameHref(game.slug)} target="_blank" rel="noopener">
                            Play {game.name}
                          </a>
                        </div>
                      </>
                    ) : (
                      <>
                        <p>Sign in, play a round, and your name will be first on the board.</p>
                        <div className="lb-empty-acts">
                          <Link className="btn pri" href={authHref('login', boardPath(gameId))}>
                            Sign in
                          </Link>
                          <Link className="btn" href={authHref('register', boardPath(gameId))}>
                            Create account
                          </Link>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {readyBoard && readyBoard.totalPlayers > 0 && (
            <>
              {standing}
              <section className="lb-board" aria-labelledby="lb-game-title">
                <BoardHeading
                  gameName={game.name}
                  basis={metric.basis}
                  total={totalLabel(readyBoard.rows.length, readyBoard.totalPlayers)}
                />
                <div className="lb-cols" aria-hidden="true">
                  <span>Rank</span>
                  <span>Player</span>
                  <span>{metric.label}</span>
                </div>
                <ol className="lb-rows" id="lb-list">
                  {readyBoard.rows.slice(0, shown).map((row) => {
                    const figure = formatMetric(gameId, row.value)
                    const podium = row.place <= 3
                    return (
                      <li
                        key={row.position}
                        id={`lb-row-${row.position}`}
                        tabIndex={-1}
                        className={`lb-row${podium ? ' lb-top' : ''}${row.isMe ? ' lb-me' : ''}`}
                      >
                        <span className="lb-pos">
                          <span className="sr">Rank </span>
                          {row.place}
                        </span>
                        <div className="lb-who">
                          <div className="lb-name-row">
                            <b className="lb-name">{row.username}</b>
                            {row.isMe ? <span className="lb-tag">You</span> : null}
                          </div>
                          <span className="lb-sub">{standingText(row.percentile)}</span>
                        </div>
                        <div className="lb-val">
                          <b>{figure.value}</b>
                          {figure.unit ? <span>{figure.unit}</span> : null}
                        </div>
                      </li>
                    )
                  })}
                </ol>
                <footer className="lb-foot">
                  <p className="lb-showing" id="lb-showing">
                    {progressLabel(shown, readyBoard.rows.length, readyBoard.totalPlayers)}
                  </p>
                  {readyBoard.rows.length > shown && (
                    <button
                      type="button"
                      className="btn lb-reveal"
                      aria-controls="lb-list"
                      aria-describedby="lb-showing"
                      onClick={reveal}
                    >
                      {revealLabel(readyBoard.rows.length - shown)}
                    </button>
                  )}
                </footer>
              </section>
            </>
          )}

          {current.status !== 'unavailable' && (
            <p className="lb-fine">Only rounds played while signed in count. Tied results share a place.</p>
          )}
        </div>
      )}
    </PlatformShell>
  )
}
