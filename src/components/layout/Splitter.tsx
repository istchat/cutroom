import React, { useRef } from 'react'

/**
 * A draggable divider between two panes. It reports the movement since the last
 * pointer event, so the owner can clamp its own size and never has to know where
 * the drag started.
 */
export default function Splitter({
  dir,
  onDrag,
  label,
}: {
  dir: 'x' | 'y'
  onDrag: (delta: number) => void
  label: string
}) {
  const last = useRef(0)
  const active = useRef(false)

  const down = (e: React.PointerEvent) => {
    e.preventDefault()
    last.current = dir === 'x' ? e.clientX : e.clientY
    active.current = true
    const move = (ev: PointerEvent) => {
      if (!active.current) return
      const now = dir === 'x' ? ev.clientX : ev.clientY
      const d = now - last.current
      if (!d) return
      last.current = now
      onDrag(d)
    }
    const up = () => {
      active.current = false
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    document.body.style.cursor = dir === 'x' ? 'col-resize' : 'row-resize'
    document.body.style.userSelect = 'none'
  }

  return (
    <div
      role="separator"
      aria-orientation={dir === 'x' ? 'vertical' : 'horizontal'}
      aria-label={label}
      onPointerDown={down}
      onDoubleClick={() => onDrag(Number.NaN)}
      className={
        dir === 'x'
          ? 'group relative w-[6px] shrink-0 cursor-col-resize bg-ink-900 hover:bg-accent/40 active:bg-accent/70'
          : 'group relative h-[6px] shrink-0 cursor-row-resize bg-ink-900 hover:bg-accent/40 active:bg-accent/70'
      }
    >
      <div
        className={
          dir === 'x'
            ? 'pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-ink-700 group-hover:bg-accent'
            : 'pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-ink-700 group-hover:bg-accent'
        }
      />
    </div>
  )
}
