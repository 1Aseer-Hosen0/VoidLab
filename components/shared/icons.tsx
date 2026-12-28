export type IconName =
  | 'void'
  | 'sun'
  | 'play'
  | 'grid'
  | 'chart'
  | 'set'
  | 'search'
  | 'shuffle'
  | 'clock'
  | 'x'
  | 'hint'
  | 'help'
  | 'back'
  | 'ok'
  | 'no'
  | 'undo'
  | 'reset'
  | 'erase'
  | 'pen'
  | 'flame'
  | 'cup'
  | 'pause'
  | 'plus'
  | 'flag'
  | 'mine'
  | 'left'
  | 'right'
  | 'eye'
  | 'eye-off'
  | 'arrow-left'

export function IconSprite() {
  return (
    <svg style={{ display: 'none' }} aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <symbol id="i-void" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2" /><ellipse cx="12" cy="12" rx="9.5" ry="4.3" transform="rotate(-28 12 12)" /></symbol>
        <symbol id="i-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" /></symbol>
        <symbol id="i-play" viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z" /></symbol>
        <symbol id="i-grid" viewBox="0 0 24 24"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /></symbol>
        <symbol id="i-chart" viewBox="0 0 24 24"><path d="M4 20v-9M10 20V4M16 20v-6M2 20h20" /></symbol>
        <symbol id="i-set" viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6" /></symbol>
        <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></symbol>
        <symbol id="i-shuffle" viewBox="0 0 24 24"><path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3" /></symbol>
        <symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></symbol>
        <symbol id="i-x" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></symbol>
        <symbol id="i-hint" viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.7 1 1.5 1 2.5h6c0-1 .2-1.8 1-2.5A6 6 0 0 0 12 3z" /></symbol>
        <symbol id="i-help" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M9.2 9.2a2.8 2.8 0 1 1 4.4 2.4c-1 .6-1.6 1.2-1.6 2.4M12 17.2h.01" /></symbol>
        <symbol id="i-back" viewBox="0 0 24 24"><path d="M9 6h11v12H9l-5-6zM12 10l4 4M16 10l-4 4" /></symbol>
        <symbol id="i-ok" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></symbol>
        <symbol id="i-no" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></symbol>
        <symbol id="i-undo" viewBox="0 0 24 24"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" /></symbol>
        <symbol id="i-reset" viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5" /></symbol>
        <symbol id="i-erase" viewBox="0 0 24 24"><path d="M4 15l9-9a2 2 0 0 1 3 0l3 3a2 2 0 0 1 0 3l-6 6H8zM9 10l6 6M12 21h8" /></symbol>
        <symbol id="i-pen" viewBox="0 0 24 24"><path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3" /></symbol>
        <symbol id="i-flame" viewBox="0 0 24 24"><path d="M12 3c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-4 2-5 0 2 1 3 2 3 0-3 0-6 1-9z" /></symbol>
        <symbol id="i-cup" viewBox="0 0 24 24"><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4v2a3 3 0 0 0 4 3M16 6h4v2a3 3 0 0 1-4 3M12 13v4M8 20h8M10 17h4" /></symbol>
        <symbol id="i-pause" viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" /></symbol>
        <symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></symbol>
        <symbol id="i-flag" viewBox="0 0 24 24"><path fill="currentColor" d="M6 3v18M6 4h12l-4 4.5L18 13H6z" /></symbol>
        <symbol id="i-mine" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="currentColor" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3" /></symbol>
        <symbol id="i-left" viewBox="0 0 24 24"><path d="M5 12a7 7 0 1 0 2-5M5 3v5h5" /></symbol>
        <symbol id="i-right" viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2-5M19 3v5h-5" /></symbol>
        <symbol id="i-eye" viewBox="0 0 24 24"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" /><circle cx="12" cy="12" r="2.6" /></symbol>
        <symbol id="i-eye-off" viewBox="0 0 24 24"><path d="M4 4l16 16M9.8 6.3A9.7 9.7 0 0 1 12 6c6 0 9.5 6 9.5 6a15.6 15.6 0 0 1-3.3 3.8M6.2 8.1A16.3 16.3 0 0 0 2.5 12s3.5 6 9.5 6c1.2 0 2.3-.2 3.3-.6" /><path d="M10.2 10.2a2.6 2.6 0 0 0 3.6 3.6" /></symbol>
        <symbol id="i-arrow-left" viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6" /></symbol>
      </defs>
    </svg>
  )
}

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="i" aria-hidden="true">
      <use href={`#i-${name}`} />
    </svg>
  )
}
