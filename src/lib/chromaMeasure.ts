import { ElementPool, seekElement } from './elements'
import { drawFrame, prepareFrame, warmImages } from './render'
import { defaultText, mkClip, newProject } from '../store/model'
import { frameSize, type MediaAsset } from '../types'

/** Chroma check: green goes away, the subject stays, and spill comes off the edges. */

const W = 320
const H = 180

function greenScreen(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  // a slightly uneven green, like a real screen, plus a shadowed corner
  const g = ctx.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, '#22c032')
  g.addColorStop(1, '#0f8a22')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  // the subject: a warm block, with a rim tinted by the screen light, which is what
  // real spill looks like and what survives the key
  ctx.fillStyle = '#8fbf6a'
  ctx.fillRect(96, 40, 140, 100)
  ctx.fillStyle = '#d97757'
  ctx.fillRect(104, 48, 124, 84)
  return c
}

function assetFrom(canvas: HTMLCanvasElement): MediaAsset {
  const url = canvas.toDataURL('image/png')
  return {
    id: 'chroma', name: 'chroma', kind: 'image', mime: 'image/png', duration: 5, width: W, height: H,
    thumbnail: url, peaks: [], blob: new Blob(), url, size: 0,
  }
}

async function render(spill: number, similarity = 28, smoothness = 18) {
  const asset = assetFrom(greenScreen())
  const p = newProject('chroma')
  p.background = { ...p.background, type: 'color', color: '#000000' }
  const track = p.tracks.find((t) => t.kind === 'video')!
  const clip = mkClip({ trackId: track.id, type: 'image', name: 'c', assetId: asset.id, start: 0, duration: 3 })
  clip.chroma = { enabled: true, color: '#22c032', similarity, smoothness, spill }
  p.clips = [clip]
  const { w, h } = frameSize(p)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const pool = new ElementPool(false)
  await warmImages(p, { [asset.id]: asset }, pool, 1)
  await prepareFrame(p, { [asset.id]: asset }, pool, 1, seekElement)
  drawFrame(ctx, p, { [asset.id]: asset }, pool, 1, 1)
  return ctx.getImageData(0, 0, w, h)
}

function count(img: ImageData, test: (r: number, g: number, b: number, a: number) => boolean) {
  let n = 0
  for (let i = 0; i < img.data.length; i += 4) {
    if (test(img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3])) n++
  }
  return n
}

export interface ChromaReport {
  backgroundLeft: number
  subjectKept: number
  spillPixelsNoFix: number
  spillPixelsWithFix: number
  greenExcessNoFix: number
  greenExcessWithFix: number
  edgePixels: number
}

export async function measureChroma(): Promise<ChromaReport> {
  const none = await render(0)
  const fixed = await render(0.8)
  // green-ish pixels that survived the key: the spill on the subject's rim
  const greenish = (r: number, g: number, b: number, a: number) => a > 40 && g > r + 25 && g > b + 25
  // how much green is left on pixels that survived, averaged: the spill figure
  const greenExcess = (img: ImageData) => {
    let sum = 0
    let n = 0
    for (let i = 0; i < img.data.length; i += 4) {
      if (img.data[i + 3] < 200) continue
      const excess = img.data[i + 1] - Math.max(img.data[i], img.data[i + 2])
      if (excess > 0) {
        sum += excess
        n++
      }
    }
    return n ? Math.round((sum / n) * 10) / 10 : 0
  }
  // the subject's own warm colour
  const warm = (r: number, g: number, b: number, a: number) => a > 200 && r > 150 && g > 80 && b < 140
  // the corner of the frame is pure background
  const corner = (img: ImageData) => {
    const d = img.data
    return d[0] + d[1] + d[2]
  }
  void corner
  return {
    backgroundLeft: count(none, greenish),
    subjectKept: count(none, warm),
    spillPixelsNoFix: count(none, greenish),
    spillPixelsWithFix: count(fixed, greenish),
    greenExcessNoFix: greenExcess(none),
    greenExcessWithFix: greenExcess(fixed),
    edgePixels: count(fixed, (r, g, b, a) => a > 0 && a < 250),
  }
}
