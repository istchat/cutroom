import { useRef, useState } from 'react'
import { useEditor } from '../../store'
import { putKeyframe } from '../../lib/animate'
import type { Clip, PropKeyframe } from '../../types'

/**
 * The shape of the move between two property keyframes. The square is one
 * segment: left edge is the earlier keyframe, right edge the later one, bottom
 * is the earlier value, top the later one. Dragging the two handles changes the
 * bezier, which is what makes an ease feel like a person rather than a preset.
 */
export default function MotionCurve({ clip, path }: { clip: Clip; path: string }) {
  const time = useEditor((s) => s.time)
  const updateClip = useEditor((s) => s.updateClip)
  const boxRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<0 | 1 | null>(null)
  const track = [...(clip.anim?.[path] || [])].sort((a, b) => a.time - b.time)
  const local = Math.max(0, Math.min(clip.duration, time - clip.start))
  if (track.length < 2) return null
  // the segment the playhead sits in, or the last one when it is past the end
  let i = 0
  for (let k = 0; k < track.length - 1; k++) if (local >= track[k].time) i = k
  const a = track[i]
  const c1 = a.c1 || [0.42, 0]
  const c2 = a.c2 || [0.58, 1]

  const write = (next: { c1?: [number, number]; c2?: [number, number] }) => {
    const kf: PropKeyframe = { ...a, c1: next.c1 || c1, c2: next.c2 || c2, ease: undefined }
    updateClip(clip.id, { anim: putKeyframe(clip, path, kf) })
  }

  const onMove = (e: React.PointerEvent) => {
    if (drag === null || !boxRef.current) return
    const r = boxRef.current.getBoundingClientRect()
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
    const y = Math.min(1, Math.max(0, 1 - (e.clientY - r.top) / r.height))
    const p: [number, number] = [+x.toFixed(2), +y.toFixed(2)]
    write(drag === 0 ? { c1: p } : { c2: p })
  }

  const path2 = `M0,1 C${c1[0]},${1 - c1[1]} ${c2[0]},${1 - c2[1]} 1,0`
  return (
    <div className="mt-1 mb-2 flex items-start gap-2">
      <div
        ref={boxRef}
        onPointerMove={onMove}
        onPointerUp={() => setDrag(null)}
        onPointerLeave={() => setDrag(null)}
        className="relative h-[92px] w-[92px] shrink-0 touch-none rounded border border-ink-700 bg-ink-900"
        data-motion-curve={path}
      >
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          <path d={path2} fill="none" stroke="#ff6b1a" strokeWidth="0.03" vectorEffect="non-scaling-stroke" />
          <line x1={0} y1={1} x2={c1[0]} y2={1 - c1[1]} stroke="#5b6472" strokeWidth="0.02" vectorEffect="non-scaling-stroke" />
          <line x1={1} y1={0} x2={c2[0]} y2={1 - c2[1]} stroke="#5b6472" strokeWidth="0.02" vectorEffect="non-scaling-stroke" />
        </svg>
        {[{ p: c1, i: 0 as const }, { p: c2, i: 1 as const }].map(({ p, i: idx }) => (
          <button
            key={idx}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDrag(idx) }}
            style={{ left: `${p[0] * 100}%`, top: `${(1 - p[1]) * 100}%` }}
            aria-label={`curve-handle-${idx + 1}`}
            className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-accent"
          />
        ))}
      </div>
      <div className="text-[10px] leading-relaxed text-neutral-500">
        {a.time.toFixed(2)}s → {track[i + 1].time.toFixed(2)}s
        <br />
        {`${c1[0]},${c1[1]}  ${c2[0]},${c2[1]}`}
      </div>
    </div>
  )
}
