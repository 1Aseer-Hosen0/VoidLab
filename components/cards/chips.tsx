import type { CSSProperties } from 'react'

export const CHIP_VALUES = [10, 50, 100, 500] as const
const DENOMS = [...CHIP_VALUES].sort((a, b) => b - a)

export function ChipButton({ value, disabled, onAdd, shortcut }: { value: number; disabled?: boolean; onAdd: (v: number) => void; shortcut?: string }) {
  return (
    <button
      type="button"
      className={`casino-chip c${value}`}
      data-v={value}
      disabled={disabled}
      onClick={() => onAdd(value)}
      aria-label={`Add ${value}`}
      aria-keyshortcuts={shortcut}
    />
  )
}

/** Breaks an amount into casino chips and stacks them, largest at the bottom. */
export function ChipStack({ amount, max = 8 }: { amount: number; max?: number }) {
  const chips: number[] = []
  let rest = amount
  for (const d of DENOMS) {
    while (rest >= d && chips.length < 60) {
      rest -= d
      chips.push(d)
    }
  }
  const shown = chips.slice(0, max)
  return (
    <span className="cstack" style={{ '--n': shown.length } as CSSProperties} aria-hidden="true">
      {shown.map((d, i) => (
        <i key={i} className={`casino-chip c${d}`} data-v={d} style={{ '--i': i } as CSSProperties} />
      ))}
    </span>
  )
}
