/**
 * Subject tracking without a model service: a patch from one frame is followed
 * through the rest of the clip by normalised cross-correlation over a small
 * search window. It follows whatever the user pointed at, which is enough for a
 * mask or a logo and honest about what it cannot do (it does not know what a
 * face is, and it loses a subject that leaves the frame or changes shape).
 */

export interface TrackBox {
  /** centre in video pixels */
  x: number
  y: number
  /** size in video pixels */
  w: number
  h: number
}

export interface TrackPoint {
  /** seconds into the clip */
  t: number
  x: number
  y: number
  /** correlation of the best match, 0..1 */
  score: number
}

/** Edge length of the square patch compared each frame, in tracking pixels. */
const PATCH = 24
/** How far the patch may move between samples, in tracking pixels. */
const SEARCH = 20
/** Width the frames are sampled at before matching. */
const SAMPLE_W = 320

function grey(img: ImageData): Float32Array {
  const out = new Float32Array(img.width * img.height)
  for (let i = 0, p = 0; i < img.data.length; i += 4, p++) {
    out[p] = 0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2]
  }
  return out
}

/** Normalised cross-correlation of the template against one candidate patch. */
function ncc(tpl: Float32Array, tplMean: number, frame: Float32Array, w: number, ox: number, oy: number): number {
  let sum = 0
  let sumSq = 0
  let cross = 0
  for (let y = 0; y < PATCH; y++) {
    const row = (oy + y) * w + ox
    for (let x = 0; x < PATCH; x++) {
      const v = frame[row + x]
      sum += v
      sumSq += v * v
      cross += v * tpl[y * PATCH + x]
    }
  }
  const n = PATCH * PATCH
  const mean = sum / n
  const variance = sumSq - n * mean * mean
  if (variance <= 1e-6) return 0
  // tpl is already mean-centred, so the dot product is the covariance
  return cross / Math.sqrt(variance * n * tpl.reduce((a, b) => a + b * b, 0) / n)
}

function patchAt(src: Float32Array, w: number, h: number, cx: number, cy: number): Float32Array | null {
  const ox = Math.round(cx - PATCH / 2)
  const oy = Math.round(cy - PATCH / 2)
  if (ox < 0 || oy < 0 || ox + PATCH > w || oy + PATCH > h) return null
  const out = new Float32Array(PATCH * PATCH)
  for (let y = 0; y < PATCH; y++) {
    for (let x = 0; x < PATCH; x++) out[y * PATCH + x] = src[(oy + y) * w + ox + x]
  }
  let mean = 0
  for (let i = 0; i < out.length; i++) mean += out[i]
  mean /= out.length
  for (let i = 0; i < out.length; i++) out[i] -= mean
  return out
}

export interface TrackOptions {
  /** seconds between samples */
  step?: number
  /** stop early when the match drops below this */
  minScore?: number
}

/**
 * Follow a box through a video. The element is seeked frame by frame, so this
 * works on any decoded source and matches what the editor draws.
 */
export async function trackBox(
  video: HTMLVideoElement,
  start: TrackBox,
  duration: number,
  options: TrackOptions = {},
): Promise<TrackPoint[]> {
  const step = Math.max(0.02, options.step ?? 1 / 15)
  const minScore = options.minScore ?? 0.35
  const vw = video.videoWidth || 640
  const vh = video.videoHeight || 360
  const scale = Math.min(1, SAMPLE_W / vw)
  const w = Math.max(PATCH + 2, Math.round(vw * scale))
  const h = Math.max(PATCH + 2, Math.round(vh * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return []

  const seekTo = (t: number) =>
    new Promise<void>((resolve) => {
      let done = false
      const finish = () => {
        if (done) return
        done = true
        video.removeEventListener('seeked', finish)
        resolve()
      }
      video.addEventListener('seeked', finish)
      try {
        video.currentTime = Math.min(Math.max(0, t), Math.max(0, (video.duration || duration) - 0.001))
      } catch {
        finish()
        return
      }
      setTimeout(finish, 2000)
    })

  /**
   * A seek resolves before the decoder has presented the new frame, and drawing
   * the old one makes the tracker chase its own tail: wait for the presented
   * frame (requestVideoFrameCallback) or two paints before reading pixels.
   */
  const frameReady = () =>
    new Promise<void>((resolve) => {
      let done = false
      const finish = () => {
        if (done) return
        done = true
        resolve()
      }
      const anyV = video as unknown as { requestVideoFrameCallback?: (cb: () => void) => number }
      // whichever comes first: the presented frame, two paints, or a short cap
      if (typeof anyV.requestVideoFrameCallback === 'function') anyV.requestVideoFrameCallback(finish)
      requestAnimationFrame(() => requestAnimationFrame(finish))
      setTimeout(finish, 120)
    })

  const frameAt = (t: number) => {
    ctx.drawImage(video, 0, 0, w, h)
    return grey(ctx.getImageData(0, 0, w, h))
  }

  await seekTo(0)
  await frameReady()
  let frame = frameAt(0)
  // the starting box is in video pixels; the matcher works in sample pixels
  let cx = start.x * scale
  let cy = start.y * scale
  let tpl = patchAt(frame, w, h, cx, cy)
  if (!tpl) {
    // a box touching the edge: pull its centre inward so the patch fits
    cx = Math.max(PATCH / 2, Math.min(w - PATCH / 2, cx))
    cy = Math.max(PATCH / 2, Math.min(h - PATCH / 2, cy))
    tpl = patchAt(frame, w, h, cx, cy)
    if (!tpl) return []
  }
  const tplEnergy = Math.sqrt(tpl.reduce((a, b) => a + b * b, 0) / tpl.length)
  // a flat patch has nothing to follow: say so instead of drifting over the
  // background, which is what a weak match does
  if (tplEnergy < 6) return []

  const points: TrackPoint[] = [{ t: 0, x: cx / scale, y: cy / scale, score: 1 }]
  for (let t = step; t <= duration + 1e-6; t += step) {
    await seekTo(t)
    await frameReady()
    frame = frameAt(t)
    let best = -1
    let bx = cx
    let by = cy
    const r = SEARCH
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const ox = Math.round(cx - PATCH / 2 + dx)
        const oy = Math.round(cy - PATCH / 2 + dy)
        if (ox < 0 || oy < 0 || ox + PATCH > w || oy + PATCH > h) continue
        const s = ncc(tpl, 0, frame, w, ox, oy)
        if (s > best) {
          best = s
          bx = ox + PATCH / 2
          by = oy + PATCH / 2
        }
      }
    }
    if (best < minScore) break
    cx = bx
    cy = by
    points.push({ t: Math.round(t * 1000) / 1000, x: cx / scale, y: cy / scale, score: Math.round(best * 1000) / 1000 })
  }
  return points
}

/**
 * The tracked path as mask-centre keyframes. The renderer places the mask at
 * frame centre plus mask.x times the frame width, so 0 is the middle and +/-0.5
 * reaches the edges: the conversion is a plain offset, not a doubling.
 */
export function toMaskKeyframes(points: TrackPoint[], videoW: number, videoH: number) {
  return points.map((p) => ({
    t: p.t,
    x: Math.max(-0.5, Math.min(0.5, p.x / Math.max(1, videoW) - 0.5)),
    y: Math.max(-0.5, Math.min(0.5, p.y / Math.max(1, videoH) - 0.5)),
  }))
}

/** A mask centre in frame space back to video pixels, for seeding the tracker. */
export function maskToPixels(x: number, y: number, videoW: number, videoH: number) {
  return { x: (x + 0.5) * videoW, y: (y + 0.5) * videoH }
}

// a handle for the browser harnesses: run the tracker without the UI
;(globalThis as Record<string, unknown>).__tracker = { trackBox, toMaskKeyframes, maskToPixels }
