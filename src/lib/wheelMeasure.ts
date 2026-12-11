import { buildCurves, gradeRect, DEFAULT_WHEELS, type Wheels } from './grade'
import { ElementPool, seekElement } from './elements'
import { drawFrame, prepareFrame, warmImages } from './render'
import { mkClip, newProject } from '../store/model'
import { frameSize, type MediaAsset, type Project } from '../types'

/** Colour wheel check: how hard the grade bites, and what it costs per frame. */

function frame(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  const g = ctx.createLinearGradient(0, 0, w, 0)
  g.addColorStop(0, '#101010')
  g.addColorStop(1, '#f2f2f2')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  return c
}

function copy(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = src.width
  c.height = src.height
  c.getContext('2d')!.drawImage(src, 0, 0)
  return c
}

function zoneShift(a: ImageData, b: ImageData, lo: number, hi: number): number {
  let sum = 0
  let n = 0
  for (let i = 0; i < a.data.length; i += 4) {
    const l = (a.data[i] * 0.299 + a.data[i + 1] * 0.587 + a.data[i + 2] * 0.114)
    if (l < lo || l > hi) continue
    sum += (b.data[i] + b.data[i + 1] + b.data[i + 2]) - (a.data[i] + a.data[i + 1] + a.data[i + 2])
    n++
  }
  return n ? Math.round((sum / n / 3) * 10) / 10 : 0
}

function rms(a: ImageData, b: ImageData): number {
  let sum = 0
  for (let i = 0; i < a.data.length; i += 4) {
    const dr = a.data[i] - b.data[i]
    const dg = a.data[i + 1] - b.data[i + 1]
    const db = a.data[i + 2] - b.data[i + 2]
    sum += dr * dr + dg * dg + db * db
  }
  return Math.round(Math.sqrt(sum / (a.data.length / 4) / 3) * 10) / 10
}

function photoAsset(): MediaAsset {
  const c = document.createElement('canvas')
  c.width = 640
  c.height = 360
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 640, 360)
  g.addColorStop(0, '#0d1a2b')
  g.addColorStop(0.5, '#d9a24a')
  g.addColorStop(1, '#2a1a2e')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 640, 360)
  const url = c.toDataURL('image/png')
  return { id: 'wh', name: 'wh', kind: 'image', mime: 'image/png', duration: 5, width: 640, height: 360, thumbnail: url, peaks: [], blob: new Blob(), url, size: 0 }
}

/** Renders a real clip through drawFrame with and without wheels on the clip itself. */
async function clipRenderRms(wheels: Wheels | undefined): Promise<ImageData> {
  const asset = photoAsset()
  const p: Project = newProject('wheels')
  const track = p.tracks.find((t) => t.kind === 'video')!
  const clip = mkClip({ trackId: track.id, type: 'image', name: 'wh', assetId: 'wh', start: 0, duration: 3 })
  if (wheels) clip.wheels = wheels
  p.clips = [clip]
  const { w, h } = frameSize(p)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const pool = new ElementPool(false)
  await warmImages(p, { wh: asset }, pool, 1)
  await prepareFrame(p, { wh: asset }, pool, 1, seekElement)
  drawFrame(ctx, p, { wh: asset }, pool, 1, 1)
  return ctx.getImageData(0, 0, w, h)
}

export interface WheelReport {
  clipRenderRms: number
  ms1080: number
  ms540: number
  rmsFullGrade: number
  liftShadows: number
  liftHighlights: number
  gainShadows: number
  gainHighlights: number
  lutBuildMs: number
}

export async function measureWheels(): Promise<WheelReport> {
  const big = frame(1920, 1080)
  const small = frame(960, 540)

  const time = (canvas: HTMLCanvasElement, wheels: Wheels, runs: number) => {
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    const box = { x: 0, y: 0, w: canvas.width, h: canvas.height }
    const t0 = performance.now()
    for (let i = 0; i < runs; i++) gradeRect(ctx, box, wheels)
    return Math.round(((performance.now() - t0) / runs) * 10) / 10
  }

  const full: Wheels = {
    lift: { color: '#2040ff', strength: 0.35 },
    gamma: { color: '#20ff40', strength: 0.2 },
    gain: { color: '#ff4020', strength: 0.3 },
  }
  const liftOnly: Wheels = { ...DEFAULT_WHEELS, lift: { color: '#3060ff', strength: 0.6 } }
  const gainOnly: Wheels = { ...DEFAULT_WHEELS, gain: { color: '#ffb020', strength: 0.6 } }

  const base = copy(big)
  const baseData = base.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, 1920, 1080)
  const graded = copy(big)
  const gctx = graded.getContext('2d', { willReadFrequently: true })!
  gradeRect(gctx, { x: 0, y: 0, w: 1920, h: 1080 }, full)
  const fullData = gctx.getImageData(0, 0, 1920, 1080)

  const liftC = copy(big)
  const lctx = liftC.getContext('2d', { willReadFrequently: true })!
  gradeRect(lctx, { x: 0, y: 0, w: 1920, h: 1080 }, liftOnly)
  const liftData = lctx.getImageData(0, 0, 1920, 1080)

  const gainC = copy(big)
  const xctx = gainC.getContext('2d', { willReadFrequently: true })!
  gradeRect(xctx, { x: 0, y: 0, w: 1920, h: 1080 }, gainOnly)
  const gainData = xctx.getImageData(0, 0, 1920, 1080)

  const plainClip = await clipRenderRms(undefined)
  const gradedClip = await clipRenderRms(full)
  const clipRenderRmsValue = rms(plainClip, gradedClip)

  const t0 = performance.now()
  buildCurves({ lift: { color: '#123456', strength: 0.5 }, gamma: { color: '#654321', strength: 0.5 }, gain: { color: '#abcdef', strength: 0.5 } })
  const lutBuildMs = Math.round((performance.now() - t0) * 100) / 100

  return {
    clipRenderRms: clipRenderRmsValue,
    ms1080: time(big, full, 5),
    ms540: time(small, full, 5),
    rmsFullGrade: rms(baseData, fullData),
    liftShadows: zoneShift(baseData, liftData, 0, 64),
    liftHighlights: zoneShift(baseData, liftData, 192, 255),
    gainShadows: zoneShift(baseData, gainData, 0, 64),
    gainHighlights: zoneShift(baseData, gainData, 192, 255),
    lutBuildMs,
  }
}
