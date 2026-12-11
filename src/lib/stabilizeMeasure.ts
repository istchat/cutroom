import { estimateShift, greyFrame, smoothPath, stabilizePlan } from './stabilize'
import { mkClip, newProject } from '../store/model'
import type { MediaAsset, Project } from '../types'

/**
 * Stabilization check. Two things get measured: does the motion estimator find a
 * shift that was applied on purpose, and does the correction actually remove the
 * shake without uncoupling the frame from its edges.
 */

const W = 64
const H = 36

/** Deterministic textured frame, drawn at a known offset. */
function frame(offsetX: number, offsetY: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const sx = x + offsetX
      const sy = y + offsetY
      // a pattern with structure in both axes, so a shift in either is visible
      const v = (Math.sin(sx * 0.7) + Math.cos(sy * 0.9) + Math.sin((sx + sy) * 0.35)) * 0.15 + 0.5
      const i = (y * W + x) * 4
      const byte = Math.max(0, Math.min(255, Math.round(v * 255)))
      data[i] = byte
      data[i + 1] = byte
      data[i + 2] = byte
      data[i + 3] = 255
    }
  }
  return data
}

export interface StabilizeReport {
  /** how often the estimator returned exactly the applied shift */
  exact: number
  cases: number
  worstShiftErrorPx: number
  shakeBefore: number
  shakeAfter: number
  reductionPct: number
  scale: number
  /** worst amount by which a correction could uncover an edge, should be <= 0 */
  worstOverhangPx: number
  error?: string
}

export async function measureStabilize(): Promise<StabilizeReport> {
  const empty: StabilizeReport = {
    exact: 0, cases: 0, worstShiftErrorPx: 0, shakeBefore: 0, shakeAfter: 0, reductionPct: 0, scale: 0, worstOverhangPx: 0,
  }
  try {
    const shifts = [
      [1, 0], [0, 1], [-2, 0], [0, -2], [3, 1], [-1, -3], [2, 2], [-3, 1],
    ]
    let exact = 0
    let worst = 0
    for (const [dx, dy] of shifts) {
      // frame(dx,dy) draws the pattern shifted by (dx,dy), which is content that
      // moved by (-dx,-dy): the estimator reports the motion of the content
      const a = greyFrame(frame(0, 0), W, H)
      const b = greyFrame(frame(dx, dy), W, H)
      const m = estimateShift(a, b, W, H)
      const err = Math.hypot(m.dx + dx, m.dy + dy)
      worst = Math.max(worst, err)
      if (err === 0) exact++
    }

    // a shaky path: the camera drifts one way while jittering, which is the case
    // where a naive stabilizer either lags or pumps
    const steps: { t: number; dx: number; dy: number }[] = []
    const jitter = [2, -2, 3, -1, -3, 1, 2, -2, 1, -1, 3, -3, 2, -2, 1, -1]
    for (let i = 0; i < jitter.length; i++) {
      steps.push({ t: i * 0.1, dx: jitter[i] * 0.5 + 0.2, dy: (jitter[jitter.length - 1 - i] || 0) * 0.4 })
    }
    const project: Project = { ...newProject('stabilize'), aspect: '9:16' }
    const asset: MediaAsset = {
      id: 'st', name: 'st', kind: 'video', mime: 'video/mp4', duration: 3, width: 1080, height: 1920,
      thumbnail: null, peaks: [], blob: new Blob([]), url: '', size: 0,
    }
    const clip = mkClip({ trackId: project.tracks[0].id, type: 'video', name: 'st', assetId: 'st', start: 0, duration: 1.6 })
    const plan = stabilizePlan(clip, asset, project, steps)
    // with a vertical source in a vertical project the fit is the full frame, so
    // half the overflow is the room a correction has before an edge shows
    const fit = Math.min(1080 / 1080, 1920 / 1920)
    const drawnW = 1080 * fit * plan.scale
    const drawnH = 1920 * fit * plan.scale
    let overhang = -Infinity
    for (const k of plan.keyframes) {
      overhang = Math.max(overhang, Math.abs(k.x) - (drawnW - 1080) / 2, Math.abs(k.y) - (drawnH - 1920) / 2)
    }
    const reduction = plan.shakeBefore > 0 ? 100 - (plan.shakeAfter / plan.shakeBefore) * 100 : 0
    return {
      exact,
      cases: shifts.length,
      worstShiftErrorPx: Math.round(worst * 100) / 100,
      shakeBefore: Math.round(plan.shakeBefore * 10) / 10,
      shakeAfter: Math.round(plan.shakeAfter * 10) / 10,
      reductionPct: Math.round(reduction),
      scale: Math.round(plan.scale * 100) / 100,
      worstOverhangPx: Math.round(overhang * 10) / 10,
    }
  } catch (e: any) {
    return { ...empty, error: e?.message || 'failed' }
  }
}

export { smoothPath }
