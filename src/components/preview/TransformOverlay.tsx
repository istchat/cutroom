import React, { useRef, useState } from 'react'
import { useEditor } from '../../store'
import { frameLayout } from '../../lib/render'
import type { Clip } from '../../types'

/**
 * Direct manipulation over the picture: drag the box to move, the corners to
 * size, the knob above it to turn. Geometry comes from the renderer's own
 * layout for the frame it just drew, so the box sits exactly on the pixels.
 */
export default function TransformOverlay({ clip, frame, tick }: { clip: Clip; frame: { w: number; h: number }; tick?: number }) {
  const updateClip = useEditor((s) => s.updateClip)
  // tick changes whenever a draw moved this clip, which re-reads the layout
  void tick
  const box = frameLayout.get(clip.id)
  const [drag, setDrag] = useState<null | { mode: 'move' | 'scale' | 'turn'; startX: number; startY: number; t: Clip['transform'] }>(null)
  const root = useRef<HTMLDivElement>(null)
  if (!box) return null

  // everything is in percentages of the picture, so the box follows the canvas
  // at any size without a single measurement
  const left = ((box.cx - box.w / 2) / frame.w) * 100
  const top = ((box.cy - box.h / 2) / frame.h) * 100
  const w = Math.max(2, (box.w / frame.w) * 100)
  const h = Math.max(2, (box.h / frame.h) * 100)

  const point = (e: React.PointerEvent) => {
    const r = root.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / Math.max(1, r.width)) * frame.w, y: ((e.clientY - r.top) / Math.max(1, r.height)) * frame.h }
  }
  const scaleOf = () => {
    const r = root.current!.getBoundingClientRect()
    return Math.max(1, r.width) / frame.w
  }

  const start = (mode: 'move' | 'scale' | 'turn') => (e: React.PointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    try {
      ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    } catch {
      /* a pointer the browser does not know: the drag still works */
    }
    setDrag({ mode, startX: e.clientX, startY: e.clientY, t: { ...clip.transform } })
  }

  const move = (e: React.PointerEvent) => {
    if (!drag) return
    const k = scaleOf()
    const dx = (e.clientX - drag.startX) / k
    const dy = (e.clientY - drag.startY) / k
    const t = drag.t
    if (drag.mode === 'move') {
      updateClip(clip.id, { transform: { ...t, x: Math.round(t.x + dx), y: Math.round(t.y + dy) } })
      return
    }
    const p = point(e)
    const ox = p.x - box.cx
    const oy = p.y - box.cy
    if (drag.mode === 'turn') {
      let deg = (Math.atan2(oy, ox) * 180) / Math.PI + 90
      const near = Math.round(deg / 45) * 45
      if (Math.abs(deg - near) < 4) deg = near
      updateClip(clip.id, { transform: { ...t, rotation: Math.round(deg) } })
      return
    }
    // scale: compare the pointer's distance from the centre with the box's own
    // half-diagonal, so a turned box still sizes along its own axes
    const half = Math.hypot(box.w / 2, box.h / 2) || 1
    const dist = Math.hypot(ox, oy) || 1
    const ratio = Math.max(0.05, Math.min(12, dist / half))
    const scale = Math.max(0.05, Math.min(8, Math.round(t.scale * ratio * 100) / 100))
    updateClip(clip.id, { transform: { ...t, scale } })
  }

  const end = (e: React.PointerEvent) => {
    if (!drag) return
    try {
      ;(e.target as HTMLElement).releasePointerCapture?.(e.pointerId)
    } catch {
      /* nothing captured */
    }
    setDrag(null)
  }

  const corner = 'absolute h-4 w-4 rounded-full border-2 border-white bg-accent shadow'
  return (
    <div
      ref={root}
      data-transform-overlay={clip.id}
      className="absolute inset-0 touch-none"
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div
        data-transform-box={clip.id}
        onPointerDown={start('move')}
        className="absolute cursor-move border-2 border-accent/90"
        style={{
          left: `${left}%`,
          top: `${top}%`,
          width: `${w}%`,
          height: `${h}%`,
          transform: `rotate(${box.rot}deg)`,
          transformOrigin: 'center',
        }}
      >
        <div data-handle="nw" onPointerDown={start('scale')} className={corner} style={{ left: -8, top: -8, cursor: 'nwse-resize' }} />
        <div data-handle="ne" onPointerDown={start('scale')} className={corner} style={{ right: -8, top: -8, cursor: 'nesw-resize' }} />
        <div data-handle="sw" onPointerDown={start('scale')} className={corner} style={{ left: -8, bottom: -8, cursor: 'nesw-resize' }} />
        <div data-handle="se" onPointerDown={start('scale')} className={corner} style={{ right: -8, bottom: -8, cursor: 'nwse-resize' }} />
        <div
          data-handle="turn"
          onPointerDown={start('turn')}
          title="turn"
          className="absolute left-1/2 h-5 w-5 -translate-x-1/2 rounded-full border-2 border-white bg-ink-900 shadow"
          style={{ top: -34, cursor: 'grab' }}
        />
        <div className="absolute left-1/2 h-[26px] w-px -translate-x-1/2 bg-accent/70" style={{ top: -26 }} />
      </div>
    </div>
  )
}
