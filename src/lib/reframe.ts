import type { Clip, Keyframe, MediaAsset, Project } from '../types'
import { ASPECTS } from '../types'

/**
 * Auto reframe: find what the eye lands on in each frame and keep it centred when
 * the project frame is a different shape from the source, which is the everyday
 * case of a 16:9 clip dropped into a 9:16 reel.
 *
 * The subject is found by saliency, not by face detection: the browser's face
 * detector is not available everywhere, and a saliency centroid also follows a
 * product, a hand or a moving object, which is most of his footage. The trade is
 * honest: on a busy frame it can be pulled by the busiest area, so the result is
 * ordinary keyframes he can nudge.
 */

export interface SubjectPoint {
  /** seconds from the clip's own start */
  t: number
  /** centre of interest, -0.5 to 0.5 of the frame, 0 being the middle */
  x: number
  y: number
  /** how concentrated the interest was, 0 when nothing stood out */
  weight: number
}

const ANALYSIS_W = 64
const ANALYSIS_H = 36

/**
 * Weighted centre of visual interest in one frame.
 *
 * Three signals, and a floor under all of them: saturation, how far a pixel's
 * brightness sits from the frame's median, and edge strength. The floor matters
 * as much as the signals, because flat texture on a wall produces a little of all
 * three everywhere and would otherwise drag the centre back to the middle of the
 * frame no matter where the subject is.
 */
export function saliencyCentroid(data: Uint8ClampedArray, w: number, h: number): { x: number; y: number; weight: number } {
  const n = w * h
  const lum = new Float32Array(n)
  const sat = new Float32Array(n)
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i] / 255
    const g = data[i + 1] / 255
    const b = data[i + 2] / 255
    lum[p] = r * 0.299 + g * 0.587 + b * 0.114
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    sat[p] = max > 0 ? (max - min) / max : 0
  }
  // median brightness, as the reference a subject has to stand out from
  const sorted = Array.from(lum).sort((a, b) => a - b)
  const median = sorted[Math.floor(sorted.length / 2)] || 0
  let sx = 0
  let sy = 0
  let sw = 0
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x
      const edge =
        Math.abs(lum[p] - lum[p - 1]) +
        Math.abs(lum[p] - lum[p + 1]) +
        Math.abs(lum[p] - lum[p - w]) +
        Math.abs(lum[p] - lum[p + w])
      const contrast = Math.abs(lum[p] - median)
      const raw = sat[p] * 1.5 + Math.max(0, contrast - 0.06) * 2 + edge * 0.5
      // anything under the floor is texture, not subject
      const wgt = raw > 0.12 ? raw : 0
      if (!wgt) continue
      sx += x * wgt
      sy += y * wgt
      sw += wgt
    }
  }
  if (sw <= 0) return { x: 0, y: 0, weight: 0 }
  return { x: sx / sw / (w - 1) - 0.5, y: sy / sw / (h - 1) - 0.5, weight: Math.min(1, sw / n) }
}

function seek(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      video.removeEventListener('seeked', finish)
      resolve()
    }
    video.addEventListener('seeked', finish)
    try {
      video.currentTime = Math.max(0, time)
    } catch {
      finish()
    }
    setTimeout(finish, 900)
  })
}

/** Samples the clip's own seconds and returns where the interest sits in each. */
export async function trackSubject(asset: MediaAsset, inPoint: number, duration: number, samples = 20): Promise<SubjectPoint[]> {
  const points: SubjectPoint[] = []
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.src = asset.url
  const ready = new Promise<void>((resolve) => {
    video.onloadeddata = () => resolve()
    video.onerror = () => resolve()
    setTimeout(resolve, 4000)
  })
  await ready
  if (!video.videoWidth) return points
  const canvas = document.createElement('canvas')
  canvas.width = ANALYSIS_W
  canvas.height = ANALYSIS_H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return points
  const step = Math.max(0.2, duration / Math.max(2, samples))
  for (let t = 0; t < duration; t += step) {
    await seek(video, inPoint + t)
    ctx.drawImage(video, 0, 0, ANALYSIS_W, ANALYSIS_H)
    const c = saliencyCentroid(ctx.getImageData(0, 0, ANALYSIS_W, ANALYSIS_H).data, ANALYSIS_W, ANALYSIS_H)
    points.push({ t, x: c.x, y: c.y, weight: c.weight })
  }
  video.removeAttribute('src')
  video.load()
  return points
}

/** Three point moving average, so a single noisy frame does not shake the shot. */
export function smoothPoints(points: SubjectPoint[]): SubjectPoint[] {
  if (points.length < 3) return points
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)]
    const b = points[Math.min(points.length - 1, i + 1)]
    return { ...p, x: (a.x + p.x + b.x) / 3, y: (a.y + p.y + b.y) / 3 }
  })
}

export interface ReframePlan {
  /** scale relative to the editor's fit, so the frame is filled rather than letterboxed */
  scale: number
  keyframes: Keyframe[]
  /** how far the subject had to be clamped to keep the frame covered, 0 to 1 */
  clamped: number
}

/**
 * Turns subject positions into transform keyframes. The clip is scaled up until
 * it covers the project frame, then each point becomes an offset that puts the
 * subject in the middle, clamped so no empty edge ever shows.
 */
export function reframePlan(
  clip: Clip,
  asset: MediaAsset,
  project: Project,
  points: SubjectPoint[],
): ReframePlan {
  const { w: W, h: H } = ASPECTS[project.aspect]
  const sw = asset.width || 1
  const sh = asset.height || 1
  const fit = Math.min(W / sw, H / sh)
  const cover = Math.max(W / sw, H / sh) / fit
  const scale = Math.max(1, cover)
  const s = fit * scale
  const drawnW = sw * s
  const drawnH = sh * s
  const maxX = Math.max(0, (drawnW - W) / 2)
  const maxY = Math.max(0, (drawnH - H) / 2)
  const smoothed = smoothPoints(points)
  let clamped = 0
  const keyframes: Keyframe[] = smoothed.map((p) => {
    const rawX = -p.x * drawnW
    const rawY = -p.y * drawnH
    const x = Math.max(-maxX, Math.min(maxX, rawX))
    const y = Math.max(-maxY, Math.min(maxY, rawY))
    if (Math.abs(rawX) > maxX + 0.5 || Math.abs(rawY) > maxY + 0.5) clamped++
    return {
      time: Math.max(0, Math.min(clip.duration, p.t)),
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      scale,
      rotation: 0,
      opacity: 1,
      ease: 'inOut' as const,
    }
  })
  return { scale, keyframes, clamped: points.length ? clamped / points.length : 0 }
}
