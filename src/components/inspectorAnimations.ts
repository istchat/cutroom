import type { Clip, Keyframe } from '../types'
import type { StringKey } from '../i18n'

type Frame = Omit<Keyframe, 'time'> & { p: number }

/** A clip animation is a short keyframe run at one edge of the clip: p is progress from that edge (0..1). */
export interface AnimPreset {
  key: StringKey
  frames: (p: number, dir: 1 | -1) => Frame[]
}

const base = { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }

export const ANIM_PRESETS: AnimPreset[] = [
  { key: 'anim.fade', frames: (p) => [{ ...base, p: 0, opacity: 0 }, { ...base, p }] },
  { key: 'anim.slideLeft', frames: (p, dir) => [{ ...base, p: 0, x: 220 * dir }, { ...base, p }] },
  { key: 'anim.slideRight', frames: (p, dir) => [{ ...base, p: 0, x: -220 * dir }, { ...base, p }] },
  { key: 'anim.slideUp', frames: (p, dir) => [{ ...base, p: 0, y: 220 * dir }, { ...base, p }] },
  { key: 'anim.slideDown', frames: (p, dir) => [{ ...base, p: 0, y: -220 * dir }, { ...base, p }] },
  { key: 'anim.zoomIn', frames: (p) => [{ ...base, p: 0, scale: 0.55 }, { ...base, p }] },
  { key: 'anim.zoomOut', frames: (p) => [{ ...base, p: 0, scale: 1.6 }, { ...base, p }] },
  { key: 'anim.rotate', frames: (p) => [{ ...base, p: 0, rotation: -25, scale: 0.8 }, { ...base, p }] },
  { key: 'anim.pop', frames: (p) => [{ ...base, p: 0, scale: 0.4 }, { ...base, p: p * 0.6, scale: 1.12 }, { ...base, p }] },
  { key: 'anim.bounce', frames: (p) => [{ ...base, p: 0, y: 260 }, { ...base, p: p * 0.55, y: -26 }, { ...base, p: p * 0.8, y: 10 }, { ...base, p }] },
]

/** Runs a preset from the clip's in edge or into its out edge, replacing only the keyframes inside that span. */
export function animationKeyframes(clip: Clip, preset: AnimPreset, side: 'in' | 'out'): Keyframe[] {
  const span = Math.min(0.8, Math.max(0.2, clip.duration * 0.4))
  const start = side === 'in' ? 0 : Math.max(0, clip.duration - span)
  const dir: 1 | -1 = side === 'in' ? 1 : -1
  const frames = preset.frames(1, dir).map((f) => {
    const local = side === 'in' ? f.p * span : span * (1 - f.p)
    const { p, ...rest } = f
    return { ...rest, time: Math.max(0, Math.min(clip.duration, start + local)) }
  })
  const lo = side === 'in' ? -0.001 : start - 0.001
  const hi = side === 'in' ? span + 0.001 : clip.duration + 0.001
  const kept = clip.keyframes.filter((k) => k.time < lo || k.time > hi)
  return [...kept, ...frames].sort((a, b) => a.time - b.time)
}
