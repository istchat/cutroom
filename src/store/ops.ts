import type { Clip, MediaAsset, Project } from '../types'
import { uid } from '../lib/media'
import { mkClip } from './model'

/** Splits a clip in place at an absolute timeline time, pushing the right half into the project. */
export function splitClipInPlace(c: Clip, p: Project, time: number) {
  const local = time - c.start
  if (local <= 0.05 || local >= c.duration - 0.05) return
  const right: Clip = JSON.parse(JSON.stringify(c))
  right.id = uid('clip')
  right.start = time
  right.duration = c.duration - local
  if (!c.reverse) right.inPoint = c.inPoint + local * c.speed
  right.keyframes = (right.keyframes || []).filter((k) => k.time >= local).map((k) => ({ ...k, time: k.time - local }))
  c.duration = local
  c.keyframes = (c.keyframes || []).filter((k) => k.time <= local)
  p.clips.push(right)
}

/** Applies a trim delta (in seconds) to one edge, keeping the source window valid. */
export function applyTrim(c: Clip, edge: 'left' | 'right', delta: number) {
  if (edge === 'left') {
    if (delta >= 0) {
      const d = Math.min(delta, c.duration - 0.1)
      c.start += d
      c.duration -= d
      if (!c.reverse) c.inPoint += d * c.speed
    } else {
      const back = Math.min(-delta, c.inPoint / Math.max(0.0001, c.speed))
      c.start -= back
      c.duration += back
      if (!c.reverse) c.inPoint -= back * c.speed
    }
    return
  }
  if (delta >= 0) {
    c.duration += delta
  } else {
    const cut = Math.min(-delta, c.duration - 0.1)
    c.duration -= cut
    if (c.reverse) c.inPoint += cut * c.speed
  }
}

export function clipFromAsset(asset: MediaAsset, trackId: string, start: number): Clip {
  return mkClip({
    trackId,
    type: asset.kind === 'audio' ? 'audio' : asset.kind === 'image' ? 'image' : 'video',
    name: asset.name,
    assetId: asset.id,
    start,
    duration: asset.kind === 'image' ? 5 : Math.max(0.2, asset.duration || 5),
  })
}

export function detachedAudioClip(source: Clip, trackId: string): Clip {
  return mkClip({
    trackId,
    type: 'audio',
    name: `${source.name} (audio)`,
    assetId: source.assetId,
    start: source.start,
    duration: source.duration,
    inPoint: source.inPoint,
    speed: source.speed,
    reverse: source.reverse,
    volume: source.volume,
    fadeIn: source.fadeIn,
    fadeOut: source.fadeOut,
  })
}
