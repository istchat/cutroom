import { saliencyCentroid, reframePlan, smoothPoints, type SubjectPoint } from './reframe'
import { mkClip, newProject } from '../store/model'
import type { MediaAsset, Project } from '../types'

/**
 * Auto reframe check. Two questions, measured rather than eyeballed: does the
 * tracker find a subject that was drawn at a known place, and do the keyframes it
 * writes ever expose an empty edge when the clip is scaled to cover the frame.
 */

const W = 64
const H = 36

/** A frame with one obvious subject at a known place, plus mild clutter. */
function frameAt(cx: number, cy: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(W * H * 4)
  let seed = 7
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    return seed / 0x7fffffff
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      // flat grey background with light texture
      const bg = 110 + rnd() * 12
      let r = bg
      let g = bg
      let b = bg
      const d = Math.hypot(x - cx, y - cy)
      if (d < 6) {
        // saturated warm blob: the subject
        r = 235
        g = 120
        b = 40
      }
      data[i] = r
      data[i + 1] = g
      data[i + 2] = b
      data[i + 3] = 255
    }
  }
  return data
}

export interface ReframeReport {
  samples: number
  maxErrorPx: number
  meanErrorPx: number
  weightMin: number
  scale: number
  keyframes: number
  /** largest gap between the drawn frame edge and the project frame, should be <= 0 */
  worstOverhangPx: number
  error?: string
}

export async function measureReframe(): Promise<ReframeReport> {
  const empty: ReframeReport = {
    samples: 0, maxErrorPx: 0, meanErrorPx: 0, weightMin: 0, scale: 0, keyframes: 0, worstOverhangPx: 0,
  }
  try {
    const truths: { x: number; y: number }[] = [
      { x: 12, y: 8 }, { x: 32, y: 18 }, { x: 52, y: 28 }, { x: 20, y: 26 }, { x: 44, y: 10 },
    ]
    const errors: number[] = []
    let weightMin = 1
    const points: SubjectPoint[] = []
    truths.forEach((truth, i) => {
      const c = saliencyCentroid(frameAt(truth.x, truth.y), W, H)
      // centroid comes back in -0.5..0.5 of the frame; compare in pixels
      const px = (c.x + 0.5) * (W - 1)
      const py = (c.y + 0.5) * (H - 1)
      errors.push(Math.hypot(px - truth.x, py - truth.y))
      weightMin = Math.min(weightMin, c.weight)
      points.push({ t: i * 0.5, x: c.x, y: c.y, weight: c.weight })
    })
    // a 16:9 clip inside a 9:16 project is the everyday case
    const project: Project = { ...newProject('reframe'), aspect: '9:16' }
    const asset: MediaAsset = {
      id: 'rf', name: 'rf', kind: 'video', mime: 'video/mp4', duration: 4, width: 1920, height: 1080,
      thumbnail: null, peaks: [], blob: new Blob([]), url: '', size: 0,
    }
    const clip = mkClip({ trackId: project.tracks[0].id, type: 'video', name: 'rf', assetId: 'rf', start: 0, duration: 2.5 })
    const plan = reframePlan(clip, asset, project, smoothPoints(points))
    // the drawn frame must cover the project frame: half the overflow has to be
    // at least the offset used, otherwise a letterboxed edge would show
    const drawnW = 1920 * Math.min(1080 / 1920, 1920 / 1080) * plan.scale
    const drawnH = 1080 * Math.min(1080 / 1920, 1920 / 1080) * plan.scale
    let worst = -Infinity
    for (const k of plan.keyframes) {
      worst = Math.max(worst, Math.abs(k.x) - (drawnW - 1080) / 2, Math.abs(k.y) - (drawnH - 1920) / 2)
    }
    return {
      samples: truths.length,
      maxErrorPx: Math.round(Math.max(...errors) * 100) / 100,
      meanErrorPx: Math.round((errors.reduce((a, b) => a + b, 0) / errors.length) * 100) / 100,
      weightMin: Math.round(weightMin * 1000) / 1000,
      scale: Math.round(plan.scale * 100) / 100,
      keyframes: plan.keyframes.length,
      worstOverhangPx: Math.round(worst * 10) / 10,
    }
  } catch (e: any) {
    return { ...empty, error: e?.message || 'failed' }
  }
}
