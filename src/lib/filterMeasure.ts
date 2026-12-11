import { FILTER_LIBRARY } from '../components/filters'
import { DEFAULT_FILTERS } from '../store'
import type { Filters } from '../types'
import { applyGrade, filtersCss } from './render'

/**
 * Distinctness check for the look library: paint every filter on the same
 * reference frame through the same code path the tiles and the export use,
 * then report the smallest pairwise pixel difference. Two filters that look
 * alike show up as a tiny number here, whatever they are called.
 */

const W = 96
const H = 60
const REF = `/api/pexels/media?u=${encodeURIComponent(
  'https://images.pexels.com/photos/35291206/pexels-photo-35291206.jpeg?auto=compress&cs=tinysrgb&h=350',
)}`

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('reference frame failed'))
    img.src = src
  })
}

function paint(img: HTMLImageElement, filters: Filters): Uint8ClampedArray {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.filter = filtersCss(filters)
  ctx.drawImage(img, 0, 0, W, H)
  ctx.filter = 'none'
  ctx.save()
  ctx.translate(W / 2, H / 2)
  applyGrade(ctx, filters, W, H, 1, {
    el: img,
    sx: 0,
    sy: 0,
    sw: img.naturalWidth,
    sh: img.naturalHeight,
    dx: -W / 2,
    dy: -H / 2,
    dw: W,
    dh: H,
  })
  ctx.restore()
  return ctx.getImageData(0, 0, W, H).data
}

function rms(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let sum = 0
  for (let i = 0; i < a.length; i += 4) {
    const dr = a[i] - b[i]
    const dg = a[i + 1] - b[i + 1]
    const db = a[i + 2] - b[i + 2]
    sum += dr * dr + dg * dg + db * db
  }
  return Math.sqrt(sum / (a.length / 4) / 3)
}

export interface FilterReport {
  count: number
  frame: string
  minRms: number
  minPair: [string, string]
  weakest: { a: string; b: string; rms: number }[]
  strongest: { a: string; b: string; rms: number }[]
  vsOriginal: { key: string; rms: number }[]
}

export async function measureFilters(): Promise<FilterReport> {
  const img = await loadImage(REF)
  const names = FILTER_LIBRARY.map((p) => p.key as string)
  const frames = FILTER_LIBRARY.map((p) => paint(img, { ...DEFAULT_FILTERS, ...p.f }))
  const original = frames[0]

  const pairs: { a: string; b: string; rms: number }[] = []
  for (let i = 0; i < frames.length; i++) {
    for (let j = i + 1; j < frames.length; j++) {
      pairs.push({ a: names[i], b: names[j], rms: rms(frames[i], frames[j]) })
    }
  }
  pairs.sort((x, y) => x.rms - y.rms)
  return {
    count: frames.length,
    frame: REF,
    minRms: pairs.length ? Number(pairs[0].rms.toFixed(3)) : 0,
    minPair: pairs.length ? [pairs[0].a, pairs[0].b] : ['', ''],
    weakest: pairs.slice(0, 12).map((p) => ({ ...p, rms: Number(p.rms.toFixed(3)) })),
    strongest: pairs.slice(-5).map((p) => ({ ...p, rms: Number(p.rms.toFixed(3)) })),
    vsOriginal: names.map((key, i) => ({ key, rms: Number(rms(frames[i], original).toFixed(3)) })),
  }
}
