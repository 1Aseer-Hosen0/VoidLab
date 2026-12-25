/* Echo rules and level generation. Pure functions, no DOM. Echoes replay button presses, not places. */

export const KEYS = 'UDLRW' as const
export type Key = (typeof KEYS)[number]
export type Dir = 'U' | 'D' | 'L' | 'R'

export const DX: Record<Key, number> = { U: 0, D: 0, L: -1, R: 1, W: 0 }
export const DY: Record<Key, number> = { U: -1, D: 1, L: 0, R: 0, W: 0 }
export const ARROW: Record<Key, string> = { U: '↑', D: '↓', L: '←', R: '→', W: '•' }
export const MAX_TICKS = 60
export const SAVE_KEY = 'voidlab:echo'
const EPOCH_UTC = Date.UTC(2026, 0, 1)
const DAY_MS = 86_400_000
const DIRS: Dir[] = ['U', 'D', 'L', 'R']
const PLATE_CHARS = 'abcd'
const DOOR_CHARS = 'ABCD'

export interface LevelData {
  r: string
  k: number
  par: number
  sol: string[]
}

interface LevelSet {
  campaign: LevelData[]
  daily: LevelData[]
}

const LEVELS: LevelSet = {"campaign":[{"r":"S..#E|...#.|...A.|...#.|a..#.","k":1,"par":8,"sol":["DDDD","DDRRRRUU"]},{"r":"S....#.|.###.#.|.a#..A.|..#..#E|.....#.","k":1,"par":9,"sol":["WWWDDR","RRRRDDRRD"]},{"r":"a..#..E|...#...|.S.A...|...#...|a..#...","k":2,"par":9,"sol":["DDL","UUL","UDRRRUURR"]},{"r":"....##.|..#....|..E....|#####A#|S#....a|.......|.......","k":1,"par":13,"sol":["DRRURRRR","WDRRURRRUULLL"]},{"r":".....#..|.....##.|..#..#..|#....A..|..#..#..|#..#.#.E|...a.#..|S....##.","k":1,"par":13,"sol":["WWWWURRR","URUUURRRRRDDR"]},{"r":"....S#..|.....##.|....##..|.....#..|.#.#.A..|...#.#.E|a....#..|.#..##..","k":1,"par":14,"sol":["DLDDLDDDLL","WWWWDLDDRDRRDR"]},{"r":"E.#..##|..#....|..#.S#.|..#.#..|..A.#..|..#...#|..#...a","k":1,"par":15,"sol":["LDDDDRRR","WWWWWLDDLLUUUUL"]},{"r":"...#....|S..#....|..##.#E.|..a#...#|...##...|...#...#|...A....|..##..#.","k":1,"par":15,"sol":["WUDDDRR","DDDDDRRRRURUURU"]},{"r":"#.......|#...E.#.|#######A|........|........|........|..#....a|.#S.....","k":1,"par":16,"sol":["WWWRURRRR","RUUUURRRRUUULLDL"]},{"r":"..S#...#|...#.#..|a..A.#..|#..#....|...#....|a###.#.E|##.#....|..##..#.","k":2,"par":15,"sol":["DDDDLLD","WWWDDLL","WWWWWDDRRDDRRDR"]},{"r":"....E..|..##...|.......|A######|......#|.....aS|a......","k":2,"par":15,"sol":["DLLLLLL","WWWWWWL","LULLLLLUUUURRRR"]},{"r":"E#b.#S.|.#..#.a|.#..#..|.##.A.#|.#..#.#|.#..#.#|.B..#..","k":2,"par":17,"sol":["DDDLLUUUL","WDR","DDDLLDDDLLLUUUUUU"]},{"r":"...##.#.|...A.b#.|...#..B.|..##..#.|...#..#.|.###..#E|..a#..#.|.S.#.##.","k":2,"par":18,"sol":["WULUUUUURRRRR","WWWWWWWUR","ULUUUUURRRRDRRRDDD"]},{"r":"##......|E##.....|........|#.......|#######A|........|.#......|a.S...a.","k":2,"par":18,"sol":["WWWRRRR","WWWWWLL","UURRRRRUUULLLLLLLU"]},{"r":"E.#.a#..|..#.#...|..#...#.|.##.#...|.##.....|..#...S#|.###....|..A..#.a","k":2,"par":19,"sol":["UULULLUUR","WWWWWWDDR","UUDDDLLDLLLLUUUUUUU"]}],"daily":[{"r":"...#...#|#.##..#E|S#.###..|..a#..#.|...###..|...#....|#..A..#.|...#....","k":1,"par":16,"sol":["WWWDRR","DDDRDRRRURRURUUU"]},{"r":"E....##.|####B###|........|#.b.....|###A####|......#.|#..S...a|...#...#","k":2,"par":14,"sol":["RRRRWU","WWWUUUWL","WWWUUUURUULLLL"]},{"r":"....#E..|...##...|a.###...|....A...|.#..#...|.#..#..#|..#.#...|.#.S#...","k":1,"par":13,"sol":["UUUULLUL","WWWWUUUURRUUU"]},{"r":"##..#...|E#..#a#.|.#..#...|.#b.###.|.#..A...|.B..#...|.####..S|.##.#...","k":2,"par":17,"sol":["WUUWLWLLLUL","UUUULLU","WUUWLWLLLDLLLUUUU"]},{"r":"a.###E.|#..#..#|...#.#.|..##...|S..#.#.|.#.#.#.|...A.#.","k":1,"par":15,"sol":["UURUUL","WWDDRRRRUUUUURU"]},{"r":"#.......|#..#....|#....S.a|#####A##|b...#...|.#....##|####B###|......E.","k":2,"par":15,"sol":["RR","WWDDDLLULLL","WWWWWWWDDDLDDRR"]},{"r":"..#....|..A....|..#a...|.##....|..#.#..|..##..S|E.#..#.","k":1,"par":15,"sol":["UUUWLLL","UUUULLLLLDLDDDD"]},{"r":".....#.#|........|..a#a...|#......S|##A#####|...##...|#.......|..#...E#","k":2,"par":14,"sol":["LLLLLU","UUDLLL","WLLLLLDDDRDRRR"]},{"r":"..S..#..|...#...#|.a......|####A###|#.......|...#....|..#.....|.#....E.","k":1,"par":11,"sol":["WDDL","DDRRDDDDDRR"]},{"r":".#..A.#a|.#..#...|.B..#...|.#..#..#|.#.##...|.#..#...|.#.b#.#S|E#.##...","k":2,"par":25,"sol":["UULUUURU","UULUUULULLDDDLDDDR","WWWWWUULUUULULLDDLLLDDDDD"]},{"r":"#....S..|#.......|#.#.#...|....#.#.|....#a#.|##A#####|.#..E..#|..#.##..","k":1,"par":11,"sol":["WWWDDDD","DLLDDDLDDRR"]},{"r":"....E..|B######|.#.b###|.....##|###A###|S......|#....a.","k":2,"par":18,"sol":["RDRRRR","WWWWWWRRRUUU","WWWRRRUULLLUUURRRR"]},{"r":"..##....|.#.A..#.|...##...|#.##..a.|...##...|...#S..#|.E.#....|..##.#..","k":1,"par":14,"sol":["WWRUUR","RUUUULLLDLDDDD"]},{"r":"....E..|###B###|....#..|.b#....|####A##|a.#...S|.......","k":2,"par":18,"sol":["DLLLLLUL","WWWWWWLLUULULLD","WWWWWWWWWLLUULUUUR"]},{"r":"..E#.##|..#....|.......|####A##|.......|a#..#..|......S","k":1,"par":15,"sol":["LLLLLLU","WWWUULLUULLLUUR"]},{"r":".....E.#|........|#######A|...#....|a..#..S.|.##.....|.#......|....a...","k":2,"par":17,"sol":["DDDLLLLLLUUU","WWWWWWWDDDLL","WWWWWWWWWWURUULUL"]},{"r":"...#a...|..S.....|.......#|A#######|..#.....|.....#..|........|#..E#..#","k":1,"par":11,"sol":["RRU","DLLDDDDRDRR"]},{"r":"#..#E..|#..#...|#aS###.|a..A.#.|#..#...|...#...|...#...","k":2,"par":14,"sol":["DLL","UDL","UDDRRDRRUUUULL"]},{"r":".#...#.|.....E#|##A####|#..#.S.|....#..|.......|##.a#.#","k":1,"par":12,"sol":["WWDDLLD","DDLLULUUURRR"]},{"r":"..#.##.|..##b#E|a.#..#.|.S##.#.|..A..#.|.##..#.|#.#..B.","k":2,"par":15,"sol":["WDRRRUUU","UL","WWDRRDDRRRUUUUU"]},{"r":"#..#..#E|....##..|.......#|##A#####|....S...|.......#|....a...|..#...#.","k":1,"par":11,"sol":["DD","LLUURRRRURU"]},{"r":".##.###|S.#..BE|#.#..#.|..A..##|.##..#.|a##.b#.|####.#.","k":2,"par":13,"sol":["RDDLDD","WWWRDDRRDDR","WWWRDDRRUURRR"]},{"r":"..##...|##..E..|.......|A######|.....a.|#....##|S....#.","k":1,"par":14,"sol":["RUURRRR","WWWRUULUURRURR"]},{"r":"....E...|####B###|..#..b..|#..#....|#######A|..##....|Sa......|....#...","k":2,"par":16,"sol":["WRRRRURRRUUULL","WWWWWUDR","RRRRURRRUUULLLUU"]},{"r":"....#...|....#...|......E.|.#......|A#######|...S....|..a.....|..#....#","k":1,"par":12,"sol":["WDL","LLLUUURRRRRR"]},{"r":".a.a.#.|#..#.##|#.....S|######A|..#....|.E.....|.....#.","k":2,"par":15,"sol":["LLUULLL","WWLLUUL","WWWWWWWDDDLLLLL"]},{"r":".S..a..|.......|....#..|A######|...#.E.|...#...|.......","k":1,"par":14,"sol":["RRR","DDLDDDDRRRRUUR"]},{"r":".a##.S.#|.....#..|........|#####A##|........|#.b.....|###B####|#..E.##.","k":2,"par":14,"sol":["LDLLLU","WWLDDRDDDLLL","WWWLDDRDDDLLDD"]},{"r":"....#..E|....#...|....#...|...a#...|..S.#...|..#.#...|....A..#|....#...","k":1,"par":13,"sol":["UWR","RDDRRUUUUUURR"]},{"r":"..#.##..|.E......|B#######|..#...b.|........|#####A##|...a#...|.#...S..","k":2,"par":14,"sol":["LLU","WWWWWWUUUUR","WWUUULLLLULUUR"]},{"r":"...E...#|.....#..|........|......#.|####A###|.#...S..|a..#.#..|....#.#.","k":1,"par":12,"sol":["LLLDLL","WWWWWLUUUUUL"]},{"r":"E....#.|......#|#####A#|a.#S..#|#.....#|#.#a...|.......","k":2,"par":13,"sol":["DLLUL","WWWDD","WWWRRUULULLLL"]},{"r":"#.......|..#..E.#|#..#....|........|######A#|#...##S.|.......#|.a.#..#.","k":1,"par":12,"sol":["DLLLLDL","WWWWWWWUUUUL"]},{"r":"..#...##|..#...B.|a.A...#E|..#...#.|..##..#.|S.#..##.|..#b..#.|..#...#.","k":2,"par":15,"sol":["UUURRRDRDDDL","UUUWUD","UUUUDWRRRURRRRD"]},{"r":"#..A.#.|...#.##|#..#...|...##a.|...#S.#|...#...|.E.#.##","k":1,"par":15,"sol":["WWWWRU","RUULUULLDDDDDDL"]},{"r":".#.##.S|.#..A..|.#..#..|##.##.a|E#b##..|.B.##..|.#..##.","k":2,"par":13,"sol":["DDD","WWDLLLDLDD","WDLLLDLDDDLLU"]},{"r":".......#|.......E|##A#####|........|.....#..|a.#.....|....#...|.##..S..","k":1,"par":14,"sol":["LLULLUL","UULUULLUURRRRR"]},{"r":"#.....E|###B###|......#|.b.....|##A####|.......|.#.#a#S","k":2,"par":14,"sol":["WULLLLUUL","WULLD","ULLLLUUURUURRR"]},{"r":".....S..|#......#|......#.|........|.......a|A#######|..#..#..|.....E..","k":1,"par":17,"sol":["WWWDDDDRR","DDDDLLLLLDDDRRRRR"]},{"r":"E##..A.#|.##..#..|..#..#..|..#.###.|..#.##.S|..B.b#.a|..##.#..|#.##.#..","k":2,"par":22,"sol":["UUDDD","UUULULLDDLDDDR","WUUULULLDDLDDDLLUUULUU"]},{"r":"...#....|...#.E..|..a#....|#..####.|..##....|...#.#..|..SA....|...##...","k":1,"par":18,"sol":["ULUUUR","WWWWUDRRUURRRUUULL"]},{"r":".##.#.S|.#..##.|.#..#..|.#.##..|.#..#..|E#.bA..|.B..#.a","k":2,"par":13,"sol":["DDDDDDULLL","WWDDDDDD","DDDDDLLLDLLLU"]},{"r":".a..#...|....A..#|#...##.#|.#..#..#|....#..E|.#..#...|S..##...|.##.##..","k":1,"par":16,"sol":["UURRUUUUL","UUWRRUUURRRRDDDR"]},{"r":"..#..#.|.##..B.|..#.##.|.S#..#E|#.#b.#.|a.A..#.|..#..##","k":2,"par":14,"sol":["DDL","WWWUDDDRRU","DDWRRUUUURRRDD"]},{"r":".#.a.#.|.S..#..|.......|######A|...E...|.#..#.#|.###...","k":1,"par":11,"sol":["WWWRUR","DRRRRRDDLLL"]},{"r":"E....#.#|###B####|.....#..|#..b..##|....#...|##A#####|.S..#...|#..a....","k":2,"par":13,"sol":["DRR","WWWRUUUR","WWRUUUURUULLL"]},{"r":"...#...|..###..|#a.A...|...#...|#..#.#.|.#S#.#E|.###...","k":1,"par":11,"sol":["UUUL","WUUURRDRRDD"]},{"r":"......E|###B###|....#..|b.#..#.|####A##|.a...S.|...##..","k":2,"par":17,"sol":["LLLL","WWWLUULULLDL","WWWWWWWLUULUUURRR"]},{"r":".####...|.#.#.E..|..##...#|...#....|.###....|#..#..#.|...#.#..|Sa.A.##.","k":1,"par":11,"sol":["WR","RRRRUUUUUUR"]},{"r":".S.#.##a|#....#..|#....a.#|#.#..#..|#...#...|#####A##|....#...|.E....#.","k":2,"par":17,"sol":["DDRRRRRURU","WWWWDDRRRR","DDRRRRRDDLDDDLLLL"]},{"r":"...E...|......#|#A#####|..a#...|.....#.|.......|.....S.","k":1,"par":12,"sol":["WULULLU","ULULLULUUURR"]},{"r":".##E.#.|####B##|.....##|....b..|A######|....S.#|..a#...","k":2,"par":14,"sol":["WLLLLUURRRR","WLLD","LLLLUUURRRRUUL"]},{"r":"..#.S.#.|E##.#...|.##.....|..#...a.|#.A..#..|..#.....|..#...#.|.##.#...","k":1,"par":11,"sol":["RDDDR","LDDDDLLULUU"]},{"r":"....#...|#...#..#|..#.#...|....#..a|.##E#..#|.#.###S.|....A..a|....####","k":2,"par":15,"sol":["WDR","UUR","WDLLLLLLUUURRRD"]},{"r":"....#..#|.S..#...|...##...|.#..#.#.|..#.AE#.|....###.|....#...|.#a.#...","k":1,"par":11,"sol":["DLDDDDRRD","WWWWDRDRDRR"]},{"r":"..E....|######B|.b.....|.......|###A###|a.#...#|.....S.","k":2,"par":18,"sol":["LLLLUL","WWWWULLUUULL","WWWULLUUURRRUULLLL"]},{"r":"#..#...|..E#..S|...##..|.###.#.|...#.a.|...A..#|...##..","k":1,"par":16,"sol":["WWDDDL","DDDLDLLLULLUUURR"]},{"r":".a..##.|#...#E.|...S##.|.#a.#..|...##..|##..#..|#...A..","k":2,"par":15,"sol":["WWWWDL","WWUULL","DLDDDRRRUUURUUL"]},{"r":"..A....|..#....|..#.a.S|..#...#|.E#....|..#....|..#....","k":1,"par":11,"sol":["WWWLL","UULLLLLDDDD"]},{"r":"...E...|.......|A######|......#|a#.....|...#..#|...aS..","k":2,"par":13,"sol":["WLLULLU","WWWWWWL","UUULLLLUUURRR"]}]}

export const CAMPAIGN: LevelData[] = LEVELS.campaign
export const DAILY_LEVELS: LevelData[] = LEVELS.daily
export const CAMPAIGN_COUNT = CAMPAIGN.length
export const ENDLESS_PAGE_SIZE = 25

/** Highest internal level index. The visible level number is one more: 1 to 1,000,000. */
export const MAX_LEVEL_INDEX = 999_999
export const MAX_LEVEL_NUMBER = MAX_LEVEL_INDEX + 1

/** 1,234 -> "1,234". Used for level numbers in the interface. */
export const formatNumber = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

/** Picker pages: page 0 is the 15 hand-built levels, then pages of 25 generated levels. */
export const LEVEL_PAGE_COUNT = 1 + Math.ceil((MAX_LEVEL_NUMBER - CAMPAIGN_COUNT) / ENDLESS_PAGE_SIZE)

export function levelPage(level: number): number {
  return level < CAMPAIGN_COUNT ? 0 : 1 + Math.floor((level - CAMPAIGN_COUNT) / ENDLESS_PAGE_SIZE)
}

export function levelRange(page: number): { from: number; to: number } {
  const p = Math.max(0, Math.min(LEVEL_PAGE_COUNT - 1, page))
  if (p === 0) return { from: 0, to: CAMPAIGN_COUNT - 1 }
  const from = CAMPAIGN_COUNT + (p - 1) * ENDLESS_PAGE_SIZE
  return { from, to: Math.min(MAX_LEVEL_INDEX, from + ENDLESS_PAGE_SIZE - 1) }
}

export const dayNum = (d: Date): number =>
  Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH_UTC) / DAY_MS)

export interface Puzzle {
  w: number
  h: number
  c: string[]
  plates: Record<string, number[]>
  start: number
  exit: number
  k: number
  par: number
  sol: string[]
}

/** Rows: # wall, . floor, S start, E exit, a-d plates, A-D doors. A door opens while every plate of its letter is held. */
export function parse(lv: LevelData): Puzzle {
  const rows = lv.r.split('|')
  const h = rows.length
  const w = rows[0].length
  const c = rows.join('').split('')
  const plates: Record<string, number[]> = {}
  c.forEach((x, i) => {
    if (x >= 'a' && x <= 'd') (plates[x] = plates[x] || []).push(i)
  })
  return { w, h, c, plates, start: c.indexOf('S'), exit: c.indexOf('E'), k: lv.k, par: lv.par, sol: lv.sol }
}

export const openDoors = (L: Puzzle, pos: readonly number[]): string[] =>
  Object.keys(L.plates)
    .filter((p) => L.plates[p].every((i) => pos.includes(i)))
    .map((p) => p.toUpperCase())

export function move(L: Puzzle, p: number, key: Key, open: readonly string[]): number {
  const x = (p % L.w) + DX[key]
  const y = ((p / L.w) | 0) + DY[key]
  if (x < 0 || y < 0 || x >= L.w || y >= L.h) return p
  const q = y * L.w + x
  const t = L.c[q]
  return t === '#' || (t >= 'A' && t <= 'D' && !open.includes(t)) ? p : q
}

/** Everyone moves at once, using the doors that were open at the start of the tick. */
export const step = (L: Puzzle, pos: readonly number[], keys: readonly (string | undefined)[]): number[] => {
  const open = openDoors(L, pos)
  return pos.map((p, i) => move(L, p, (keys[i] || 'W') as Key, open))
}

/** Where everyone is after the presses so far; the last position is you. */
export function simulate(L: Puzzle, echoes: readonly string[], live: string): number[] {
  let pos = Array<number>(echoes.length + 1).fill(L.start)
  for (let t = 0; t < live.length; t++) {
    pos = step(L, pos, [...echoes.map((e) => e[t]), live[t]])
  }
  return pos
}

export const won = (L: Puzzle, echoes: readonly string[], live: string): boolean =>
  live.length > 0 && simulate(L, echoes, live)[echoes.length] === L.exit

export const stars = (L: Puzzle, ticks: number, hinted: boolean): number => {
  const n = ticks <= L.par ? 3 : ticks <= L.par + 5 ? 2 : 1
  return hinted ? Math.min(n, 2) : n
}

const at = (L: Puzzle, p: number): string => `row ${((p / L.w) | 0) + 1}, column ${(p % L.w) + 1}`

/** One sentence per actor plus the door state, used for the board label and screen reader status. */
export function describe(L: Puzzle, echoCount: number, pos: readonly number[], open: readonly string[]): string {
  const echoes = Array.from({ length: echoCount }, (_, i) => `Echo ${i + 1} at ${at(L, pos[i])}. `).join('')
  const doors = open.length ? `${open.length === 1 ? 'Door' : 'Doors'} ${open.join(' and ')} open.` : 'All doors closed.'
  return `You are at ${at(L, pos[echoCount])}. ${echoes}Exit at ${at(L, L.exit)}. ${doors}`
}

export const echoCountLabel = (k: number): string => (k === 1 ? 'One echo' : k === 2 ? 'Two echoes' : `${k} echoes`)

/* ------------------------------------------------------------------ */
/* Endless generator. Deterministic for a level number, so every visit */
/* to Level 412 is the same board.                                     */
/* ------------------------------------------------------------------ */

export interface GenParams {
  g: number
  N: number
  L: number
  k: number
  maxDepth: number
  m: number
  parts: number[]
}

export interface GeneratedLevel extends LevelData {
  level: number
  N: number
  W: number
  H: number
  g: number
  parts: number[]
  maxDepth: number
  m: number
  tries: number
  meta: { echoLens: number[] }
}

type Rng = () => number

function rngFrom(seed: number): Rng {
  let s = seed >>> 0
  return function () {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const ri = (rng: Rng, n: number): number => Math.floor(rng() * n)

function shuffle<T>(rng: Rng, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = ri(rng, i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Difficulty for a generated level. `level` is the zero-based internal index, so 15 is the visible Level 16. */
export function paramsFor(level: number): GenParams {
  const g = level - 15
  // Base grid 9..15: one step every 10 levels.
  const N = 9 + Math.min(6, Math.floor((g - 1) / 10))
  // Main path 22..60: one step every two levels.
  const L = Math.min(60, 22 + Math.floor((g - 1) / 2))
  const maxDepth = Math.min(5, 3 + Math.floor((g - 1) / 24))
  let k: number
  let parts: number[]
  if (g <= 15) {
    k = 2
    parts = g % 5 === 0 ? [2] : [1, 1]
  } else if (g <= 35) {
    k = 3
    const cyc = [[1, 1, 1], [2, 1], [1, 2], [3]]
    parts = cyc[(g - 16) % cyc.length]
  } else if (g <= 60) {
    k = 4
    const cyc = [[1, 1, 1, 1], [2, 1, 1], [1, 2, 1], [1, 1, 2], [2, 2], [3, 1]]
    parts = cyc[(g - 36) % cyc.length]
  } else if (g <= 95) {
    k = 5
    const cyc = [[2, 1, 1, 1], [1, 2, 1, 1], [2, 2, 1], [3, 1, 1], [2, 1, 2], [1, 3, 1], [2, 3], [3, 2]]
    parts = cyc[(g - 61) % cyc.length]
  } else if (g <= 135) {
    k = 6
    const cyc = [
      [2, 2, 1, 1],
      [2, 1, 2, 1],
      [1, 2, 1, 2],
      [2, 2, 2],
      [3, 1, 1, 1],
      [2, 1, 3],
      [3, 2, 1],
      [2, 3, 1],
      [3, 1, 2],
      [3, 3],
      [4, 1, 1],
    ]
    parts = cyc[(g - 96) % cyc.length]
  } else if (g <= 185) {
    k = 7
    const cyc = [
      [2, 2, 2, 1],
      [2, 2, 1, 2],
      [2, 1, 2, 2],
      [1, 2, 2, 2],
      [3, 2, 1, 1],
      [2, 3, 1, 1],
      [3, 1, 2, 1],
      [3, 1, 1, 2],
      [2, 3, 2],
      [3, 3, 1],
      [4, 1, 1, 1],
    ]
    parts = cyc[(g - 136) % cyc.length]
  } else {
    k = 8
    const cyc = [
      [2, 2, 2, 2],
      [3, 2, 2, 1],
      [2, 3, 2, 1],
      [2, 2, 3, 1],
      [3, 3, 1, 1],
      [3, 2, 1, 2],
      [2, 3, 1, 2],
      [4, 2, 1, 1],
      [3, 2, 3],
      [2, 2, 1, 3],
      [4, 1, 2, 1],
      [3, 4, 1],
    ]
    parts = cyc[(g - 186) % cyc.length]
  }
  const m = Math.min(14, 4 + Math.floor((g - 1) / 8))
  return { g, N, L, k, maxDepth, m, parts }
}

function genPath(N: number, L: number, rng: Rng): number[] | null {
  const floor = new Uint8Array(N * N)
  const path: number[] = []
  const idx = (x: number, y: number) => y * N + x
  const inB = (x: number, y: number) => x >= 0 && y >= 0 && x < N && y < N
  const starts: number[] = []
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (x === 0 || y === 0 || x === N - 1 || y === N - 1) starts.push(idx(x, y))
    }
  }
  shuffle(rng, starts)
  let budget = 30000
  function valid(x: number, y: number, px: number, py: number): boolean {
    if (!inB(x, y)) return false
    const i = idx(x, y)
    if (floor[i]) return false
    for (const k of DIRS) {
      const nx = x + DX[k]
      const ny = y + DY[k]
      if (!inB(nx, ny)) continue
      const ni = idx(nx, ny)
      if (floor[ni] && !(nx === px && ny === py)) return false
    }
    return true
  }
  function dfs(x: number, y: number): boolean {
    if (path.length === L + 1) return true
    if (budget-- <= 0) return false
    const opts: [number, number][] = []
    for (const k of DIRS) {
      const nx = x + DX[k]
      const ny = y + DY[k]
      if (valid(nx, ny, x, y)) opts.push([nx, ny])
    }
    shuffle(rng, opts)
    for (const [nx, ny] of opts) {
      const i = idx(nx, ny)
      floor[i] = 1
      path.push(i)
      if (dfs(nx, ny)) return true
      floor[i] = 0
      path.pop()
    }
    return false
  }
  for (const s of starts) {
    const sx = s % N
    const sy = (s / N) | 0
    floor[s] = 1
    path.length = 0
    path.push(s)
    budget = 20000
    if (dfs(sx, sy)) return path
    floor[s] = 0
  }
  return null
}

function dirOf(a: number, b: number, N: number): Dir {
  const ax = a % N
  const ay = (a / N) | 0
  const bx = b % N
  const by = (b / N) | 0
  if (bx === ax + 1) return 'R'
  if (bx === ax - 1) return 'L'
  if (by === ay + 1) return 'D'
  return 'U'
}

/** Carves an induced path of `len` new cells leaving `from`, never touching existing floor except at `from`. */
function carveChain(from: number, len: number, N: number, floorSet: Set<number>, rng: Rng): number[] | null {
  const trial: number[] = []
  const trialSet = new Set<number>()
  const canStep = (prev: number, x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= N || y >= N) return false
    const i = y * N + x
    if (floorSet.has(i) || trialSet.has(i)) return false
    for (const k of DIRS) {
      const nx = x + DX[k]
      const ny = y + DY[k]
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue
      const ni = ny * N + nx
      if (ni === prev) continue
      if (floorSet.has(ni) || trialSet.has(ni)) return false
    }
    return true
  }
  const dfs = (prev: number, left: number): boolean => {
    if (left === 0) return true
    const x = prev % N
    const y = (prev / N) | 0
    const opts: number[] = []
    for (const k of DIRS) {
      const nx = x + DX[k]
      const ny = y + DY[k]
      if (canStep(prev, nx, ny)) opts.push(ny * N + nx)
    }
    shuffle(rng, opts)
    for (const ni of opts) {
      trial.push(ni)
      trialSet.add(ni)
      if (dfs(ni, left - 1)) return true
      trial.pop()
      trialSet.delete(ni)
    }
    return false
  }
  return dfs(from, len) ? trial.slice() : null
}

export function makeLevel(level: number, seedBase = 0): GeneratedLevel | null {
  const P = paramsFor(level)
  const seed = (Math.imul(level + 1, 2654435761) ^ seedBase) >>> 0
  for (let attempt = 0; attempt < 200; attempt++) {
    const rng = rngFrom((seed + attempt * 97) >>> 0)
    const G = P.parts.length
    interface Group {
      count: number
      color: string
      door: string
      maxD: number
      depths: number[]
    }
    const groups: Group[] = P.parts.map((count, gi) => ({
      count,
      color: PLATE_CHARS[gi],
      door: DOOR_CHARS[gi],
      maxD: 0,
      depths: [],
    }))
    for (const grp of groups) {
      for (let j = 0; j < grp.count; j++) {
        const d = 1 + ri(rng, P.maxDepth)
        grp.depths.push(d)
        if (d > grp.maxD) grp.maxD = d
      }
    }
    // Gate colors: first occurrence of each group in order, then repeats.
    const gateSeq = groups.map((_, i) => i)
    while (gateSeq.length < P.m) {
      let gi = ri(rng, G)
      if (G > 1 && gi === gateSeq[gateSeq.length - 1]) gi = (gi + 1 + ri(rng, G - 1)) % G
      gateSeq.push(gi)
    }
    // First gate of each group, spaced so its plate branches fit before it.
    const firstG: number[] = []
    for (let c = 0; c < G; c++) {
      const grp = groups[c]
      const base = grp.maxD + 2 + (grp.count - 1) + ri(rng, 2)
      firstG.push(c === 0 ? base : firstG[c - 1] + base)
    }
    const lastFirst = firstG[G - 1]
    if (lastFirst > P.L - 2) continue
    const repeats = P.m - G
    const gatePos = [...firstG]
    if (repeats > 0) {
      const maxPos = P.L - 1
      const per = Math.max(1, Math.floor((P.L - lastFirst) / (repeats + 1)))
      let ok = true
      for (let r = 0; r < repeats; r++) {
        const prev = gatePos[gatePos.length - 1]
        const minP = prev + 2
        const maxP = maxPos - (repeats - 1 - r) * 2
        if (minP > maxP) {
          ok = false
          break
        }
        gatePos.push(minP + ri(rng, Math.min(maxP, minP + per) - minP + 1))
      }
      if (!ok) continue
    }
    const gates = gatePos.map((pos, i) => ({ pos, group: gateSeq[i] }))

    const path = genPath(P.N, P.L, rng)
    if (!path) continue
    const N = P.N
    const floorSet = new Set(path)

    const branchCells: { attach: number; attachCell: number; cells: number[]; group: number; d: number }[] = []
    let branchOk = true
    for (let c = 0; c < G && branchOk; c++) {
      const lo = c === 0 ? 0 : firstG[c - 1] + 1
      for (const want of groups[c].depths) {
        let found: { b: number; d: number; cells: number[] } | null = null
        // Try the planned depth first, then shorter ones if space is tight.
        for (let d = want; d >= 1 && !found; d--) {
          const hi = firstG[c] - 1 - d
          if (lo > hi) continue
          const cands: number[] = []
          for (let b = lo; b <= hi; b++) cands.push(b)
          // Attaching after S itself is slightly nicer when there is a choice.
          shuffle(rng, cands)
          cands.sort((a, b) => (a === 0 ? 1 : 0) - (b === 0 ? 1 : 0))
          for (const b of cands) {
            const cells = carveChain(path[b], d, N, floorSet, rng)
            if (cells) {
              found = { b, d, cells }
              break
            }
          }
        }
        if (!found) {
          branchOk = false
          break
        }
        for (const cell of found.cells) floorSet.add(cell)
        branchCells.push({
          attach: found.b,
          attachCell: path[found.b],
          cells: found.cells,
          group: c,
          d: found.d,
        })
      }
    }
    if (!branchOk) continue

    // Decorative dead ends.
    const twigCount = Math.min(7, 2 + Math.floor(P.g / 7))
    const twigCells: number[] = []
    const usedAttach = new Set(branchCells.map((bc) => bc.attach))
    for (let tw = 0; tw < twigCount; tw++) {
      for (let q = 0; q < 8; q++) {
        const b = 1 + ri(rng, P.L - 2)
        if (gatePos.includes(b) || usedAttach.has(b)) continue
        const len = 1 + ri(rng, 2)
        const cells = carveChain(path[b], len, N, floorSet, rng)
        if (cells) {
          cells.forEach((cell) => {
            floorSet.add(cell)
            twigCells.push(cell)
          })
          break
        }
      }
    }

    // Build the grid.
    const grid = Array<string>(N * N).fill('#')
    const dirsPath: Dir[] = []
    for (let i = 1; i <= P.L; i++) dirsPath.push(dirOf(path[i - 1], path[i], N))
    for (let i = 0; i <= P.L; i++) grid[path[i]] = '.'
    for (const g of gates) grid[path[g.pos]] = groups[g.group].door
    grid[path[0]] = 'S'
    grid[path[P.L]] = 'E'
    for (const bc of branchCells) {
      for (const cell of bc.cells) grid[cell] = '.'
      grid[bc.cells[bc.cells.length - 1]] = groups[bc.group].color
    }
    for (const cell of twigCells) grid[cell] = '.'

    const echoes = branchCells.map((bc) => {
      const keys: string[] = dirsPath.slice(0, bc.attach)
      let prev = bc.attachCell
      for (const cell of bc.cells) {
        keys.push(dirOf(prev, cell, N))
        prev = cell
      }
      return keys.join('')
    })
    // Crop to the bounding box of the carved cells.
    let minX = N
    let maxX = -1
    let minY = N
    let maxY = -1
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (grid[y * N + x] !== '#') {
          if (x < minX) minX = x
          if (x > maxX) maxX = x
          if (y < minY) minY = y
          if (y > maxY) maxY = y
        }
      }
    }
    const rows: string[] = []
    for (let y = minY; y <= maxY; y++) rows.push(grid.slice(y * N + minX, y * N + maxX + 1).join(''))
    const lv: LevelData = { r: rows.join('|'), k: P.k, par: P.L, sol: [...echoes, dirsPath.join('')] }
    const err = verifyLevel(lv)
    if (err) continue
    return {
      level,
      N,
      W: maxX - minX + 1,
      H: maxY - minY + 1,
      g: P.g,
      parts: P.parts,
      maxDepth: P.maxDepth,
      m: P.m,
      tries: attempt,
      ...lv,
      meta: { echoLens: echoes.map((e) => e.length) },
    }
  }
  return null
}

export function verifyLevel(lv: LevelData): string | null {
  const L = parse(lv)
  const k = lv.k
  const rows = lv.r.split('|')
  if (!rows.every((r) => r.length === L.w)) return 'bad row width'
  if (L.sol.length !== k + 1) return 'sol len'
  if (k !== Object.values(L.plates).reduce((a, b) => a + b.length, 0)) return 'plates != k'
  if (L.start < 0 || L.exit < 0) return 'no S/E'
  if (L.c.some((ch) => !'#.SEabcdABCD'.includes(ch))) return 'bad char'
  const echoes: string[] = []
  for (let i = 0; i <= k; i++) {
    const live = L.sol[i]
    if (typeof live !== 'string' || live.length < 1 || live.length > MAX_TICKS || /[^UDLRW]/.test(live)) {
      return `bad sol ${i}`
    }
    let pos = Array<number>(echoes.length + 1).fill(L.start)
    for (let t = 0; t < live.length; t++) {
      pos = step(L, pos, [...echoes.map((e) => e[t]), live[t]])
      const lp = pos[echoes.length]
      if (i < k) {
        if (lp === L.exit) return `echo ${i + 1} phase hits exit at tick ${t}`
      } else {
        if (lp === L.exit && t < live.length - 1) return `final hits exit early at ${t}`
        if (t === live.length - 1 && lp !== L.exit) return 'final not at exit'
      }
    }
    if (i < k) {
      if (!Object.values(L.plates).flat().includes(pos[echoes.length])) return 'echo not on plate'
      echoes.push(live)
    }
  }
  const pos = simulate(L, L.sol.slice(0, k), L.sol[k])
  if (pos[k] !== L.exit) return 'not solved'
  const bfs = (blockDoors: boolean): number => {
    const dist = Array<number>(L.w * L.h).fill(-1)
    const q = [L.start]
    dist[L.start] = 0
    for (let qi = 0; qi < q.length; qi++) {
      const p = q[qi]
      const x = p % L.w
      const y = (p / L.w) | 0
      for (const key of DIRS) {
        const nx = x + DX[key]
        const ny = y + DY[key]
        if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h) continue
        const ni = ny * L.w + nx
        if (dist[ni] >= 0) continue
        const t = L.c[ni]
        if (t === '#' || (blockDoors && t >= 'A' && t <= 'D')) continue
        dist[ni] = dist[p] + 1
        q.push(ni)
      }
    }
    return dist[L.exit]
  }
  if (bfs(false) !== lv.par) return `par mismatch bfs=${bfs(false)} par=${lv.par}`
  if (bfs(true) >= 0) return 'exit reachable without doors'
  return null
}

/** Deterministic endless level. The first pass matches `makeLevel(level)`; later salts are only a safety net. */
export function generateLevel(level: number): GeneratedLevel {
  for (let salt = 0; salt < 256; salt++) {
    const lv = salt === 0 ? makeLevel(level, 0) : makeLevel(level, Math.imul(salt, 0x9e3779b9))
    if (lv) return lv
  }
  for (let salt = 257; ; salt++) {
    const lv = makeLevel(level, Math.imul(salt, 0x9e3779b9) ^ 0x5bd1e995)
    if (lv) return lv
  }
}

const rawCache = new Map<number, LevelData>()
const puzzleCache = new Map<number, Puzzle>()

export const validLevelIndex = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= MAX_LEVEL_INDEX

/** Echo count for a level, available without generating its board. */
export function levelK(level: number): number {
  if (level < CAMPAIGN_COUNT) return CAMPAIGN[level].k
  return paramsFor(level).k
}

export function getLevelData(level: number): LevelData {
  if (level < CAMPAIGN_COUNT) return CAMPAIGN[level]
  const hit = rawCache.get(level)
  if (hit) return hit
  const generated = generateLevel(level)
  rawCache.set(level, generated)
  return generated
}

export function getPuzzle(level: number): Puzzle {
  const hit = puzzleCache.get(level)
  if (hit) return hit
  const puzzle = parse(getLevelData(level))
  puzzleCache.set(level, puzzle)
  return puzzle
}

const dailyCache: (Puzzle | undefined)[] = []

export const dailyIndex = (day: number): number =>
  ((day % DAILY_LEVELS.length) + DAILY_LEVELS.length) % DAILY_LEVELS.length

export function getDailyPuzzle(day: number): Puzzle {
  const idx = dailyIndex(day)
  let puzzle = dailyCache[idx]
  if (!puzzle) {
    puzzle = parse(DAILY_LEVELS[idx])
    dailyCache[idx] = puzzle
  }
  return puzzle
}

/* ------------------------------------------------------------------ */
/* Runs, save file and statistics                                      */
/* ------------------------------------------------------------------ */

export type GameMode = 'daily' | 'levels'

export interface Run {
  echoes: string[]
  live: string
  hinted: number
  done: boolean
}

export interface DailyRun extends Run {
  day: number
  stars?: number
}

export interface Stats {
  solved: number
  streak: number
  best: number
  lastWin: number | null
}

export interface EchoSave {
  level: number
  stars: Record<string, number>
  cur: Run
  daily: DailyRun
  stats: Stats
  seen: boolean
  mode: GameMode
}

export const freshRun = (): Run => ({ echoes: [], live: '', hinted: 0, done: false })
export const freshDaily = (day: number): DailyRun => ({ day, ...freshRun() })

export function defaultSave(day: number): EchoSave {
  return {
    level: 0,
    stars: {},
    cur: freshRun(),
    daily: freshDaily(day),
    stats: { solved: 0, streak: 0, best: 0, lastWin: null },
    seen: false,
    mode: 'levels',
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0
const isStarCount = (v: unknown): v is number => v === 1 || v === 2 || v === 3
const isLevelKey = (key: string): boolean => /^(0|[1-9]\d*)$/.test(key) && validLevelIndex(Number(key))

const okKeys = (s: unknown): s is string =>
  typeof s === 'string' && s.length <= MAX_TICKS && /^[UDLRW]*$/.test(s)

function okRun(r: unknown, k: number): r is Record<string, unknown> & { echoes: string[]; live: string } {
  return (
    isRecord(r) &&
    Array.isArray(r.echoes) &&
    r.echoes.length <= k &&
    r.echoes.every(okKeys) &&
    okKeys(r.live)
  )
}

function cleanRun(r: Record<string, unknown> & { echoes: string[]; live: string }, k: number): Run {
  return {
    echoes: r.echoes.slice(0, k),
    live: r.live,
    hinted: isCount(r.hinted) ? Math.min(r.hinted, k + 1) : 0,
    done: r.done === true,
  }
}

/** Reads a stored save, keeping only well-formed values. Anything missing or broken falls back to defaults. */
export function loadSave(raw: string | null, day: number): EchoSave {
  const save = defaultSave(day)
  let o: unknown
  try {
    o = JSON.parse(raw || 'null')
  } catch {
    return save
  }
  if (!isRecord(o)) return save

  if (validLevelIndex(o.level)) save.level = o.level
  if (isRecord(o.stars)) {
    for (const [key, value] of Object.entries(o.stars)) {
      if (isLevelKey(key) && isStarCount(value)) save.stars[key] = value
    }
  }
  const k = levelK(save.level)
  if (okRun(o.cur, k)) save.cur = cleanRun(o.cur, k)

  const daily = o.daily
  if (isRecord(daily) && daily.day === day && okRun(daily, getDailyPuzzle(day).k)) {
    save.daily = { ...cleanRun(daily, getDailyPuzzle(day).k), day }
    if (isStarCount(daily.stars)) save.daily.stars = daily.stars
    else if (save.daily.done) save.daily.stars = stars(getDailyPuzzle(day), save.daily.live.length, save.daily.hinted > 0)
  }

  if (isRecord(o.stats) && Number.isFinite(o.stats.solved)) {
    const st = o.stats
    save.stats = {
      solved: isCount(st.solved) ? st.solved : 0,
      streak: isCount(st.streak) ? st.streak : 0,
      best: isCount(st.best) ? st.best : 0,
      lastWin: isCount(st.lastWin) ? st.lastWin : null,
    }
  }
  save.seen = !!o.seen
  save.mode = o.mode === 'daily' ? 'daily' : 'levels'
  return save
}

/** Records today's daily win at most once, keeping the streak across consecutive days. */
export function recordDailyWin(stats: Stats, day: number): Stats {
  if (stats.lastWin === day) return stats
  const streak = stats.lastWin === day - 1 ? stats.streak + 1 : 1
  return {
    solved: stats.solved + 1,
    streak,
    best: Math.max(stats.best, streak),
    lastWin: day,
  }
}

export function liveStreak(stats: Stats, today: number): number {
  return stats.lastWin !== null && stats.lastWin < today - 1 ? 0 : stats.streak
}

export function levelStats(starMap: Record<string, number>): { cleared: number; stars: number; perfect: number } {
  const values = Object.values(starMap)
  return {
    cleared: values.length,
    stars: values.reduce((a, b) => a + b, 0),
    perfect: values.filter((v) => v === 3).length,
  }
}

export function shareText(day: number, daily: DailyRun, par: number): string {
  const echoes = daily.echoes.length
  return `VoidLab Echo #${day + 1}\n${daily.stars ?? 0} of 3 stars: ${daily.live.length} steps (par ${par}), ${echoes} ${echoes === 1 ? 'echo' : 'echoes'}`
}
