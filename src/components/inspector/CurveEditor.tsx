import React, { useRef, useState } from 'react'
import { useEditor } from '../../store'
import { useT } from '../../i18n'
import { Btn } from '../ui'
import { CURVE_IDENTITY, defaultCurves, type Curves } from '../../lib/curves'
import type { Clip } from '../../types'

type Channel = 'rgb' | 'r' | 'g' | 'b'
const CHANNELS: Channel[] = ['rgb', 'r', 'g', 'b']
const COLORS: Record<Channel, string> = { rgb: '#ffffff', r: '#ff6b6b', g: '#5ee08a', b: '#6ba8ff' }

const PRESETS: { id: string; labelKey: string; points: number[] }[] = [
  { id: 'linear', labelKey: 'curve.linear', points: [...CURVE_IDENTITY] },
  { id: 'softS', labelKey: 'curve.softS', points: [0, 0.18, 0.5, 0.82, 1] },
  { id: 'hardS', labelKey: 'curve.hardS', points: [0, 0.08, 0.5, 0.92, 1] },
  { id: 'lift', labelKey: 'curve.lift', points: [0.12, 0.3, 0.5, 0.72, 0.92] },
  { id: 'crush', labelKey: 'curve.crush', points: [0.06, 0.26, 0.52, 0.78, 0.94] },
]

/**
 * Five-point curve editor per channel. The points are fixed horizontally at the
 * quarters and dragged vertically, which is enough to shape a grade and keeps the
 * curve monotonic in x, so the LUT never has to guess.
 */
export default function CurveEditor({ clip, compact = false }: { clip: Clip; compact?: boolean }) {
  const t = useT()
  const updateClip = useEditor((s) => s.updateClip)
  const [channel, setChannel] = useState<Channel>('rgb')
  const drag = useRef<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const curves: Curves = clip.curves || defaultCurves()
  const points = curves[channel] && curves[channel].length === 5 ? curves[channel] : CURVE_IDENTITY

  const setPoints = (next: number[]) => {
    const merged: Curves = { ...curves, [channel]: next }
    updateClip(clip.id, { curves: merged })
  }

  const at = (i: number) => `${(i / 4) * 100}%`
  const moveTo = (clientY: number) => {
    const i = drag.current
    const el = box.current
    if (i === null || !el) return
    const r = el.getBoundingClientRect()
    const v = 1 - (clientY - r.top) / Math.max(1, r.height)
    const next = [...points]
    next[i] = Math.max(0, Math.min(1, Math.round(v * 100) / 100))
    setPoints(next)
  }

  const h = compact ? 120 : 140
  return (
    <div>
      <div className="mb-1.5 flex gap-1">
        {CHANNELS.map((c) => (
          <button
            key={c}
            onClick={() => setChannel(c)}
            className={`rounded-full px-2.5 py-1 text-[11px] uppercase ${
              channel === c ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300'
            }`}
          >
            {c}
          </button>
        ))}
      </div>
      <div
        ref={box}
        className="relative w-full touch-none rounded border border-ink-700 bg-ink-950"
        style={{ height: h }}
        onPointerMove={(e) => drag.current !== null && moveTo(e.clientY)}
        onPointerUp={() => (drag.current = null)}
        onPointerLeave={() => (drag.current = null)}
      >
        {/* the diagonal reference */}
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          <line x1="0" y1="100" x2="100" y2="0" stroke="#2a2a33" strokeWidth="1" />
          <polyline
            points={points.map((v, i) => `${(i / 4) * 100},${100 - v * 100}`).join(' ')}
            fill="none"
            stroke={COLORS[channel]}
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {points.map((v, i) => (
          <div
            key={i}
            onPointerDown={(e) => {
              drag.current = i
              ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
            }}
            onPointerMove={(e) => drag.current === i && moveTo(e.clientY)}
            onPointerUp={() => (drag.current = null)}
            className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize rounded-full border border-black/60"
            style={{ left: at(i), top: `${(1 - v) * 100}%`, background: COLORS[channel] }}
            title={`${Math.round(v * 100)}`}
          />
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {PRESETS.map((p) => (
          <Btn key={p.id} size="sm" onClick={() => setPoints([...p.points])}>
            {t(p.labelKey as any)}
          </Btn>
        ))}
        <Btn size="sm" onClick={() => updateClip(clip.id, { curves: defaultCurves() })}>
          {t('curve.reset')}
        </Btn>
      </div>
    </div>
  )
}
