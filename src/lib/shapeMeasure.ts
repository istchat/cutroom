import { ElementPool } from './elements'
import { drawFrame } from './render'
import { mkClip, mkTrack, newProject } from '../store/model'
import { SHAPES } from './shapes'
import { frameSize } from '../types'

/** Shape sticker check: each shape draws, covers a different area, and none collide. */

function renderShape(index: number): { data: Uint8ClampedArray; w: number; h: number } {
  const p = newProject('shapes')
  const track = mkTrack('sticker', 'Stickers')
  p.tracks.push(track)
  const clip = mkClip({ trackId: track.id, type: 'sticker', name: SHAPES[index].id, start: 0, duration: 3 })
  clip.sticker = { shape: SHAPES[index].id, color: '#ff6b1a' }
  p.clips = [clip]
  const { w, h } = frameSize(p)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  drawFrame(ctx, p, {}, new ElementPool(false), 1, 1)
  return { data: ctx.getImageData(0, 0, w, h).data, w, h }
}

function coverage(data: Uint8ClampedArray): number {
  // the frame is painted with the project background, so the shape is what differs from it
  const bg = [data[0], data[1], data[2]]
  let n = 0
  for (let i = 0; i < data.length; i += 4) {
    if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 30) n++
  }
  return Math.round((n / (data.length / 4)) * 1000) / 1000
}

function rms(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let sum = 0
  for (let i = 0; i < a.length; i += 4) {
    const dr = a[i] - b[i]
    const dg = a[i + 1] - b[i + 1]
    const db = a[i + 2] - b[i + 2]
    sum += dr * dr + dg * dg + db * db
  }
  return Math.round(Math.sqrt(sum / (a.length / 4) / 3) * 10) / 10
}

export interface ShapeReport {
  count: number
  shapes: { id: string; coverage: number }[]
  minPairRms: number
  closestPair: string
  empty: string[]
}

export async function measureShapes(): Promise<ShapeReport> {
  const frames = SHAPES.map((_, i) => renderShape(i))
  const shapes = SHAPES.map((s, i) => ({ id: s.id, coverage: coverage(frames[i].data) }))
  let minPairRms = Infinity
  let closestPair = ''
  for (let i = 0; i < frames.length; i++) {
    for (let j = i + 1; j < frames.length; j++) {
      const v = rms(frames[i].data, frames[j].data)
      if (v < minPairRms) {
        minPairRms = v
        closestPair = `${SHAPES[i].id} vs ${SHAPES[j].id}`
      }
    }
  }
  return {
    count: SHAPES.length,
    shapes,
    minPairRms,
    closestPair,
    empty: shapes.filter((s) => s.coverage < 0.002).map((s) => s.id),
  }
}
