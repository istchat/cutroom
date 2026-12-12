import type { Clip, ClipType, Filters, MediaAsset, Project, TextProps, Track, TrackKind } from '../types'
import { uid } from '../lib/media'

export const DEFAULT_FILTERS: Filters = {
  brightness: 1,
  contrast: 1,
  saturation: 1,
  hue: 0,
  blur: 0,
  grayscale: 0,
  sepia: 0,
  bloom: 0,
  lift: 0,
  split: 0,
  splitHue: 195,
  tintAmount: 0,
  tintColor: '#ffffff',
  tintMode: 'multiply',
  tint2Color: '#000000',
  tint2Amount: 0,
  tint2Mode: 'screen',
  vignette: 0,
}

export function defaultText(): TextProps {
  return {
    content: 'Your text here',
    fontFamily: 'Inter, system-ui, sans-serif',
    fontSize: 72,
    fontWeight: 800,
    color: '#ffffff',
    align: 'center',
    lineHeight: 1.2,
    letterSpacing: 0,
    strokeColor: '#000000',
    strokeWidth: 0,
    backgroundColor: 'transparent',
    padding: 12,
    shadow: true,
    italic: false,
    uppercase: false,
    highlight: false,
  }
}

export function mkTrack(kind: TrackKind, name: string): Track {
  return { id: uid('track'), kind, name, muted: false, hidden: false, locked: false, volume: 1 }
}

export function mkClip(partial: Partial<Clip> & { trackId: string; type: ClipType; name: string }): Clip {
  return {
    id: uid('clip'),
    assetId: undefined,
    start: 0,
    duration: 4,
    inPoint: 0,
    speed: 1,
    speedCurve: 'none',
    curveAmount: 0.5,
    reverse: false,
    volume: 1,
    muted: false,
    fadeIn: 0,
    fadeOut: 0,
    transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
    keyframes: [],
    filters: { ...DEFAULT_FILTERS },
    crop: { top: 0, right: 0, bottom: 0, left: 0 },
    effect: { kind: 'none', amount: 0.5 },
    mask: { shape: 'none', x: 0, y: 0, width: 0.7, height: 0.7, rotation: 0, invert: false, feather: 0 },
    flipH: false,
    flipV: false,
    blendMode: 'source-over',
    chroma: { enabled: false, color: '#00ff00', similarity: 40, smoothness: 10 },
    transitionIn: null,
    transitionOut: null,
    ...partial,
  }
}

export function newProject(name = 'Untitled project'): Project {
  return {
    id: uid('proj'),
    name,
    aspect: '16:9',
    fps: 30,
    background: { type: 'color', color: '#000000', blur: 24 },
    tracks: [
      mkTrack('text', 'Text'),
      mkTrack('sticker', 'Stickers'),
      mkTrack('overlay', 'Overlay'),
      mkTrack('video', 'Video'),
      mkTrack('audio', 'Audio'),
    ],
    clips: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
}

export function projectDuration(p: Project): number {
  return p.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)
}

export function clipEnd(c: Clip): number {
  return c.start + c.duration
}

export function clipsOnTrack(p: Project, trackId: string): Clip[] {
  return p.clips.filter((c) => c.trackId === trackId).sort((a, b) => a.start - b.start)
}

export function trackById(p: Project, id: string): Track | undefined {
  return p.tracks.find((t) => t.id === id)
}

export function activeClipOnTrack(p: Project, trackId: string, time: number): Clip | null {
  let found: Clip | null = null
  for (const c of p.clips) {
    if (c.trackId !== trackId) continue
    if (time >= c.start && time < c.start + c.duration) {
      if (!found || c.start > found.start) found = c
    }
  }
  return found
}

export function cloneProject(p: Project): Project {
  return JSON.parse(JSON.stringify(p)) as Project
}

export function normalizeProject(p: Project) {
  p.clips.forEach((c) => {
    c.duration = Math.max(0.04, c.duration)
    c.start = Math.max(0, c.start)
    c.speed = Math.min(10, Math.max(0.1, c.speed))
  })
  p.clips.sort((a, b) => a.start - b.start)
}

export function compatibleTrack(p: Project, asset: MediaAsset): Track | undefined {
  if (asset.kind === 'audio') return p.tracks.find((t) => t.kind === 'audio')
  return p.tracks.find((t) => t.kind === 'video')
}
