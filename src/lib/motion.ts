import type { Clip, PropKeyframe } from '../types'

/**
 * Motion presets as data, not code. A preset is a set of tracks over rig part
 * angles: each track names the part, how far it swings, how often, and where in
 * its cycle it starts. Adding a character needs no new animation code, and a
 * preset lays down ordinary keyframes, so nothing here is baked into a render:
 * every value it writes is editable, retimeable and clearable in the timeline.
 */
export interface MotionTrack {
  /** the rig part this track drives, such as "armL" or "torso" */
  part: string
  /** swing in degrees, peak to trough */
  amp: number
  /** cycles per second of clip time */
  hz: number
  /** where in the cycle the motion starts, in turns (0 to 1) */
  phase?: number
  /** degrees added to the part's rest angle for the whole clip */
  offset?: number
}

export interface MotionPreset {
  id: string
  name: string
  nameAr: string
  /** how many keyframes per second to lay down: enough to read, few enough to edit */
  keysPerSecond: number
  tracks: MotionTrack[]
}

export const MOTION_PRESETS: MotionPreset[] = [
  {
    id: 'idle',
    name: 'Idle',
    nameAr: 'وقوف',
    keysPerSecond: 6,
    tracks: [
      { part: 'torso', amp: 1.1, hz: 0.22 },
      { part: 'head', amp: 1.6, hz: 0.19, phase: 0.15 },
      { part: 'armL', amp: 1.4, hz: 0.22, phase: 0.5 },
      { part: 'armR', amp: 1.4, hz: 0.22, phase: 0.5 },
    ],
  },
  {
    id: 'talk',
    name: 'Talking',
    nameAr: 'كلام',
    keysPerSecond: 12,
    tracks: [
      { part: 'armR', amp: 13, hz: 0.9, offset: -8 },
      { part: 'foreArmR', amp: 16, hz: 0.9, phase: 0.22, offset: -14 },
      { part: 'armL', amp: 5, hz: 0.55, phase: 0.4 },
      { part: 'foreArmL', amp: 7, hz: 0.55, phase: 0.62 },
      { part: 'head', amp: 3.2, hz: 0.7, phase: 0.1 },
      { part: 'torso', amp: 1.6, hz: 0.35 },
    ],
  },
  {
    id: 'walk',
    name: 'Walking',
    nameAr: 'مشي',
    keysPerSecond: 12,
    tracks: [
      { part: 'legL', amp: 19, hz: 1.6 },
      { part: 'legR', amp: 19, hz: 1.6, phase: 0.5 },
      { part: 'armL', amp: 14, hz: 1.6, phase: 0.5 },
      { part: 'armR', amp: 14, hz: 1.6 },
      { part: 'torso', amp: 1.8, hz: 3.2 },
    ],
  },
  {
    id: 'point',
    name: 'Pointing',
    nameAr: 'إشارة',
    keysPerSecond: 8,
    tracks: [
      { part: 'armR', amp: 6, hz: 0.3, offset: -62 },
      { part: 'foreArmR', amp: 4, hz: 0.3, offset: -8 },
      { part: 'head', amp: 2.4, hz: 0.25 },
      { part: 'torso', amp: 1.2, hz: 0.25 },
    ],
  },
]

export function presetById(id: string): MotionPreset | undefined {
  return MOTION_PRESETS.find((p) => p.id === id)
}

/** the anim paths a preset writes, so a switch can clear exactly its own tracks */
export function presetPaths(preset: MotionPreset): string[] {
  return preset.tracks.map((t) => `rig.${t.part}`)
}

/**
 * Lay a preset down as ordinary keyframes across the clip's length. The clip
 * length sets the sample count, so a longer clip breathes at the same rate
 * rather than stretching.
 */
export function motionKeyframes(preset: MotionPreset, duration: number): Record<string, PropKeyframe[]> {
  const span = Math.max(0.2, duration)
  const n = Math.max(2, Math.round(span * preset.keysPerSecond))
  const out: Record<string, PropKeyframe[]> = {}
  for (const track of preset.tracks) {
    const keys: PropKeyframe[] = []
    for (let i = 0; i <= n; i++) {
      const t = (span * i) / n
      const turns = track.hz * t + (track.phase ?? 0)
      const value = (track.offset ?? 0) + track.amp * Math.sin(turns * Math.PI * 2)
      keys.push({ time: Math.round(t * 1000) / 1000, value: Math.round(value * 100) / 100 })
    }
    out[`rig.${track.part}`] = keys
  }
  return out
}

/** write a preset onto a clip, replacing only the tracks that preset owns */
export function applyPreset(clip: Clip, preset: MotionPreset, duration = clip.duration): Clip {
  const anim = { ...(clip.anim ?? {}) }
  for (const path of presetPaths(preset)) delete anim[path]
  Object.assign(anim, motionKeyframes(preset, duration))
  return { ...clip, anim, motion: preset.id }
}

/** strip every track a preset owns, leaving hand-made keys on other parts alone */
export function clearPreset(clip: Clip): Clip {
  const anim = { ...(clip.anim ?? {}) }
  for (const preset of MOTION_PRESETS) for (const path of presetPaths(preset)) delete anim[path]
  const next = { ...clip, anim }
  delete next.motion
  return next
}
