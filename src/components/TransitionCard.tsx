import React, { useEffect, useRef } from 'react'
import type { TransitionSpec } from '../lib/transitionTypes'
import { easeValue } from '../lib/transitionTypes'
import { PreviewCard, useOnScreen } from './PreviewCard'

type Style = React.CSSProperties

/** The unit square clipped to the half-plane (p - centre)·u <= d, in percent. */
function halfPlane(ux: number, uy: number, d: number): string {
  const corners: [number, number][] = [
    [0, 0],
    [100, 0],
    [100, 100],
    [0, 100],
  ]
  const side = (p: [number, number]) => (p[0] - 50) * ux + (p[1] - 50) * uy - d
  const out: [number, number][] = []
  for (let i = 0; i < 4; i++) {
    const p = corners[i]
    const q = corners[(i + 1) % 4]
    const sp = side(p)
    const sq = side(q)
    if (sp <= 0) out.push(p)
    if ((sp <= 0) !== (sq <= 0)) {
      const t = sp / (sp - sq)
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
    }
  }
  if (out.length < 3) return 'polygon(0% 0%, 0% 0%, 0% 0%)'
  return `polygon(${out.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(', ')})`
}

/** The wedge a clock wipe has swept out after e of its turn. */
function wedge(start: number, e: number): string {
  const sweep = Math.max(0.001, e) * 360
  const steps = Math.max(2, Math.ceil(sweep / 12))
  const pts = ['50% 50%']
  for (let i = 0; i <= steps; i++) {
    const ang = ((start + (sweep * i) / steps) * Math.PI) / 180
    pts.push(`${(50 + Math.cos(ang) * 78).toFixed(2)}% ${(50 + Math.sin(ang) * 78).toFixed(2)}%`)
  }
  return `polygon(${pts.join(', ')})`
}

/**
 * The same interpreter as the canvas, written in CSS: the outgoing still is the
 * layer under, the incoming one the layer over, and each kind moves them the way
 * drawTransition moves the two clips. Numbers come from the spec, so a soft
 * zoom and a hard zoom differ on screen for the same reason they differ in the
 * export.
 */
function styles(spec: TransitionSpec | null, e: number): { under: Style; over: Style } {
  const under: Style = {}
  const over: Style = {}
  if (!spec) {
    under.opacity = 1 - e
    over.opacity = e
    return { under, over }
  }
  const rad = ((spec.angle ?? 0) * Math.PI) / 180
  const ux = Math.cos(rad)
  const uy = Math.sin(rad)
  const spin = spec.dir === 'ccw' ? -1 : 1
  const move = (x: number, y: number) => `translate3d(${x.toFixed(2)}%, ${y.toFixed(2)}%, 0)`
  switch (spec.kind) {
    case 'fade':
      under.opacity = 1 - e
      over.opacity = e
      break
    case 'blur':
      under.filter = `blur(${(e * (spec.blur ?? 12)).toFixed(1)}px)`
      over.opacity = e
      break
    case 'slide':
    case 'drop':
      over.transform = move(ux * 100 * (1 - e), uy * 100 * (1 - e))
      break
    case 'push':
      under.transform = move(-ux * 100 * e, -uy * 100 * e)
      over.transform = move(ux * 100 * (1 - e), uy * 100 * (1 - e))
      break
    case 'whip': {
      const blur = spec.blur ?? 14
      under.transform = move(-ux * 100 * e, -uy * 100 * e)
      under.filter = `blur(${(e * blur).toFixed(1)}px)`
      over.transform = move(ux * 100 * (1 - e), uy * 100 * (1 - e))
      over.filter = `blur(${((1 - e) * blur).toFixed(1)}px)`
      break
    }
    case 'wipe':
      over.clipPath = halfPlane(ux, uy, (2 * e - 1) * 120 + (spec.offset ?? 0) * 100)
      break
    case 'zoom': {
      const s = spec.strength ?? 0.4
      under.opacity = 1 - e
      over.opacity = e
      if (spec.dir === 'out') {
        over.transform = `scale(${(1 + s * (1 - e)).toFixed(3)})`
      } else {
        under.transform = `scale(${(1 + s * e).toFixed(3)})`
        over.transform = `scale(${(1 - s + s * e).toFixed(3)})`
      }
      break
    }
    case 'rotate': {
      const ang = (spec.angle ?? 20) * spin
      under.opacity = 1 - e
      over.opacity = e
      over.transform = `rotate(${(ang * (1 - e)).toFixed(1)}deg)`
      break
    }
    case 'swing': {
      const ang = (spec.angle ?? 20) * spin
      under.opacity = 1 - e
      under.transform = `rotate(${(-ang * e * 0.6).toFixed(1)}deg)`
      over.opacity = e
      over.transform = `rotate(${(ang * (1 - e)).toFixed(1)}deg)`
      break
    }
    case 'flip':
      under.opacity = 1 - e
      over.transform = spec.axis === 'y' ? `scaleY(${Math.max(0.001, e).toFixed(3)})` : `scaleX(${Math.max(0.001, e).toFixed(3)})`
      break
    case 'stretch':
      over.transform = spec.axis === 'y' ? `scaleY(${Math.max(0.001, e).toFixed(3)})` : `scaleX(${Math.max(0.001, e).toFixed(3)})`
      break
    case 'iris': {
      const r = (spec.mode === 'close' ? 1 - e : e) * 75
      over.clipPath = `circle(${r.toFixed(1)}% at 50% 50%)`
      break
    }
    case 'clock':
      over.clipPath = wedge(spec.start ?? 0, e)
      break
    case 'blinds': {
      const n = Math.max(2, spec.count ?? 6)
      const band = 100 / n
      const dir = spec.axis === 'y' ? 'to right' : 'to bottom'
      const mask = `repeating-linear-gradient(${dir}, #000 0 ${(band * e).toFixed(2)}%, transparent ${(band * e).toFixed(2)}%, transparent ${band.toFixed(2)}%)`
      over.maskImage = mask
      over.WebkitMaskImage = mask
      break
    }
    case 'split': {
      const inset = (50 - 50 * e).toFixed(2)
      over.clipPath = spec.axis === 'y' ? `inset(${inset}% 0 ${inset}% 0)` : `inset(0 ${inset}% 0 ${inset}%)`
      break
    }
    case 'checker': {
      const size = Math.max(2, e * 100)
      const mask = 'repeating-conic-gradient(#000 0 25%, transparent 0 50%)'
      over.maskImage = mask
      over.WebkitMaskImage = mask
      over.maskSize = `${size.toFixed(1)}% ${size.toFixed(1)}%`
      over.WebkitMaskSize = over.maskSize
      break
    }
    case 'glitch':
      under.opacity = 1 - e
      over.opacity = Math.min(1, 0.4 + e)
      over.transform = move(Math.sin(e * 40) * 9 * (1 - e), 0)
      break
    default:
      under.opacity = 1 - e
      over.opacity = e
  }
  return { under, over }
}

const WRITE = ['transform', 'opacity', 'filter', 'clipPath', 'maskImage', 'WebkitMaskImage', 'maskSize', 'WebkitMaskSize'] as const

function apply(el: HTMLElement | null, s: Style) {
  if (!el) return
  const style = el.style as unknown as Record<string, string>
  for (const key of WRITE) {
    const v = (s as Record<string, unknown>)[key]
    style[key] = v === undefined || v === null ? '' : String(v)
  }
}

const CYCLE = 2.4
const MOVE = 1.15

/** One transition in the library, looping between two stills on a real photograph. */
export default function TransitionCard({
  spec,
  photo,
  photo2,
  label,
  active,
  onClick,
}: {
  spec: TransitionSpec | null
  photo: string
  photo2: string
  label: string
  active?: boolean
  onClick: () => void
}) {
  const box = useRef<HTMLSpanElement>(null)
  const under = useRef<HTMLImageElement>(null)
  const over = useRef<HTMLImageElement>(null)
  const raf = useRef(0)
  const running = useRef(false)
  const start = useRef(0)

  const paint = (now: number) => {
    if (!start.current) start.current = now
    const t = ((now - start.current) / 1000) % CYCLE
    const e = easeValue(Math.min(1, t / MOVE), spec?.ease)
    const s = styles(spec, e)
    apply(under.current, s.under)
    apply(over.current, s.over)
    if (running.current) raf.current = requestAnimationFrame(paint)
  }

  useEffect(() => {
    const s = styles(spec, 0)
    apply(under.current, s.under)
    apply(over.current, s.over)
  }, [spec])

  useOnScreen(box, (visible) => {
    running.current = visible
    if (visible) {
      start.current = 0
      raf.current = requestAnimationFrame(paint)
    } else {
      cancelAnimationFrame(raf.current)
    }
  })

  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  return (
    <PreviewCard label={label} active={active} onClick={onClick}>
      <span ref={box} className="absolute inset-0 block overflow-hidden">
        <img ref={under} src={photo} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
        <img ref={over} src={photo2} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
      </span>
    </PreviewCard>
  )
}
