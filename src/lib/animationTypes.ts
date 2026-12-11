import type { Keyframe } from '../types'
import type { StringKey } from '../i18n'

export type AnimEase = 'smooth' | 'linear' | 'in' | 'out' | 'back'

export interface AnimState {
  x?: number
  y?: number
  scale?: number
  rotation?: number
  opacity?: number
}

export interface AnimOsc {
  axis: 'x' | 'y' | 'rotation' | 'scale'
  amp: number
  cycles: number
}

/** An element animation: where the clip starts from, how it settles, and any oscillation on the way. */
export interface AnimSpec {
  id: string
  group: StringKey
  from?: AnimState
  overshoot?: number
  osc?: AnimOsc
  ease?: AnimEase
}

export interface AnimGroup {
  key: StringKey
  items: AnimSpec[]
}

export interface AnimFrame extends AnimState {
  p: number
}

const REST: Required<AnimState> = { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }

export function animEase(p: number, ease: AnimEase = 'smooth'): number {
  const x = Math.max(0, Math.min(1, p))
  switch (ease) {
    case 'linear':
      return x
    case 'in':
      return x * x
    case 'out':
      return 1 - (1 - x) * (1 - x)
    case 'back':
      return x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x)
    default:
      return x * x * (3 - 2 * x)
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/** Sample an animation at progress p (0 at the edge, 1 settled), mirrored for the out edge. */
export function animFrames(spec: AnimSpec, dir: 1 | -1): AnimFrame[] {
  const from = { ...REST, ...(spec.from || {}) }
  if (dir === -1) {
    from.x = -from.x
    from.y = -from.y
    from.rotation = -from.rotation
  }
  // easing only shows if the curve is sampled between the two ends, and the
  // oscillation samples must not land on a zero crossing of its own cycle count
  const samples = spec.overshoot || spec.osc ? [0, 0.13, 0.37, 0.61, 0.83, 1] : [0, 0.17, 0.41, 0.66, 0.88, 1]
  return samples.map((p) => {
    const e = animEase(p, spec.ease)
    const state: AnimFrame = {
      p,
      x: lerp(from.x, REST.x, e),
      y: lerp(from.y, REST.y, e),
      scale: lerp(from.scale, REST.scale, e),
      rotation: lerp(from.rotation, REST.rotation, e),
      opacity: lerp(from.opacity, REST.opacity, e),
    }
    if (spec.overshoot && p > 0.2 && p < 0.95) {
      const bump = Math.sin((p - 0.2) * Math.PI * 2.2) * (spec.overshoot - 1)
      state.scale = (state.scale ?? 1) * (1 + bump)
      state.opacity = Math.min(1, (state.opacity ?? 1) * (1 + bump * 0.4))
    }
    if (spec.osc) {
      const wave = Math.sin(p * Math.PI * 2 * spec.osc.cycles) * spec.osc.amp * (1 - p)
      if (spec.osc.axis === 'scale') state.scale = (state.scale ?? 1) * (1 + wave)
      else state[spec.osc.axis] = (state[spec.osc.axis] ?? 0) + wave
    }
    return state
  })
}

/** Keyframes for one side of a clip, replacing only the run inside that span. */
export function animationKeyframes(clip: { duration: number; keyframes: Keyframe[] }, spec: AnimSpec, side: 'in' | 'out'): Keyframe[] {
  const span = Math.min(0.8, Math.max(0.2, clip.duration * 0.4))
  const start = side === 'in' ? 0 : Math.max(0, clip.duration - span)
  const dir: 1 | -1 = side === 'in' ? 1 : -1
  const frames: Keyframe[] = animFrames(spec, dir).map((f) => {
    const local = side === 'in' ? f.p * span : span * (1 - f.p)
    return {
      time: Math.max(0, Math.min(clip.duration, start + local)),
      x: f.x ?? 0,
      y: f.y ?? 0,
      scale: f.scale ?? 1,
      rotation: f.rotation ?? 0,
      opacity: f.opacity ?? 1,
    }
  })
  const lo = side === 'in' ? -0.001 : start - 0.001
  const hi = side === 'in' ? span + 0.001 : clip.duration + 0.001
  const kept = clip.keyframes.filter((k) => k.time < lo || k.time > hi)
  return [...kept, ...frames].sort((a, b) => a.time - b.time)
}
