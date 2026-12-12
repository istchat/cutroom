import type { Clip } from '../types'

export interface VelocityPreset {
  id: string
  labelKey: string
  speed: number
  curve: Clip['speedCurve']
  amount: number
}

/**
 * One-tap speed ramps. The curve is normalised across the clip, so the moment a
 * preset slows down is the clip's midpoint; that is the moment a beat should land on.
 */
export const VELOCITY_PRESETS: VelocityPreset[] = [
  { id: 'whipIn', labelKey: 'vel.whipIn', speed: 1.6, curve: 'rampDown', amount: 0.7 },
  { id: 'rampOut', labelKey: 'vel.rampOut', speed: 1.4, curve: 'rampUp', amount: 0.7 },
  { id: 'slowMid', labelKey: 'vel.slowMid', speed: 1.2, curve: 'slowMiddle', amount: 0.8 },
  { id: 'fastMid', labelKey: 'vel.fastMid', speed: 1.2, curve: 'fastMiddle', amount: 0.8 },
]

export function presetVelocity(id: string): VelocityPreset {
  return VELOCITY_PRESETS.find((p) => p.id === id) || VELOCITY_PRESETS[0]
}

/** Where the ramp turns, in timeline seconds. */
export function rampPoint(clip: Clip): number {
  return clip.start + clip.duration / 2
}

/** Distance in milliseconds from the ramp's turn to the nearest beat, or null when there are none. */
export function beatOffsetMs(clip: Clip, beats: number[] | undefined): number | null {
  if (!beats || !beats.length) return null
  const at = rampPoint(clip)
  let best = Infinity
  for (const b of beats) {
    const d = Math.abs(b - at)
    if (d < best) best = d
  }
  return Math.round(best * 1000)
}

/** The start that puts the ramp's turn on the nearest beat, kept on the timeline. */
export function beatAlignedStart(clip: Clip, beats: number[] | undefined): number | null {
  if (!beats || !beats.length) return null
  const at = rampPoint(clip)
  let best = Infinity
  let target = at
  for (const b of beats) {
    const d = Math.abs(b - at)
    if (d < best) {
      best = d
      target = b
    }
  }
  return Math.max(0, Math.round((target - clip.duration / 2) * 1000) / 1000)
}
