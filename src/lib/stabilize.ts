import type { Clip, Keyframe, MediaAsset, Project } from '../types'
import { ASPECTS } from '../types'

/**
 * Stabilization: measure how far the frame moved between samples, then move the
 * clip back the other way with keyframes, zoomed in just enough that the
 * correction never uncovers an edge.
 *
 * Only translation is corrected. Roll and scale wobble are not, and that is a
 * deliberate limit: estimating rotation from a low resolution sample is where
 * stabilizers start inventing motion that is not there, and a wrong correction is
 * worse than none.
 */

const ANALYSIS_W = 64
const ANALYSIS_H = 36
const SEARCH = 4

/** Grey copy of a frame, for matching. */
export function greyFrame(data: Uint8ClampedArray, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h)
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    out[p] = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255
  }
  return out
}

/**
 * Best whole pixel shift between two frames, by lowest absolute difference over
 * the overlapping area. Returns the motion of the content: a subject that moved
 * right by 2 gives dx 2.
 */
export function estimateShift(prev: Float32Array, next: Float32Array, w = ANALYSIS_W, h = ANALYSIS_H, search = SEARCH): { dx: number; dy: number; score: number } {
  let best = { dx: 0, dy: 0, score: Infinity }
  for (let dy = -search; dy <= search; dy++) {
    for (let dx = -search; dx <= search; dx++) {
      let sum = 0
      let n = 0
      const x0 = Math.max(0, dx)
      const x1 = Math.min(w, w + dx)
      const y0 = Math.max(0, dy)
      const y1 = Math.min(h, h + dy)
      for (let y = y0; y < y1; y += 2) {
        const rowNext = y * w
        const rowPrev = (y - dy) * w
        for (let x = x0; x < x1; x += 2) {
          sum += Math.abs(next[rowNext + x] - prev[rowPrev + x - dx])
          n++
        }
      }
      if (!n) continue
      const score = sum / n
      if (score < best.score) best = { dx, dy, score }
    }
  }
  return best
}

/** Moving average, the path the camera would have had without the shake. */
export function smoothPath(values: number[], radius = 3): number[] {
  return values.map((_, i) => {
    let sum = 0
    let n = 0
    for (let k = -radius; k <= radius; k++) {
      const j = i + k
      if (j < 0 || j >= values.length) continue
      sum += values[j]
      n++
    }
    return sum / Math.max(1, n)
  })
}

export interface StabilizePlan {
  /** scale relative to the editor's fit, above 1 to give the correction room */
  scale: number
  keyframes: Keyframe[]
  /** shake before correction, in source pixels */
  shakeBefore: number
  /** shake left after correction, in source pixels */
  shakeAfter: number
}

/**
 * Turns measured motion into counter-motion keyframes. The path is accumulated,
 * smoothed, and the difference between the real path and the smooth one is what
 * gets cancelled out.
 */
export function stabilizePlan(
  clip: Clip,
  asset: MediaAsset,
  project: Project,
  shifts: { t: number; dx: number; dy: number }[],
): StabilizePlan {
  const { w: W, h: H } = ASPECTS[project.aspect]
  const sw = asset.width || 1
  const sh = asset.height || 1
  const fit = Math.min(W / sw, H / sh)
  if (!shifts.length) return { scale: 1, keyframes: [], shakeBefore: 0, shakeAfter: 0 }

  // accumulate the measured steps into a path in analysis pixels
  const pathX: number[] = []
  const pathY: number[] = []
  let ax = 0
  let ay = 0
  shifts.forEach((s, i) => {
    if (i > 0) {
      ax += s.dx
      ay += s.dy
    }
    pathX.push(ax)
    pathY.push(ay)
  })
  const smoothX = smoothPath(pathX)
  const smoothY = smoothPath(pathY)
  // one bad sample (a flash, a cut, a whip) would otherwise set the zoom for the
  // whole clip, so the correction is capped at a high percentile of itself
  const pct = (arr: number[], q: number) => {
    const sorted = [...arr].map(Math.abs).sort((a, b) => a - b)
    return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] || 0
  }
  const capX = Math.max(0.2, pct(pathX.map((v, i) => smoothX[i] - v), 0.9) * 1.5)
  const capY = Math.max(0.2, pct(pathY.map((v, i) => smoothY[i] - v), 0.9) * 1.5)
  const clamp = (v: number, cap: number) => Math.max(-cap, Math.min(cap, v))
  const corrX = pathX.map((v, i) => clamp(smoothX[i] - v, capX))
  const corrY = pathY.map((v, i) => clamp(smoothY[i] - v, capY))

  // shake is the part of the path that the smoothing disagrees with, not the
  // whole path: a camera that pans steadily is not shaking, and counting the pan
  // would make a perfect stabilizer look like it did nothing
  const devFromSmooth = (arr: number[], smooth: number[]) => {
    const diffs = arr.map((v, i) => v - smooth[i])
    const mean = diffs.reduce((a, b) => a + b, 0) / diffs.length
    return Math.sqrt(diffs.reduce((a, b) => a + (b - mean) * (b - mean), 0) / diffs.length)
  }
  const shakeBefore = Math.hypot(devFromSmooth(pathX, smoothX), devFromSmooth(pathY, smoothY)) * (sw / ANALYSIS_W)
  const residualX = pathX.map((v, i) => v + corrX[i])
  const residualY = pathY.map((v, i) => v + corrY[i])
  const shakeAfter =
    Math.hypot(devFromSmooth(residualX, smoothPath(residualX)), devFromSmooth(residualY, smoothPath(residualY))) *
    (sw / ANALYSIS_W)

  const maxCorrX = Math.max(...corrX.map(Math.abs)) * (sw / ANALYSIS_W)
  const maxCorrY = Math.max(...corrY.map(Math.abs)) * (sh / ANALYSIS_H)
  // zoom just enough that the largest correction still covers the frame
  const scale = 1 + Math.max((2 * maxCorrX) / Math.max(1, sw * fit), (2 * maxCorrY) / Math.max(1, sh * fit)) + 0.01
  const s = fit * scale
  const keyframes: Keyframe[] = shifts.map((p, i) => ({
    time: Math.max(0, Math.min(clip.duration, p.t)),
    x: Math.round(corrX[i] * (sw / ANALYSIS_W) * s * 10) / 10,
    y: Math.round(corrY[i] * (sh / ANALYSIS_H) * s * 10) / 10,
    scale,
    rotation: 0,
    opacity: 1,
    ease: 'inOut' as const,
  }))
  return { scale, keyframes, shakeBefore, shakeAfter }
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

/** Samples the clip and measures the step between consecutive frames. */
export async function measureShake(asset: MediaAsset, inPoint: number, duration: number, samples = 20): Promise<{ t: number; dx: number; dy: number }[]> {
  const out: { t: number; dx: number; dy: number }[] = []
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.src = asset.url
  await new Promise<void>((resolve) => {
    video.onloadeddata = () => resolve()
    video.onerror = () => resolve()
    setTimeout(resolve, 4000)
  })
  if (!video.videoWidth) return out
  const canvas = document.createElement('canvas')
  canvas.width = ANALYSIS_W
  canvas.height = ANALYSIS_H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return out
  const step = Math.max(0.1, duration / Math.max(2, samples))
  let prev: Float32Array | null = null
  for (let t = 0; t < duration; t += step) {
    await seek(video, inPoint + t)
    ctx.drawImage(video, 0, 0, ANALYSIS_W, ANALYSIS_H)
    const grey = greyFrame(ctx.getImageData(0, 0, ANALYSIS_W, ANALYSIS_H).data, ANALYSIS_W, ANALYSIS_H)
    if (prev) {
      const m = estimateShift(prev, grey)
      out.push({ t, dx: m.dx, dy: m.dy })
    }
    prev = grey
  }
  video.removeAttribute('src')
  video.load()
  return out
}
