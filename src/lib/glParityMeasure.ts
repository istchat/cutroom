import { ElementPool } from './elements'
import { drawFrame, warmImages } from './render'
import { mkClip, newProject } from '../store/model'
import { GlPresenter } from './glPresenter'
import { applyCurvesCpu, curvesActive, defaultCurves, type Curves } from './curves'
import type { MediaAsset } from '../types'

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
  ctx.fillStyle = '#141414'
  ctx.fillRect(200, 96, 80, 54)
  const url = c.toDataURL('image/png')
  return { id: 'ph', name: 'ph', kind: 'image', mime: 'image/png', duration: 5, width: 320, height: 180, thumbnail: url, peaks: [], blob: new Blob(), url, size: 0 }
}

function sCurve(): Curves {
  const c = defaultCurves()
  c.rgb = [0, 0.14, 0.5, 0.86, 1]
  c.r = [0, 0.2, 0.55, 0.8, 1]
  c.b = [0.06, 0.28, 0.5, 0.7, 0.94]
  return c
}

function compare(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  let max = 0
  let sum = 0
  let over2 = 0
  const n = Math.min(a.length, b.length) / 4
  for (let i = 0; i < a.length; i += 4) {
    for (let k = 0; k < 3; k++) {
      const d = Math.abs(a[i + k] - b[i + k])
      if (d > max) max = d
      sum += d
      if (d > 2) {
        over2++
        break
      }
    }
  }
  return { maxDelta: max, meanDelta: +(sum / (n * 3)).toFixed(3), pixelsOver2: over2, pixels: n }
}

function mean(d: Uint8ClampedArray) {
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

async function run(w: number, h: number, curves: Curves | undefined, runs = 10) {
  const project = newProject('gl')
  const track = project.tracks.find((t) => t.kind === 'video')!
  const clip = mkClip({ trackId: track.id, type: 'image', name: 'ph', assetId: 'ph', start: 0, duration: 3 })
  project.clips = [clip]
  const assets = { ph: photo() }
  const pool = new ElementPool(false)
  const scale = Math.min(1, 1920 / Math.max(w, h))
  const cw = Math.round(w * scale)
  const ch = Math.round(h * scale)
  await warmImages(project, assets, pool, 0)

  const draw = (ctx: CanvasRenderingContext2D) => drawFrame(ctx, project, assets, pool, 0, scale)

  // path A: the 2D canvas the editor uses today, curves applied on the CPU
  const a = document.createElement('canvas')
  a.width = cw
  a.height = ch
  const actx = a.getContext('2d', { willReadFrequently: true })!
  draw(actx)
  const plain = actx.getImageData(0, 0, cw, ch)
  if (curves && curvesActive(curves)) applyCurvesCpu(actx, { x: 0, y: 0, w: cw, h: ch }, curves)
  const cpuCurved = actx.getImageData(0, 0, cw, ch)

  // path B: the same draw, presented through GL
  const gl = new GlPresenter(cw, ch)
  if (!gl.available) return { error: 'no webgl2' }
  gl.present(draw, curves)
  const read = document.createElement('canvas')
  read.width = cw
  read.height = ch
  const rctx = read.getContext('2d', { willReadFrequently: true })!
  rctx.drawImage(gl.canvas, 0, 0)
  const glOut = rctx.getImageData(0, 0, cw, ch)

  // timings: pure 2D draw, then the GL present (which includes the same draw)
  const t0 = performance.now()
  for (let i = 0; i < runs; i++) draw(actx)
  const drawMs = (performance.now() - t0) / runs
  let cpuMs = 0
  if (curves && curvesActive(curves)) {
    const t1 = performance.now()
    for (let i = 0; i < runs; i++) applyCurvesCpu(actx, { x: 0, y: 0, w: cw, h: ch }, curves)
    cpuMs = (performance.now() - t1) / runs
  }
  const t2 = performance.now()
  for (let i = 0; i < runs; i++) gl.present(draw, curves)
  const glMs = (performance.now() - t2) / runs

  return {
    size: `${cw}x${ch}`,
    parity: {
      noCurves: compare(plain.data, glOut.data),
      withCurves: curves && curvesActive(curves) ? compare(cpuCurved.data, glOut.data) : null,
    },
    mean2d: mean(plain.data),
    meanGl: mean(glOut.data),
    meanCpuCurved: curves && curvesActive(curves) ? mean(cpuCurved.data) : null,
    ms: { draw2d: +drawMs.toFixed(2), cpuCurves: +cpuMs.toFixed(2), glPresent: +glMs.toFixed(2) },
  }
}

/** ?measure=glparity compares the GL present path with the 2D path frame for frame, and times both. */
export async function measureGlParity() {
  const s = sCurve()
  return {
    preview720: { plain: await run(1280, 720, undefined), curved: await run(1280, 720, s) },
    export1080: { plain: await run(1920, 1080, undefined), curved: await run(1920, 1080, s) },
  }
}
