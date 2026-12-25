/* VoidLab share card generator (HTML5 Canvas) + native/social/clipboard share helpers.
 * Zero external dependencies, zero fake stats, aligned strictly with DESIGN.md tokens. */

export type ShareFormat = 'square' | 'story'

export type WordleCell = 'c' | 'p' | 'a'

export interface ShareStat {
  label: string
  value: string
  accent?: boolean
}

export type ShareVisual =
  | { kind: 'wordle'; rows: WordleCell[][] }
  | { kind: 'stars'; count: number; total?: number }
  | { kind: 'merge'; board: number[] } // 16 row-major tile values (0 = empty)

export interface SharePayload {
  slug: string
  gameName: string
  modeLabel: string
  headline: string
  heroValue: string
  heroLabel?: string
  subtitle?: string
  badge?: string
  stats: ShareStat[]
  visual?: ShareVisual
  text: string
  shareUrl?: string
}

export interface RenderedCard {
  blob: Blob
  dataUrl: string
  file: File
  filename: string
  width: number
  height: number
}

export type SocialPlatform = 'x' | 'linkedin' | 'facebook' | 'whatsapp'

const COLORS = {
  bg: '#0B0E0B',
  s1: '#111611',
  s2: '#171E17',
  s3: '#202920',
  line: '#293329',
  acc: '#C5F946',
  accs: '#29391B',
  tx: '#F2F5EF',
  tx2: '#9DA69A',
  tx3: '#6F796D',
  ok: '#72D6A0',
  bad: '#F07171',
} as const

const FONT_FALLBACK = '"Chakra Petch", ui-sans-serif, system-ui, sans-serif'

const MERGE_COLORS: Record<number, { bg: string; fg: string }> = {
  0: { bg: '#171E17', fg: '#6F796D' },
  2: { bg: '#1C261C', fg: '#B9C3B6' },
  4: { bg: '#243224', fg: '#D4DCD1' },
  8: { bg: '#33501F', fg: '#E9F6CC' },
  16: { bg: '#3F6420', fg: '#F0FAD8' },
  32: { bg: '#55801F', fg: '#0B0E0B' },
  64: { bg: '#6F9E22', fg: '#0B0E0B' },
  128: { bg: '#8DBD2B', fg: '#0B0E0B' },
  256: { bg: '#A9DB38', fg: '#0B0E0B' },
  512: { bg: '#C5F946', fg: '#0B0E0B' },
  1024: { bg: '#DFFF8A', fg: '#0B0E0B' },
  2048: { bg: '#F2F5EF', fg: '#0B0E0B' },
}

let logoPromise: Promise<HTMLImageElement | null> | null = null

function loadLogo(): Promise<HTMLImageElement | null> {
  if (logoPromise) return logoPromise
  logoPromise = new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = '/logo/voidlab-wordmark.png'
  })
  return logoPromise
}

function getFontFamily(display: boolean): string {
  try {
    const varName = display ? '--font-chakra-display' : '--font-chakra'
    const raw = getComputedStyle(document.documentElement).getPropertyValue(varName).trim()
    return raw ? `${raw}, ${FONT_FALLBACK}` : FONT_FALLBACK
  } catch {
    return FONT_FALLBACK
  }
}

function chamferPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cut: number) {
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + w - cut, y)
  ctx.lineTo(x + w, y + cut)
  ctx.lineTo(x + w, y + h)
  ctx.lineTo(x + cut, y + h)
  ctx.lineTo(x, y + h - cut)
  ctx.closePath()
}

function drawStarPolygon(ctx: CanvasRenderingContext2D, cx: number, cy: number, outer: number, inner: number) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5
    const r = i % 2 === 0 ? outer : inner
    const px = cx + Math.cos(angle) * r
    const py = cy + Math.sin(angle) * r
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text
  let out = text
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxW) out = out.slice(0, -1)
  return `${out}…`
}

function drawWordleGrid(
  ctx: CanvasRenderingContext2D,
  rows: WordleCell[][],
  centerX: number,
  topY: number,
  maxH: number,
  maxW: number,
) {
  const rowCount = Math.max(1, rows.length)
  const cols = 5
  const gap = 12
  const tileFromH = Math.floor((maxH - gap * (rowCount - 1)) / rowCount)
  const tileFromW = Math.floor((maxW - gap * (cols - 1)) / cols)
  const tile = Math.max(36, Math.min(72, tileFromH, tileFromW))
  const gridW = cols * tile + (cols - 1) * gap
  const gridH = rowCount * tile + (rowCount - 1) * gap
  const startX = centerX - gridW / 2
  const startY = topY + (maxH - gridH) / 2
  const cut = Math.max(6, Math.round(tile * 0.14))

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r]
    for (let c = 0; c < cols; c++) {
      const state = row[c] ?? 'a'
      const x = startX + c * (tile + gap)
      const y = startY + r * (tile + gap)
      chamferPath(ctx, x, y, tile, tile, cut)
      if (state === 'c') {
        ctx.fillStyle = COLORS.acc
        ctx.fill()
      } else if (state === 'p') {
        ctx.fillStyle = COLORS.accs
        ctx.fill()
        ctx.strokeStyle = COLORS.acc
        ctx.lineWidth = 2
        ctx.stroke()
        // Bottom bar indicator matching VoidLab Wordle CSS
        const barW = tile * 0.56
        const barH = Math.max(5, tile * 0.1)
        ctx.fillStyle = COLORS.acc
        ctx.fillRect(x + (tile - barW) / 2, y + tile - barH - Math.max(6, tile * 0.12), barW, barH)
      } else {
        ctx.fillStyle = COLORS.s3
        ctx.fill()
        ctx.strokeStyle = COLORS.line
        ctx.lineWidth = 2
        ctx.stroke()
      }
    }
  }
}

function drawStarsVisual(
  ctx: CanvasRenderingContext2D,
  count: number,
  total: number,
  centerX: number,
  topY: number,
  boxH: number,
) {
  const safeTotal = Math.max(1, total)
  const spacing = 112
  const cy = topY + boxH / 2
  const startX = centerX - ((safeTotal - 1) * spacing) / 2

  for (let i = 0; i < safeTotal; i++) {
    const cx = startX + i * spacing
    const filled = i < count
    drawStarPolygon(ctx, cx, cy, 42, 18)
    ctx.fillStyle = filled ? COLORS.acc : COLORS.s2
    ctx.fill()
    ctx.strokeStyle = filled ? COLORS.acc : COLORS.line
    ctx.lineWidth = 3
    ctx.stroke()
  }
}

function drawMergeMiniBoard(
  ctx: CanvasRenderingContext2D,
  board: number[],
  centerX: number,
  topY: number,
  maxH: number,
  displayFont: string,
) {
  const size = Math.min(maxH, 320)
  const gap = 10
  const pad = 12
  const tile = (size - pad * 2 - gap * 3) / 4
  const bx = centerX - size / 2
  const by = topY + (maxH - size) / 2

  chamferPath(ctx, bx, by, size, size, 18)
  ctx.fillStyle = COLORS.s2
  ctx.fill()
  ctx.strokeStyle = COLORS.line
  ctx.lineWidth = 2
  ctx.stroke()

  for (let i = 0; i < 16; i++) {
    const col = i % 4
    const row = Math.floor(i / 4)
    const v = board[i] ?? 0
    const palette = MERGE_COLORS[v] ?? { bg: COLORS.tx, fg: COLORS.bg }
    const x = bx + pad + col * (tile + gap)
    const y = by + pad + row * (tile + gap)
    chamferPath(ctx, x, y, tile, tile, 8)
    ctx.fillStyle = palette.bg
    ctx.fill()

    if (v > 0) {
      const digits = String(v).length
      const fSize = digits >= 5 ? 16 : digits === 4 ? 19 : digits === 3 ? 23 : 27
      ctx.font = `italic 700 ${fSize}px ${displayFont}`
      ctx.fillStyle = palette.fg
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(v), x + tile / 2, y + tile / 2 + 1)
    }
  }
}

export function defaultShareUrl(slug: string): string {
  try {
    return `${window.location.origin}/games/${slug}`
  } catch {
    return ''
  }
}

function shareFooterLabel(url: string): string {
  if (!url) return 'VoidLab'
  try {
    const u = new URL(url)
    return `${u.host}${u.pathname}`
  } catch {
    return url
  }
}

function buildFilename(payload: SharePayload, format: ShareFormat): string {
  const safeSlug = payload.slug.replace(/[^a-z0-9-]+/gi, '-').toLowerCase()
  const stamp = new Date().toISOString().slice(0, 10)
  return `voidlab-${safeSlug}-${format}-${stamp}.png`
}

export async function renderShareCard(payload: SharePayload, format: ShareFormat = 'square'): Promise<RenderedCard> {
  const width = 1080
  const height = format === 'story' ? 1920 : 1080
  const isStory = format === 'story'

  if (document.fonts?.ready) {
    try {
      await document.fonts.ready
    } catch {}
  }
  const logo = await loadLogo()
  const bodyFont = getFontFamily(false)
  const displayFont = getFontFamily(true)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context unavailable')

  // Base background
  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, width, height)

  // Architectural grid background (matches VoidLab hero)
  const gridStep = 48
  ctx.strokeStyle = COLORS.line
  ctx.lineWidth = 1
  ctx.globalAlpha = 0.28
  ctx.beginPath()
  for (let gx = 0; gx <= width; gx += gridStep) {
    ctx.moveTo(gx, 0)
    ctx.lineTo(gx, height)
  }
  for (let gy = 0; gy <= height; gy += gridStep) {
    ctx.moveTo(0, gy)
    ctx.lineTo(width, gy)
  }
  ctx.stroke()
  ctx.globalAlpha = 1

  // Outer chamfered card frame
  const padX = isStory ? 64 : 56
  const padY = isStory ? 128 : 56
  const cardX = padX
  const cardY = padY
  const cardW = width - padX * 2
  const cardH = height - padY * 2
  const innerPad = isStory ? 64 : 56
  const contentX = cardX + innerPad
  const contentW = cardW - innerPad * 2
  const centerX = width / 2

  chamferPath(ctx, cardX, cardY, cardW, cardH, 34)
  ctx.fillStyle = COLORS.s1
  ctx.fill()
  ctx.strokeStyle = COLORS.line
  ctx.lineWidth = 2.5
  ctx.stroke()

  // Crisp top-left & bottom-right lime accent ticks
  ctx.strokeStyle = COLORS.acc
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(cardX, cardY + 72)
  ctx.lineTo(cardX, cardY)
  ctx.lineTo(cardX + 72, cardY)
  ctx.moveTo(cardX + cardW - 72, cardY + cardH)
  ctx.lineTo(cardX + cardW, cardY + cardH)
  ctx.lineTo(cardX + cardW, cardY + cardH - 72)
  ctx.stroke()

  // Header: VoidLab wordmark + mode tag
  const headerY = cardY + innerPad
  if (logo) {
    const logoH = isStory ? 34 : 30
    const logoW = (logo.naturalWidth / Math.max(1, logo.naturalHeight)) * logoH
    ctx.drawImage(logo, contentX, headerY, logoW, logoH)
  } else {
    ctx.font = `italic 700 ${isStory ? 34 : 30}px ${displayFont}`
    ctx.fillStyle = COLORS.acc
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText('VOIDLAB', contentX, headerY)
  }

  // Mode chip (right side)
  ctx.font = `600 ${isStory ? 24 : 21}px ${bodyFont}`
  const modeText = payload.modeLabel
  const modeW = Math.min(contentW * 0.55, ctx.measureText(modeText).width + 36)
  const modeH = isStory ? 46 : 40
  const modeX = contentX + contentW - modeW
  const modeY = headerY - 5
  chamferPath(ctx, modeX, modeY, modeW, modeH, 9)
  ctx.fillStyle = COLORS.s2
  ctx.fill()
  ctx.strokeStyle = COLORS.line
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = COLORS.tx
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(truncateText(ctx, modeText, modeW - 24), modeX + modeW / 2, modeY + modeH / 2 + 1)

  // Divider under header
  const divTopY = headerY + (isStory ? 74 : 62)
  ctx.strokeStyle = COLORS.line
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(contentX, divTopY)
  ctx.lineTo(contentX + contentW, divTopY)
  ctx.stroke()

  // Footer area bounds
  const footerH = isStory ? 110 : 88
  const footerDivY = cardY + cardH - innerPad - footerH
  ctx.strokeStyle = COLORS.line
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(contentX, footerDivY)
  ctx.lineTo(contentX + contentW, footerDivY)
  ctx.stroke()

  const shareUrl = payload.shareUrl ?? defaultShareUrl(payload.slug)
  const linkLabel = shareFooterLabel(shareUrl)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.font = `600 ${isStory ? 25 : 22}px ${bodyFont}`
  ctx.fillStyle = COLORS.tx
  ctx.fillText(truncateText(ctx, linkLabel, contentW * 0.72), contentX, footerDivY + 26)
  ctx.font = `400 ${isStory ? 22 : 19}px ${bodyFont}`
  ctx.fillStyle = COLORS.tx2
  ctx.fillText('One platform. Countless ways to play.', contentX, footerDivY + (isStory ? 64 : 58))

  // Right-side footer lime bar accent
  ctx.fillStyle = COLORS.acc
  ctx.fillRect(contentX + contentW - 44, footerDivY + 34, 44, 6)

  // Body layout region between divTopY and footerDivY
  const bodyTop = divTopY + (isStory ? 84 : 44)
  const bodyBottom = footerDivY - (isStory ? 72 : 38)
  const bodyH = bodyBottom - bodyTop

  // Compute block heights so body stays balanced vertically in both 1:1 and 9:16
  const hasBadge = !!payload.badge
  const hasSubtitle = !!payload.subtitle
  const hasVisual = !!payload.visual
  const statCount = Math.max(0, Math.min(4, payload.stats.length))
  const statsH = statCount > 0 ? (isStory ? 156 : 124) : 0
  const visualH = !hasVisual
    ? 0
    : payload.visual?.kind === 'wordle'
      ? Math.min(isStory ? 440 : 280, Math.max(180, payload.visual.rows.length * (isStory ? 76 : 48)))
      : payload.visual?.kind === 'stars'
        ? isStory ? 120 : 96
        : isStory ? 340 : 248

  const gameNameH = isStory ? 46 : 38
  const headlineH = isStory ? 74 : 56
  const heroH = isStory ? 168 : 126
  const badgeH = hasBadge ? (isStory ? 54 : 44) : 0
  const subH = hasSubtitle ? (isStory ? 42 : 34) : 0
  const gapTitle = isStory ? 18 : 12
  const gapHero = isStory ? 28 : 18
  const gapVisual = hasVisual ? (isStory ? 54 : 26) : 0
  const gapStats = statCount > 0 ? (isStory ? 60 : 28) : 0

  const totalStackH =
    gameNameH +
    gapTitle +
    headlineH +
    (hasBadge ? badgeH + 18 : 0) +
    gapHero +
    heroH +
    (hasSubtitle ? subH + 12 : 0) +
    gapVisual +
    visualH +
    gapStats +
    statsH

  let cursorY = bodyTop + Math.max(0, (bodyH - totalStackH) / 2)

  // Game name label
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.font = `600 ${isStory ? 34 : 28}px ${bodyFont}`
  ctx.fillStyle = COLORS.tx2
  ctx.fillText(payload.gameName, centerX, cursorY)
  cursorY += gameNameH + gapTitle

  // Headline (italic 700 display)
  ctx.font = `italic 700 ${isStory ? 64 : 50}px ${displayFont}`
  ctx.fillStyle = COLORS.tx
  ctx.fillText(truncateText(ctx, payload.headline, contentW), centerX, cursorY)
  cursorY += headlineH

  // Optional badge
  if (hasBadge && payload.badge) {
    cursorY += 18
    ctx.font = `600 ${isStory ? 24 : 20}px ${bodyFont}`
    const bw = Math.min(contentW - 40, ctx.measureText(payload.badge).width + 44)
    const bh = isStory ? 44 : 38
    const bx = centerX - bw / 2
    chamferPath(ctx, bx, cursorY, bw, bh, 8)
    ctx.fillStyle = COLORS.accs
    ctx.fill()
    ctx.strokeStyle = COLORS.acc
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = COLORS.acc
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(payload.badge, centerX, cursorY + bh / 2 + 1)
    cursorY += badgeH
  }

  // Hero stat value
  cursorY += gapHero
  const heroMaxW = contentW - 24
  let heroFontSize = isStory ? 132 : 104
  ctx.font = `italic 700 ${heroFontSize}px ${displayFont}`
  while (heroFontSize > 52 && ctx.measureText(payload.heroValue).width > heroMaxW) {
    heroFontSize -= 6
    ctx.font = `italic 700 ${heroFontSize}px ${displayFont}`
  }
  ctx.fillStyle = COLORS.acc
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillText(payload.heroValue, centerX, cursorY)
  cursorY += heroFontSize + 10

  if (payload.heroLabel) {
    ctx.font = `500 ${isStory ? 25 : 21}px ${bodyFont}`
    ctx.fillStyle = COLORS.tx2
    ctx.fillText(payload.heroLabel, centerX, cursorY)
    cursorY += isStory ? 34 : 28
  } else {
    cursorY += Math.max(0, heroH - heroFontSize - 10)
  }

  if (hasSubtitle && payload.subtitle) {
    cursorY += 12
    ctx.font = `500 ${isStory ? 26 : 22}px ${bodyFont}`
    ctx.fillStyle = COLORS.tx2
    ctx.fillText(truncateText(ctx, payload.subtitle, contentW), centerX, cursorY)
    cursorY += subH
  }

  // Optional game visual (Wordle grid / Signal & Echo stars / 2048 board)
  if (payload.visual) {
    cursorY += gapVisual
    if (payload.visual.kind === 'wordle') {
      drawWordleGrid(ctx, payload.visual.rows, centerX, cursorY, visualH, contentW - 40)
    } else if (payload.visual.kind === 'stars') {
      drawStarsVisual(ctx, payload.visual.count, payload.visual.total ?? 3, centerX, cursorY, visualH)
    } else if (payload.visual.kind === 'merge') {
      drawMergeMiniBoard(ctx, payload.visual.board, centerX, cursorY, visualH, displayFont)
    }
    cursorY += visualH
  }

  // Stat boxes row
  if (statCount > 0) {
    cursorY += gapStats
    const visibleStats = payload.stats.slice(0, 4)
    const gap = 16
    const boxW = (contentW - gap * (visibleStats.length - 1)) / visibleStats.length
    const boxH = statsH

    for (let i = 0; i < visibleStats.length; i++) {
      const st = visibleStats[i]
      const bx = contentX + i * (boxW + gap)
      const by = cursorY
      chamferPath(ctx, bx, by, boxW, boxH, 14)
      ctx.fillStyle = COLORS.s2
      ctx.fill()
      ctx.strokeStyle = st.accent ? COLORS.acc : COLORS.line
      ctx.lineWidth = 2
      ctx.stroke()

      let valSize = isStory ? 48 : 40
      ctx.font = `italic 700 ${valSize}px ${displayFont}`
      while (valSize > 24 && ctx.measureText(st.value).width > boxW - 24) {
        valSize -= 4
        ctx.font = `italic 700 ${valSize}px ${displayFont}`
      }
      ctx.fillStyle = st.accent ? COLORS.acc : COLORS.tx
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(st.value, bx + boxW / 2, by + boxH * 0.42)

      ctx.font = `500 ${isStory ? 21 : 18}px ${bodyFont}`
      ctx.fillStyle = COLORS.tx2
      ctx.fillText(truncateText(ctx, st.label, boxW - 20), bx + boxW / 2, by + boxH * 0.74)
    }
  }

  const filename = buildFilename(payload, format)
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode PNG'))), 'image/png')
  })
  const dataUrl = canvas.toDataURL('image/png')
  const file = new File([blob], filename, { type: 'image/png' })
  return { blob, dataUrl, file, filename, width, height }
}

export function downloadSharePng(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export async function copyShareText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {}
  try {
    // When a modal <dialog> is open, the temporary textarea must live inside it to receive selection.
    const host = document.querySelector('dialog[open]') || document.body
    const prev = document.activeElement as HTMLElement | null
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.setAttribute('aria-hidden', 'true')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    host.appendChild(ta)
    ta.focus()
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    prev?.focus?.()
    return ok
  } catch {
    return false
  }
}

export function canCopyImage(): boolean {
  return typeof ClipboardItem !== 'undefined' && typeof navigator !== 'undefined' && !!navigator.clipboard?.write
}

export async function copyShareImage(blob: Blob): Promise<boolean> {
  if (!canCopyImage()) return false
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    return true
  } catch {
    return false
  }
}

export function canNativeShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function'
}

export async function nativeShareCard(
  payload: SharePayload,
  file: File,
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (!canNativeShare()) return 'unsupported'
  const url = payload.shareUrl ?? defaultShareUrl(payload.slug)
  const shareText = payload.text
  try {
    const fileData: ShareData = { files: [file], title: `VoidLab ${payload.gameName}`, text: shareText }
    if (navigator.canShare?.(fileData)) {
      await navigator.share(fileData)
      return 'shared'
    }
    await navigator.share({ title: `VoidLab ${payload.gameName}`, text: shareText, url })
    return 'shared'
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
    return 'unsupported'
  }
}

export function socialShareUrl(platform: SocialPlatform, text: string, url: string): string {
  const encText = encodeURIComponent(text)
  const encUrl = encodeURIComponent(url)
  switch (platform) {
    case 'x':
      return `https://twitter.com/intent/tweet?text=${encText}${url ? `&url=${encUrl}` : ''}`
    case 'linkedin':
      return `https://www.linkedin.com/sharing/share-offsite/?url=${encUrl || encText}`
    case 'facebook':
      return `https://www.facebook.com/sharer/sharer.php?u=${encUrl || encText}&quote=${encText}`
    case 'whatsapp':
      return `https://wa.me/?text=${encodeURIComponent(url ? `${text}\n${url}` : text)}`
  }
}
