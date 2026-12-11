import { TRANSITION_SPECS } from './transitions'
import { mkClip, newProject } from '../store/model'
import { ElementPool } from './elements'
import { drawFrame } from './render'
import { frameSize, type MediaAsset, type Project } from '../types'

/**
 * Distinctness check for the transition library. Each transition is rendered on
 * the live build's own code path between a red clip and a blue clip, sampled at
 * four points through its window, and compared with every other transition.
 * Two transitions that do the same thing show up as a tiny number here.
 */

const W = 96
const H = 54
const STEPS = [0.2, 0.4, 0.6, 0.8]
const DUR = 1

function solidAsset(id: string, color: string): MediaAsset {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const ctx = c.getContext('2d')!
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 64, 64)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(8, 8, 20, 20)
  ctx.fillRect(36, 36, 20, 20)
  return {
    id,
    name: id,
    kind: 'image',
    mime: 'image/png',
    duration: 5,
    width: 64,
    height: 64,
    thumbnail: c.toDataURL('image/png'),
    peaks: [],
    blob: new Blob(),
    url: c.toDataURL('image/png'),
    size: 0,
  }
}

function buildProject(transitionId: string): { project: Project; assets: Record<string, MediaAsset> } {
  const project = newProject('measure')
  project.aspect = '16:9'
  const videoTrack = project.tracks.find((t) => t.kind === 'video')!
  const a = mkClip({ trackId: videoTrack.id, type: 'video', name: 'red', assetId: 'a1', start: 0, duration: 2 })
  const b = mkClip({
    trackId: videoTrack.id,
    type: 'video',
    name: 'blue',
    assetId: 'a2',
    start: 2,
    duration: 2,
    transitionIn: { type: transitionId, duration: DUR },
  })
  project.clips = [a, b]
  return { project, assets: { a1: solidAsset('a1', '#c81e1e'), a2: solidAsset('a2', '#1e4fc8') } }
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

export interface TransitionReport {
  count: number
  steps: number[]
  minRms: number
  minPair: [string, string]
  weakest: { a: string; b: string; rms: number }[]
  strongest: { a: string; b: string; rms: number }[]
}

export async function measureTransitions(): Promise<TransitionReport> {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const pool = new ElementPool(false)

  // warm the two images so the first transition is not measured against blanks
  const warm = buildProject('t.fade')
  for (const asset of Object.values(warm.assets)) {
    const img = pool.image(asset)
    if (!img.complete) await new Promise<void>((r) => img.addEventListener('load', () => r(), { once: true }))
  }

  const fw = frameSize(warm.project).w
  const scale = W / fw
  const frames: Uint8ClampedArray[] = []
  const ids: string[] = []
  for (const spec of TRANSITION_SPECS) {
    const { project, assets } = buildProject(spec.id)
    const parts: number[] = []
    for (const p of STEPS) {
      drawFrame(ctx, project, assets, pool, 2 + p * DUR, scale)
      const data = ctx.getImageData(0, 0, W, H).data
      for (let i = 0; i < data.length; i++) parts.push(data[i])
    }
    frames.push(new Uint8ClampedArray(parts))
    ids.push(spec.id)
  }
  pool.dispose()

  const pairs: { a: string; b: string; rms: number }[] = []
  for (let i = 0; i < frames.length; i++) {
    for (let j = i + 1; j < frames.length; j++) {
      pairs.push({ a: ids[i], b: ids[j], rms: rms(frames[i], frames[j]) })
    }
  }
  pairs.sort((x, y) => x.rms - y.rms)
  return {
    count: frames.length,
    steps: STEPS,
    minRms: pairs.length ? Number(pairs[0].rms.toFixed(3)) : 0,
    minPair: pairs.length ? [pairs[0].a, pairs[0].b] : ['', ''],
    weakest: pairs.slice(0, 12).map((p) => ({ ...p, rms: Number(p.rms.toFixed(3)) })),
    strongest: pairs.slice(-5).map((p) => ({ ...p, rms: Number(p.rms.toFixed(3)) })),
  }
}
