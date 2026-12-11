import { frameAt, gifSource } from './gifPlayback'
import { ElementPool } from './elements'
import { drawFrame } from './render'
import { mkClip, newProject } from '../store/model'
import { frameSize, type MediaAsset } from '../types'

/** GIF check: a real animated GIF must decode to frames and render by clip time. */

export interface GifReport {
  bytes: number
  frames: number
  totalMs: number
  coloursByTime: { ms: number; rgb: number[] }[]
  rendererColours: { t: number; rgb: number[] }[]
  matches: boolean
  error?: string
}

function emptyReport(): GifReport {
  return { bytes: 0, frames: 0, totalMs: 0, coloursByTime: [], rendererColours: [], matches: false }
}

export async function measureGif(): Promise<GifReport> {
  const res = await fetch('/samples/anim-test.gif')
  if (!res.ok) return { ...emptyReport(), error: `fixture ${res.status}` }
  const blob = await res.blob()
  const report: GifReport = { ...emptyReport(), bytes: blob.size }

  let decodeError = ''
  try {
    const Decoder: any = (globalThis as any).ImageDecoder
    const probe = new Decoder({ data: await blob.arrayBuffer(), type: 'image/gif' })
    await probe.tracks.ready
  } catch (e: any) {
    decodeError = String(e && e.message)
  }
  if (decodeError) return { ...report, error: 'ImageDecoder rejected the file: ' + decodeError }

  const asset: MediaAsset = {
    id: 'gif-test',
    name: 'anim-test.gif',
    kind: 'image',
    mime: 'image/gif',
    duration: 5,
    width: 64,
    height: 64,
    thumbnail: null,
    peaks: [],
    blob,
    url: URL.createObjectURL(blob),
    size: blob.size,
  }

  // the first call starts decoding and returns undefined, so ask again until it is ready
  gifSource(asset.id, blob)
  let decoded = null as ReturnType<typeof gifSource> | null
  for (let i = 0; i < 80; i++) {
    await new Promise((r) => setTimeout(r, 50))
    const now = gifSource(asset.id, blob)
    if (now && now.ready) {
      decoded = now
      break
    }
  }
  if (!decoded) return { ...report, error: 'decode produced no frames' }

  const coloursByTime = [50, 750, 950].map((ms) => {
    const bitmap = frameAt(decoded, ms)
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 64
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    if (bitmap) ctx.drawImage(bitmap, 0, 0)
    const d = ctx.getImageData(32, 32, 1, 1).data
    return { ms, rgb: [d[0], d[1], d[2]] }
  })

  const p = newProject('gif')
  const track = p.tracks.find((t) => t.kind === 'video')!
  p.clips = [mkClip({ trackId: track.id, type: 'image', name: 'gif', assetId: asset.id, start: 0, duration: 3 })]
  const { w, h } = frameSize(p)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const pool = new ElementPool(false)
  const rendererColours = [0.05, 0.75, 0.95].map((t) => {
    drawFrame(ctx, p, { [asset.id]: asset }, pool, t, 1)
    const d = ctx.getImageData(Math.round(w / 2), Math.round(h / 2), 1, 1).data
    return { t, rgb: [d[0], d[1], d[2]] }
  })

  const near = (a: number[], b: number[]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 90
  const distinct = !near(rendererColours[0].rgb, rendererColours[1].rgb) && !near(rendererColours[1].rgb, rendererColours[2].rgb)
  const matches =
    decoded.frames.length >= 2 &&
    rendererColours.every((c, i) => near(c.rgb, coloursByTime[i].rgb)) &&
    distinct

  return { ...report, frames: decoded.frames.length, totalMs: Math.round(decoded.totalMs), coloursByTime, rendererColours, matches }
}
