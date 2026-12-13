import type { ChromaKey, Clip, Crop, Ease, Filters, Mask, PropKeyframe, TextProps } from '../types'
import type { HslSettings } from './hsl'

/**
 * Property animation outside the transform. A clip stores a sparse map from a
 * path such as "filters.brightness" to its keyframes; anything without a track
 * keeps the static value it was saved with, which is why projects made before
 * this existed open and behave exactly as they did.
 */

/**
 * CSS timing functions as the two control points each one actually has. The
 * table used to hold a single pair and use it for both points, which turned
 * ease-in-out into cubic-bezier(0.42,0.58,0.42,0.58) and made every animated
 * property reach its midpoint late.
 */
const EASE: Record<string, [[number, number], [number, number]]> = {
  linear: [[0, 0], [1, 1]],
  in: [[0.42, 0], [1, 1]],
  out: [[0, 0], [0.58, 1]],
  inOut: [[0.42, 0], [0.58, 1]],
  hold: [[0, 0], [0, 0]],
}

/** Cubic bezier solved for y at a given x, the same shape CSS uses. */
export function bezierY(x: number, c1: [number, number], c2: [number, number]): number {
  const cx = 3 * c1[0]
  const bx = 3 * (c2[0] - c1[0]) - cx
  const ax = 1 - cx - bx
  const cy = 3 * c1[1]
  const by = 3 * (c2[1] - c1[1]) - cy
  const ay = 1 - cy - by
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t
  let lo = 0
  let hi = 1
  let t = x
  for (let i = 0; i < 24; i++) {
    const sx = sampleX(t)
    if (Math.abs(sx - x) < 1e-5) break
    if (sx < x) lo = t
    else hi = t
    t = (lo + hi) / 2
  }
  return sampleY(t)
}

/** The eased progress out of one keyframe into the next. */
export function segmentProgress(k: PropKeyframe, f: number): number {
  const x = Math.max(0, Math.min(1, f))
  if (k.ease === 'hold') return 0
  const preset = EASE[k.ease || 'inOut'] || EASE.inOut
  const c1 = k.c1 || preset[0]
  const c2 = k.c2 || preset[1]
  if (c1[0] === 0 && c1[1] === 0 && c2[0] === 0 && c2[1] === 0) return x
  return bezierY(x, c1, c2)
}

function hexToRgb(hex: string): [number, number, number] {
  const h = (hex || '').replace('#', '').trim()
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6)
  const n = parseInt(full, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')
  return `#${c(r)}${c(g)}${c(b)}`
}

/** Value of a colour track at a clip-local time, mixed in sRGB, or the fallback. */
export function colorAt(clip: Clip, path: string, local: number, fallback: string): string {
  const track = clip.anim?.[path]
  if (!track || !track.length) return fallback
  const sorted = [...track].sort((a, b) => a.time - b.time)
  const hex = (k: PropKeyframe) => k.color || fallback
  if (sorted.length === 1) return hex(sorted[0])
  if (local <= sorted[0].time) return hex(sorted[0])
  const last = sorted[sorted.length - 1]
  if (local >= last.time) return hex(last)
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i]
    const b = sorted[i + 1]
    if (local >= a.time && local <= b.time) {
      const span = b.time - a.time
      const f = span <= 0 ? 1 : segmentProgress(a, (local - a.time) / span)
      const [ar, ag, ab] = hexToRgb(hex(a))
      const [br, bg, bb] = hexToRgb(hex(b))
      return rgbToHex(ar + (br - ar) * f, ag + (bg - ag) * f, ab + (bb - ab) * f)
    }
  }
  return hex(last)
}

/** Value of one animated path at a clip-local time, or the static fallback. */
export function valueAt(clip: Clip, path: string, local: number, fallback: number): number {
  const track = clip.anim?.[path]
  if (!track || !track.length) return fallback
  const sorted = [...track].sort((a, b) => a.time - b.time)
  if (sorted.length === 1) return sorted[0].value
  if (local <= sorted[0].time) return sorted[0].value
  const last = sorted[sorted.length - 1]
  if (local >= last.time) return last.value
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i]
    const b = sorted[i + 1]
    if (local >= a.time && local <= b.time) {
      const span = b.time - a.time
      const f = span <= 0 ? 1 : (local - a.time) / span
      return a.value + (b.value - a.value) * segmentProgress(a, f)
    }
  }
  return last.value
}

export function isAnimated(clip: Clip, path: string): boolean {
  return !!clip.anim?.[path]?.length
}

/** The clip's filters with every animated one resolved for this frame. */
export function filtersAt(clip: Clip, local: number): Filters {
  if (!clip.anim) return clip.filters
  const f = { ...clip.filters }
  for (const path of Object.keys(clip.anim)) {
    if (!path.startsWith('filters.')) continue
    const key = path.slice('filters.'.length) as keyof Filters
    if (typeof f[key] === 'number') (f[key] as number) = valueAt(clip, path, local, f[key] as number)
  }
  return f
}

/** Set a keyframe on a path, keeping the track ordered. */
export function putKeyframe(clip: Clip, path: string, kf: PropKeyframe): Record<string, PropKeyframe[]> {
  const anim = { ...(clip.anim || {}) }
  const list = [...(anim[path] || []).filter((k) => Math.abs(k.time - kf.time) > 1e-4), kf]
  list.sort((a, b) => a.time - b.time)
  anim[path] = list
  return anim
}

export const EASE_OPTIONS: Ease[] = ['linear', 'in', 'out', 'inOut', 'hold']

/** The mask with any animated geometry resolved for this frame. */
export function maskAt(clip: Clip, local: number): Mask {
  const m = clip.mask
  if (!clip.anim) return m
  const out = { ...m }
  for (const key of ['x', 'y', 'width', 'height', 'rotation', 'feather'] as const) {
    const path = `mask.${key}`
    if (clip.anim[path]) out[key] = valueAt(clip, path, local, m[key])
  }
  return out
}

/** The crop with any animated edge resolved for this frame. */
export function cropAt(clip: Clip, local: number): Crop {
  const c = clip.crop
  if (!clip.anim) return c
  const out = { ...c }
  for (const key of ['top', 'right', 'bottom', 'left'] as const) {
    const path = `crop.${key}`
    if (clip.anim[path]) out[key] = valueAt(clip, path, local, c[key])
  }
  return out
}

/** Volume in the clip's own time, for the gain envelope. */
export function volumeAt(clip: Clip, local: number): number {
  return valueAt(clip, 'volume', local, clip.volume)
}

/** Speed at a clip-local time, animated or static. */
export function speedAt(clip: Clip, local: number): number {
  const v = valueAt(clip, 'speed', local, clip.speed)
  return Math.max(0.05, Math.min(10, v))
}

/**
 * How far into its source a clip is at a local time when its speed is animated.
 * It is the integral of the speed curve, which is what keeps the clip's length
 * fixed: a slow stretch travels less source per second and a fast one more.
 */
export function sourceOffsetAnimated(clip: Clip, local: number): number {
  const end = Math.max(0, Math.min(clip.duration, local))
  const steps = 32
  let acc = 0
  for (let i = 0; i < steps; i++) {
    const t0 = (end * i) / steps
    const t1 = (end * (i + 1)) / steps
    acc += speedAt(clip, (t0 + t1) / 2) * (t1 - t0)
  }
  return acc
}

/** Text metrics that can be animated, resolved for this frame. */
export function textAt(clip: Clip, local: number): TextProps | undefined {
  const t = clip.text
  if (!t || !clip.anim) return t
  const out = { ...t }
  for (const key of ['fontSize', 'letterSpacing', 'lineHeight', 'padding', 'strokeWidth'] as const) {
    const path = `text.${key}`
    const cur = (out as any)[key]
    if (clip.anim[path] && typeof cur === 'number') (out as any)[key] = valueAt(clip, path, local, cur)
  }
  if (clip.anim['text.color']) out.color = colorAt(clip, 'text.color', local, t.color)
  return out
}

/** Colour wheels resolved for this frame, colour and strength each on their own track. */
export function wheelsAt(clip: Clip, local: number): Clip['wheels'] {
  const w = clip.wheels
  if (!w || !clip.anim) return w
  const out = { lift: { ...w.lift }, gamma: { ...w.gamma }, gain: { ...w.gain } }
  for (const band of ['lift', 'gamma', 'gain'] as const) {
    const cPath = `wheels.${band}.color`
    const sPath = `wheels.${band}.strength`
    if (clip.anim[cPath]) out[band].color = colorAt(clip, cPath, local, w[band].color)
    if (clip.anim[sPath]) out[band].strength = valueAt(clip, sPath, local, w[band].strength)
  }
  return out
}

/** Chroma key settings resolved for this frame. */
export function chromaAt(clip: Clip, local: number): ChromaKey {
  const c = clip.chroma
  if (!clip.anim) return c
  const out = { ...c }
  for (const key of ['similarity', 'smoothness'] as const) {
    const path = `chroma.${key}`
    if (clip.anim[path]) out[key] = valueAt(clip, path, local, c[key])
  }
  return out
}

/** HSL ranges resolved for this frame, keyed as hsl.<range>.<hue|sat|light>. */
export function hslAt(clip: Clip, local: number): HslSettings | undefined {
  const hsl = clip.hsl
  if (!hsl || !clip.anim) return hsl
  const out: HslSettings = { master: { ...hsl.master }, ranges: { ...hsl.ranges } }
  const walk = (target: Record<string, any>, prefix: string) => {
    for (const key of Object.keys(target)) {
      const cur = target[key]
      if (typeof cur === 'number') {
        const path = `${prefix}.${key}`
        if (clip.anim![path]) target[key] = valueAt(clip, path, local, cur)
      } else if (cur && typeof cur === 'object') {
        const copy = { ...cur }
        target[key] = copy
        walk(copy, `${prefix}.${key}`)
      }
    }
  }
  walk(out as any, 'hsl')
  return out
}
