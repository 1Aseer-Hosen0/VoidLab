'use client'

import { useEffect, useRef, useState } from 'react'
import { Icon } from '@/components/shared/icons'
import {
  canCopyImage,
  canNativeShare,
  copyShareImage,
  copyShareText,
  defaultShareUrl,
  downloadSharePng,
  nativeShareCard,
  renderShareCard,
  socialShareUrl,
  type RenderedCard,
  type ShareFormat,
  type SharePayload,
  type SocialPlatform,
} from './share-card'
import './share-modal.css'

interface ShareModalProps {
  payload: SharePayload | null
  onClose: () => void
}

export function ShareModal({ payload, onClose }: ShareModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const [format, setFormat] = useState<ShareFormat>('square')
  const [card, setCard] = useState<RenderedCard | null>(null)
  const [rendering, setRendering] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [supportsNative, setSupportsNative] = useState(false)
  const [supportsCopyImg, setSupportsCopyImg] = useState(false)
  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const say = (msg: string) => {
    setStatus(msg)
    if (statusTimer.current) clearTimeout(statusTimer.current)
    statusTimer.current = setTimeout(() => setStatus(''), 4000)
  }

  useEffect(() => {
    setSupportsNative(canNativeShare())
    setSupportsCopyImg(canCopyImage())
    return () => {
      if (statusTimer.current) clearTimeout(statusTimer.current)
    }
  }, [])

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (payload) {
      if (!d.open) d.showModal()
    } else if (d.open) {
      d.close()
    }
  }, [payload])

  useEffect(() => {
    if (!payload) {
      setCard(null)
      setError('')
      setStatus('')
      return
    }
    let cancelled = false
    setRendering(true)
    setError('')
    renderShareCard(payload, format)
      .then((rendered) => {
        if (cancelled) return
        setCard(rendered)
      })
      .catch(() => {
        if (cancelled) return
        setError('Could not generate the result image in this browser.')
      })
      .finally(() => {
        if (!cancelled) setRendering(false)
      })
    return () => {
      cancelled = true
    }
  }, [payload, format])

  const handleSave = () => {
    if (!card) return
    downloadSharePng(card.blob, card.filename)
    say(`Saved ${format === 'story' ? 'Story (9:16)' : 'Post (1:1)'} PNG to your device.`)
  }

  const handleNativeShare = async () => {
    if (!payload || !card) return
    const result = await nativeShareCard(payload, card.file)
    if (result === 'shared') say('Shared via your device share sheet.')
    else if (result === 'unsupported') {
      downloadSharePng(card.blob, card.filename)
      say('Direct sharing is unavailable here. Saved PNG instead.')
    }
  }

  const handleCopyImage = async () => {
    if (!card) return
    const ok = await copyShareImage(card.blob)
    say(ok ? 'PNG image copied. Paste it anywhere.' : 'Could not copy image. Use Save PNG instead.')
  }

  const handleCopyText = async () => {
    if (!payload) return
    const ok = await copyShareText(payload.text)
    say(ok ? 'Result text copied.' : 'Could not copy the text.')
  }

  const handleInstagram = async () => {
    if (!payload || !card) return
    downloadSharePng(card.blob, card.filename)
    const copied = await copyShareText(payload.text)
    say(
      copied
        ? 'PNG saved & caption copied. Open Instagram and select the image from your gallery.'
        : 'PNG saved. Open Instagram and select the image from your gallery.',
    )
  }

  const handleSocial = async (platform: SocialPlatform, label: string) => {
    if (!payload) return
    const url = payload.shareUrl ?? defaultShareUrl(payload.slug)
    const target = socialShareUrl(platform, payload.text, url)
    if (platform === 'linkedin' || platform === 'facebook') {
      const copied = await copyShareText(payload.text)
      window.open(target, '_blank', 'noopener,noreferrer')
      say(
        copied
          ? `Opened ${label}. Caption copied — attach your saved PNG if you like.`
          : `Opened ${label}. Save PNG to attach the image to your post.`,
      )
      return
    }
    window.open(target, '_blank', 'noopener,noreferrer')
    say(`Opened ${label} share composer.`)
  }

  return (
    <dialog
      ref={ref}
      className="vs-dlg"
      aria-labelledby="vs-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="cut vs-frame">
        <div className="in">
          <div className="vs-head">
            <div>
              <h2 id="vs-title">Share result</h2>
              <p className="vs-sub">Save as a PNG image or post straight to social media.</p>
            </div>
            <button type="button" className="vs-x" aria-label="Close share dialog" onClick={onClose}>
              <Icon name="x" />
            </button>
          </div>

          <div className="vs-format" role="group" aria-label="Image size">
            <button
              type="button"
              className="chip"
              aria-pressed={format === 'square'}
              onClick={() => setFormat('square')}
            >
              Post (1:1)
            </button>
            <button
              type="button"
              className="chip"
              aria-pressed={format === 'story'}
              onClick={() => setFormat('story')}
            >
              Story (9:16)
            </button>
          </div>

          <div className={`vs-preview${format === 'story' ? ' story' : ''}`}>
            {card ? (
              <img
                src={card.dataUrl}
                alt={`${payload?.gameName ?? 'VoidLab'} result card (${card.width} by ${card.height})`}
                width={card.width}
                height={card.height}
              />
            ) : error ? (
              <p className="vs-err">{error}</p>
            ) : (
              <p className="vs-wait">{rendering ? 'Rendering PNG preview…' : ''}</p>
            )}
          </div>

          <div className="vs-primary">
            <button type="button" className="btn pri" onClick={handleSave} disabled={!card || rendering}>
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
              </svg>
              Save PNG
            </button>
            {supportsNative && (
              <button type="button" className="btn" onClick={() => void handleNativeShare()} disabled={!card || rendering}>
                <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M16 5l-4-3-4 3M12 2v12M6 11v8a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-8" />
                </svg>
                Share image
              </button>
            )}
          </div>

          <div className="vs-socials" role="group" aria-label="Share on social platforms">
            <button type="button" className="vs-soc" onClick={() => void handleInstagram()} disabled={!card || rendering}>
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                <rect x="4" y="4" width="16" height="16" rx="4" />
                <circle cx="12" cy="12" r="3.5" />
                <circle cx="17" cy="7" r=".8" fill="currentColor" stroke="none" />
              </svg>
              <span>Instagram</span>
            </button>
            <button type="button" className="vs-soc" onClick={() => void handleSocial('facebook', 'Facebook')}>
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M14 20v-7h2.5l.5-3H14V8.5c0-1 .4-1.5 1.5-1.5H17V4h-2.5C12 4 11 5.5 11 8v2H8.5v3H11v7" />
              </svg>
              <span>Facebook</span>
            </button>
            <button type="button" className="vs-soc" onClick={() => void handleSocial('linkedin', 'LinkedIn')}>
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 10v8M7 6.8v.1M11 18v-8M11 13.5c0-2 1.2-3.5 3-3.5s3 1.3 3 3.5V18" />
              </svg>
              <span>LinkedIn</span>
            </button>
            <button type="button" className="vs-soc" onClick={() => void handleSocial('x', 'X')}>
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 4l14 16M19 4L5 20" />
              </svg>
              <span>X</span>
            </button>
            <button type="button" className="vs-soc" onClick={() => void handleSocial('whatsapp', 'WhatsApp')}>
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 19l1.3-3.8A7.5 7.5 0 1 1 9 18z" />
              </svg>
              <span>WhatsApp</span>
            </button>
          </div>

          <div className="vs-utils">
            {supportsCopyImg && (
              <button type="button" className="btn" onClick={() => void handleCopyImage()} disabled={!card || rendering}>
                Copy image
              </button>
            )}
            <button type="button" className="btn" onClick={() => void handleCopyText()} disabled={!payload}>
              Copy text
            </button>
            <button type="button" className="btn vs-close" onClick={onClose}>
              Done
            </button>
          </div>

          <p className={`vs-status${status ? ' on' : ''}`} role="status" aria-live="polite">
            {status || '\u00a0'}
          </p>
        </div>
      </div>
    </dialog>
  )
}
