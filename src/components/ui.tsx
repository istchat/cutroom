import React, { useState } from 'react'

export function Row({ label, children, hint }: { label?: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 py-[5px]">
      {label !== undefined && <div className="w-[74px] shrink-0 text-[11px] text-neutral-400">{label}</div>}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{children}</div>
      {hint && <div className="text-[10px] text-neutral-500 w-8 text-right">{hint}</div>}
    </div>
  )
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 0.01,
  onChange,
  format,
  trailing,
}: {
  label?: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
  format?: (v: number) => string
  /** a small control that belongs to this row, such as a keyframe button */
  trailing?: React.ReactNode
}) {
  return (
    <Row label={label}>
      <input
        type="range"
        className="h-6 flex-1 min-w-0"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
      <input
        type="number"
        className="w-[62px] rounded bg-ink-800 px-1.5 py-1 text-[11px] text-neutral-200 outline-none border border-ink-700 focus:border-accent"
        value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
        step={step}
        onChange={(e) => {
          const v = parseFloat(e.target.value)
          if (!isNaN(v)) onChange(v)
        }}
      />
      {format && <span className="w-8 text-[10px] text-neutral-500">{format(value)}</span>}
      {trailing}
    </Row>
  )
}

export function Num({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
}: {
  label?: string
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
}) {
  return (
    <Row label={label}>
      <input
        type="number"
        className="w-full rounded bg-ink-800 px-2 py-1 text-[11px] text-neutral-200 outline-none border border-ink-700 focus:border-accent"
        value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const v = parseFloat(e.target.value)
          if (!isNaN(v)) onChange(v)
        }}
      />
    </Row>
  )
}

export function Color({ label, value, onChange }: { label?: string; value: string; onChange: (v: string) => void }) {
  return (
    <Row label={label}>
      <input type="color" className="h-7 w-9 rounded" value={value.startsWith('#') ? value : '#000000'} onChange={(e) => onChange(e.target.value)} />
      <input
        className="flex-1 rounded bg-ink-800 px-2 py-1 text-[11px] text-neutral-200 outline-none border border-ink-700 focus:border-accent"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </Row>
  )
}

export function Select({
  label,
  value,
  onChange,
  options,
  dir,
}: {
  label?: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  dir?: 'ltr' | 'rtl'
}) {
  return (
    <Row label={label}>
      <select
        dir={dir}
        className="w-full rounded bg-ink-800 px-2 py-1 text-[11px] text-neutral-200 outline-none border border-ink-700 focus:border-accent"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Row>
  )
}

export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className={`flex items-center justify-between rounded px-2 py-1.5 text-[11px] w-full border ${
        value ? 'border-accent/60 bg-accent/10 text-accent-300' : 'border-ink-700 bg-ink-800 text-neutral-300'
      }`}
    >
      <span>{label}</span>
      <span className={`h-3 w-6 rounded-full ${value ? 'bg-accent' : 'bg-ink-600'} relative`}>
        <span className={`absolute top-0.5 h-2 w-2 rounded-full bg-white transition-all ${value ? 'left-3.5' : 'left-0.5'}`} />
      </span>
    </button>
  )
}

export function Btn({
  children,
  onClick,
  active,
  title,
  disabled,
  className = '',
  size = 'md',
}: {
  children: React.ReactNode
  onClick?: () => void
  active?: boolean
  title?: string
  disabled?: boolean
  className?: string
  size?: 'sm' | 'md'
}) {
  return (
    <button
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md border transition-colors select-none ${
        size === 'sm' ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
      } ${
        active
          ? 'border-accent/70 bg-accent/15 text-accent-300'
          : 'border-ink-700 bg-ink-800 text-neutral-300 hover:bg-ink-750 hover:text-white'
      } ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'} ${className}`}
    >
      {children}
    </button>
  )
}

export function Section({
  title,
  children,
  defaultOpen = true,
  alwaysOpen = false,
  open: openProp,
  onToggle,
  hideWhenClosed = false,
}: {
  title: string
  children: React.ReactNode
  defaultOpen?: boolean
  alwaysOpen?: boolean
  /** controlled by the caller, which is how the desktop inspector shows one tool at a time */
  open?: boolean
  onToggle?: () => void
  /** render nothing at all when closed, so a tab strip can be the only control */
  hideWhenClosed?: boolean
}) {
  const [openState, setOpenState] = useState(defaultOpen)
  // a phone tool sheet is one panel already: a collapsed section inside it is a
  // header with nothing under it, so callers can pin it open
  const open = alwaysOpen || (openProp !== undefined ? openProp : openState)
  if (hideWhenClosed && !open) return null
  const setOpen = (v: boolean) => {
    if (alwaysOpen) return
    if (onToggle) onToggle()
    else setOpenState(v)
  }
  return (
    <div className="border-b border-ink-800">
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-neutral-400 hover:text-neutral-200"
      >
        <span>{title}</span>
        <span className={`transition-transform text-[9px] ${open ? 'rotate-90' : ''}`}>▶</span>
      </button>
      {open && <div className="px-3 pb-3">{children}</div>}
    </div>
  )
}

export function Modal({ children, onClose, width = 'max-w-lg' }: { children: React.ReactNode; onClose: () => void; width?: string }) {
  // close only when the press started and ended on the backdrop: a dialog that opens
  // under the pointer was closing itself on the same click that opened it
  const downOnBackdrop = React.useRef(false)
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onMouseDown={(e) => {
        downOnBackdrop.current = e.target === e.currentTarget
      }}
      onMouseUp={(e) => {
        if (downOnBackdrop.current && e.target === e.currentTarget) onClose()
        downOnBackdrop.current = false
      }}
    >
      <div
        className={`max-h-[calc(100dvh-2rem)] w-full overflow-y-auto overscroll-contain ${width} rounded-xl border border-ink-700 bg-ink-900 shadow-2xl`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}
