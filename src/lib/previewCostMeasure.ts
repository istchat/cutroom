import { ElementPool } from './elements'
import { drawFrame, warmImages } from './render'
import { mkClip, newProject } from '../store/model'
import { defaultCurves, type Curves } from './curves'
import type { MediaAsset, Project } from '../types'

/** A test photo drawn in code, so the harness needs no network. */
function photo(seed: number): MediaAsset {
  const c = document.createElement('canvas')
  c.width = 320
  c.height = 180
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 320, 180)
  g.addColorStop(0, seed % 2 ? '#1d4a78' : '#264f2f')
  g.addColorStop(0.45, '#e6b45a')
  g.addColorStop(1, '#331f2c')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 320, 180)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(40, 30, 60, 60)
  const url = c.toDataURL('image/png')
  return { id: 'p' + seed, name: 'p' + seed, kind: 'image', mime: 'image/png', duration: 5, width: 320, height: 180, thumbnail: url, peaks: [], blob: new Blob(), url, size: 0 }
}

/** A strong S-curve: it moves every pixel, so it is the honest worst case. */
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

type Shape = 'light' | 'stack' | 'stackGraded'

function build(shape: Shape): { project: Project; assets: Record<string, MediaAsset> } {
  const project = newProject('cost')
  const tracks = project.tracks.filter((t) => t.kind === 'video')
  const assets: Record<string, MediaAsset> = { p1: photo(1), p2: photo(2) }
  const one = mkClip({ trackId: tracks[0].id, type: 'image', name: 'p1', assetId: 'p1', start: 0, duration: 3 })
  if (shape !== 'light') {
    const two = mkClip({ trackId: (tracks[1] || tracks[0]).id, type: 'image', name: 'p2', assetId: 'p2', start: 0, duration: 3 })
    if (shape === 'stackGraded') {
      one.curves = sCurve()
      two.curves = sCurve()
    }
    project.clips = [one, two]
  } else {
    project.clips = [one]
  }
  return { project, assets }
}

async function timeShape(shape: Shape, maxEdge: number, runs = 15) {
  const { project, assets } = build(shape)
  const pool = new ElementPool(false)
  const scale = Math.min(1, maxEdge / 1920)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(1920 * scale)
  canvas.height = Math.round(1080 * scale)
  const ctx = canvas.getContext('2d')!
  await warmImages(project, assets, pool, 0)
  drawFrame(ctx, project, assets, pool, 0, scale)
  // one discarded pass so any first-run allocation stays out of the number
  drawFrame(ctx, project, assets, pool, 0, scale)
  const t0 = performance.now()
  for (let i = 0; i < runs; i++) drawFrame(ctx, project, assets, pool, 0, scale)
  const ms = (performance.now() - t0) / runs
  return { size: `${canvas.width}x${canvas.height}`, msPerFrame: +ms.toFixed(2), mean: mean(ctx) }
}

/**
 * ?measure=previewcost times the real preview draw path at the two sizes the
 * editor picks between: the 1280 cap it uses normally and the 900 cap it drops
 * to while a curve is on. Light is one picture clip, stack is two composited
 * clips, stackGraded adds the strong S-curve to both of them.
 */
export async function measurePreviewCost() {
  const shapes: Shape[] = ['light', 'stack', 'stackGraded']
  const out: Record<string, Record<string, unknown>> = {}
  for (const shape of shapes) {
    out[shape] = {
      cap1280: await timeShape(shape, 1280),
      cap900: await timeShape(shape, 900),
    }
  }
  return out
}
