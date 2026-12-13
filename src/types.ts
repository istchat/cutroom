export type AspectKey = '16:9' | '9:16' | '1:1' | '4:5' | '21:9'

export type ClipType = 'video' | 'audio' | 'image' | 'text' | 'sticker' | 'adjustment'
export type TrackKind = 'video' | 'overlay' | 'text' | 'sticker' | 'audio'

export type Ease = 'linear' | 'in' | 'out' | 'inOut' | 'hold'

export interface Keyframe {
  time: number // seconds from clip start
  /** how the move out of this keyframe eases, defaults to inOut */
  ease?: Ease
  x: number
  y: number
  scale: number
  rotation: number
  opacity: number
}

export interface Filters {
  brightness: number // 1 = normal
  contrast: number
  saturation: number
  hue: number // degrees
  blur: number // px
  grayscale: number // 0..1
  sepia: number // 0..1
  vignette: number // 0..1
  bloom: number // 0..1 soft glow over the frame
  lift: number // 0..1 lifted blacks
  split: number // 0..1 teal shadows / warm highlights
  splitHue: number // shadow hue in degrees
  tintAmount: number // 0..1 flat cast strength
  tintColor: string
  tintMode: GlobalCompositeOperation
  tint2Color: string
  tint2Amount: number
  tint2Mode: GlobalCompositeOperation
}

/** Any id from the transition library (see lib/transitions.ts). */
export type TransitionType = string

export interface Transition {
  type: TransitionType
  duration: number
}

export interface TextProps {
  content: string
  fontFamily: string
  fontSize: number
  fontWeight: number
  color: string
  align: 'left' | 'center' | 'right'
  lineHeight: number
  letterSpacing: number
  /** bend the line along an arc, -100 to 100; Arabic is left straight because per-letter drawing breaks its joins */
  curve?: number
  strokeColor: string
  strokeWidth: number
  backgroundColor: string
  padding: number
  shadow: boolean
  italic: boolean
  /** a number in a circle under the text, for an ayah or a step count */
  badge?: string
  badgeColor?: string
  badgeStroke?: string
  uppercase: boolean
  highlight: boolean
  /** set on clips produced by the caption translator, so it never translates its own output */
  translated?: boolean
}

export type EffectKind = 'none' | 'grain' | 'scanlines' | 'vhs' | 'glitch' | 'lightleak' | 'halation' | 'flicker'

export interface ClipEffect {
  kind: EffectKind
  /** 0..1 */
  amount: number
}

export type MaskShape = 'none' | 'linear' | 'rect' | 'circle' | 'band'

export interface Mask {
  shape: MaskShape
  /** centre of the mask, -1..1 of the frame */
  x: number
  y: number
  /** 0..1 of the frame */
  width: number
  height: number
  rotation: number
  invert: boolean
  /** soft edge, 0..0.25 of the shorter frame side */
  feather: number
}

export interface Crop {
  top: number
  right: number
  bottom: number
  left: number
}

export interface ChromaKey {
  enabled: boolean
  color: string
  similarity: number
  smoothness: number
  /** how much of the key colour left on the edges is pulled out, 0 to 1 */
  spill?: number
}

/** A keyframe on a property that is not part of the transform. Additive: a clip
    saved before this existed simply has no anim map, and reads its static value. */
export interface PropKeyframe {
  /** seconds from the clip start */
  time: number
  /** numeric tracks use this; colour tracks leave it at 0 and carry `color` */
  value: number
  /** a colour track's value, such as "#ff6b1a" */
  color?: string
  ease?: Ease
  /** bezier control points for the segment leaving this keyframe, both 0..1 */
  c1?: [number, number]
  c2?: [number, number]
}

export interface Clip {
  id: string
  trackId: string
  type: ClipType
  assetId?: string
  name: string
  start: number
  duration: number
  inPoint: number
  speed: number
  speedCurve: 'none' | 'rampUp' | 'rampDown' | 'slowMiddle' | 'fastMiddle'
  /** keep the voice at its own pitch when the speed changes */
  preservePitch?: boolean
  curveAmount: number
  reverse: boolean
  volume: number
  muted: boolean
  fadeIn: number
  fadeOut: number
  /** marks a recorded or spoken clip, which ducking listens to */
  voice?: boolean
  /** how far this clip drops under a voice clip, 0 to 1 */
  duck?: number
  /** clips sharing this id move, select and delete together */
  group?: string
  /** noise reduction strength, 0 to 1 */
  denoise?: number
  /** voice enhance strength, presence and levelling, 0 to 1 */
  enhance?: number
  /** voice changer preset, built from WebAudio nodes so preview and export agree */
  voiceFx?: VoiceChanger
  /** a 3D LUT loaded from a .cube file, applied over the clip's own box */
  lut?: { name: string; size: number; data: number[]; amount: number }
  /** per-channel RGB curves, applied over the clip's own box */
  curves?: import('./lib/curves').Curves
  /** per colour range HSL, carried by adjustment clips */
  hsl?: import('./lib/hsl').HslSettings
  transform: { x: number; y: number; scale: number; rotation: number; opacity: number }
  keyframes: Keyframe[]
  /** animated properties outside the transform, keyed by path such as "filters.brightness" */
  anim?: Record<string, PropKeyframe[]>
  filters: Filters
  crop: Crop
  mask: Mask
  effect: ClipEffect
  /** a directional smear, drawn as a short trail of offset copies of the frame */
  motionBlur?: { amount: number; angle: number }
  wheels?: import('./lib/grade').Wheels
  flipH: boolean
  flipV: boolean
  blendMode: GlobalCompositeOperation
  chroma: ChromaKey
  transitionIn: Transition | null
  transitionOut: Transition | null
  text?: TextProps
  sticker?: { emoji?: string; shape?: import('./lib/shapes').ShapeId; color?: string }
  /** a layered figure or setting from the library; pose maps a part id to its angle in degrees */
  rig?: { id: string; pose?: Record<string, number> }
  /** the motion preset this clip is running, so a switch knows what it owns */
  motion?: string
}

/** A track's mixer strip. Every field at rest means the track passes through untouched. */
export interface TrackMix {
  /** shelf gain in dB at 200 Hz */
  low: number
  /** bell gain in dB at 1.6 kHz */
  mid: number
  /** shelf gain in dB at 5.2 kHz */
  high: number
  /** compressor amount, 0 off .. 1 heavy */
  comp: number
  /** ceiling on the track's peaks */
  limit: boolean
}

export interface Track {
  id: string
  kind: TrackKind
  name: string
  /** added by hand with the track button, rather than one of the tracks a new project starts with */
  custom?: boolean
  muted: boolean
  hidden: boolean
  locked: boolean
  volume: number
  /** mixer strip: EQ, compressor and limiter for everything on this track */
  mix?: TrackMix
}

export interface Background {
  type: 'color' | 'blur'
  color: string
  blur: number
}

/** A grade over the whole frame, not one clip: applied once, after every track is drawn. */
export type VoicePreset = 'none' | 'deep' | 'chipmunk' | 'robot' | 'radio' | 'echo'

/** A voice changer on a clip: a preset and how much of it to use. */
export interface VoiceChanger {
  preset: VoicePreset
  amount: number
}

export interface ProjectLook {
  /** the preset it started from, so the panel can show which one is on */
  preset: string
  /** 0 to 1, how much of the preset is applied */
  amount: number
  filters: Filters
}

export interface Project {
  /** beat positions in seconds, from the last detection run */
  beats?: number[]
  /** channel mark drawn over the whole timeline */
  watermark?: import('./lib/watermark').Watermark
  id: string
  name: string
  aspect: AspectKey
  fps: number
  /** what the export dialog opens with, set from the phone's Video quality tool */
  exportQuality?: { quality: '2160' | '1080' | '720' | '480' | 'source'; fps: number; bitrate: number }
  background: Background
  /** project-wide look, applied to the finished frame */
  look?: ProjectLook
  tracks: Track[]
  clips: Clip[]
  createdAt: number
  updatedAt: number
}

export type AssetKind = 'video' | 'audio' | 'image'

export interface MediaAsset {
  id: string
  name: string
  kind: AssetKind
  mime: string
  duration: number
  width: number
  height: number
  thumbnail: string | null
  peaks: number[]
  blob: Blob
  url: string
  size: number
  /** the browser could not decode this file: keep the name so the UI can say so */
  undecodable?: boolean
  /** a smaller copy that arrived through sync: good for the cut, not for a full-quality export */
  proxy?: boolean
  /** a downscaled copy for the editor: the canvas draws this, the export uses the original */
  previewUrl?: string
  previewBlob?: Blob
  /** the size the preview was made at, so the editor knows what it is drawing */
  previewWidth?: number
  previewHeight?: number
  /** a low-bitrate copy of a video for the editor's canvas: the export still reads the original */
  proxyUrl?: string
  proxyBlob?: Blob
  proxyWidth?: number
  proxyHeight?: number
}

export const ASPECTS: Record<AspectKey, { w: number; h: number; label: string }> = {
  '16:9': { w: 1920, h: 1080, label: '16:9 Landscape' },
  '9:16': { w: 1080, h: 1920, label: '9:16 Reels' },
  '1:1': { w: 1080, h: 1080, label: '1:1 Square' },
  '4:5': { w: 1080, h: 1350, label: '4:5 Portrait' },
  '21:9': { w: 1920, h: 823, label: '21:9 Cinema' },
}

export function frameSize(p: Project): { w: number; h: number } {
  return ASPECTS[p.aspect]
}
