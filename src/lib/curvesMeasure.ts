import { ElementPool } from './elements'
import { drawFrame, warmImages } from './render'
import { mkClip, newProject } from '../store/model'
import { defaultCurves, type Curves } from './curves'
import type { MediaAsset } from '../types'

/** A test photo drawn in code, so the harness needs no network. */
function photo(): MediaAsset {
  const c = document.createElement('canvas')
  c.width = 320
  c.height = 180
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 320, 180)
  g.addColorStop(0, '#1d4a78')
  g.addColorStop(0.45, '#e6b45a')
  g.addColorStop(1, '#331f2c')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 320, 180)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(40, 30, 60, 60)
  const url = c.toDataURL('image/png')
  return { id: 'ph', name: 'ph', kind: 'image', mime: 'image/png', duration: 5, width: 320, height: 180, thumbnail: url, peaks: [], blob: new Blob(), url, size: 0 }
}

/** A strong S-curve, the shape that actually costs pixels: it moves every value. */
function sCurve(): Curves {
  const c = defaultCurves()
  c.rgb = [0, 0.14, 0.5, 0.86, 1]
  c.r = [0, 0.2, 0.55, 0.8, 1]
  c.b = [0.06, 0.28, 0.5, 0.7, 0.94]
  return c
}

function mean(ctx: CanvasRenderingContext2D) {
  const d = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data
  let r = 0
  let g = 0
  let b = 0
  let n = 0
  for (let i = 0; i < d.length; i += 400) {
    r += d[i]
    g += d[i + 1]
    b += d[i + 2]
    n++
  }
  return [Math.round(r / n), Math.round(g / n), Math.round(b / n)]
}

async function timeDraws(w: number, h: number, curves: Curves | undefined, runs = 12) {
  const project = newProject('curves')
  const track = project.tracks.find((t) => t.kind === 'video')!
  const clip = mkClip({ trackId: track.id, type: 'image', name: 'ph', assetId: 'ph', start: 0, duration: 3 })
  if (curves) clip.curves = curves
  project.clips = [clip]
  const assets = { ph: photo() }
  const pool = new ElementPool(false)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 1920 / Math.max(w, h))
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d')!
  await warmImages(project, assets, pool, 0)
  drawFrame(ctx, project, assets, pool, 0, scale)
  const t0 = performance.now()
  for (let i = 0; i < runs; i++) drawFrame(ctx, project, assets, pool, 0, scale)
  const ms = (performance.now() - t0) / runs
  return { size: `${canvas.width}x${canvas.height}`, msPerFrame: +ms.toFixed(2), mean: mean(ctx) }
}

/**
 * ?measure=curves proves two things about RGB curves: that a curve changes the
 * picture, and what it costs per frame at preview size and at export size.
 */
export async function measureCurves() {
  const s = sCurve()
  return {
    preview720: { off: await timeDraws(1280, 720, undefined), on: await timeDraws(1280, 720, s) },
    export1080: { off: await timeDraws(1920, 1080, undefined), on: await timeDraws(1920, 1080, s) },
  }
}
