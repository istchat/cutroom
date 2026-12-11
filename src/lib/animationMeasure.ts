import { ANIM_SPECS } from './animations'
import { animationKeyframes } from './animationTypes'
import { mkClip, newProject } from '../store/model'
import { ElementPool } from './elements'
import { drawFrame } from './render'
import { frameSize, type MediaAsset, type Project } from '../types'

/**
 * Distinctness check for the element animation library. Every preset is applied
 * to a real clip on the live build's own code path, sampled at four points
 * through its run, and compared with every other preset.
 */

const W = 120
const H = 68
const STEPS = [0.13, 0.37, 0.61, 0.83]
const CLIP_LEN = 2

function solidAsset(): MediaAsset {
  const c = document.createElement('canvas')
  c.width = 120
  c.height = 120
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#2f6fd0'
  ctx.fillRect(0, 0, 120, 120)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(10, 10, 40, 40)
  ctx.fillStyle = '#ff6b1a'
  ctx.fillRect(60, 60, 50, 50)
  const url = c.toDataURL('image/png')
  return {
    id: 'anim1',
    name: 'anim',
    kind: 'image',
    mime: 'image/png',
    duration: 5,
    width: 120,
    height: 120,
    thumbnail: url,
    peaks: [],
    blob: new Blob(),
    url,
    size: 0,
  }
}

function buildProject(animId: string): { project: Project; assets: Record<string, MediaAsset> } {
  const project = newProject('measure')
  const track = project.tracks.find((t) => t.kind === 'video')!
  const clip = mkClip({ trackId: track.id, type: 'video', name: 'clip', assetId: 'anim1', start: 0, duration: CLIP_LEN })
  const asset = solidAsset()
  clip.keyframes = animationKeyframes({ duration: clip.duration, keyframes: [] }, ANIM_SPECS.find((a) => a.id === animId)!, 'in')
  project.clips = [clip]
  return { project, assets: { anim1: asset } }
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

export interface AnimationReport {
  count: number
  steps: number[]
  minRms: number
  minPair: [string, string]
  weakest: { a: string; b: string; rms: number }[]
  strongest: { a: string; b: string; rms: number }[]
}

export async function measureAnimations(): Promise<AnimationReport> {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const pool = new ElementPool(false)

  const warm = buildProject(ANIM_SPECS[0].id)
  const img = pool.image(Object.values(warm.assets)[0])
  if (!img.complete) await new Promise<void>((r) => img.addEventListener('load', () => r(), { once: true }))

  const span = Math.min(0.8, Math.max(0.2, CLIP_LEN * 0.4))
  const scale = W / frameSize(warm.project).w
  const frames: Uint8ClampedArray[] = []
  const ids: string[] = []

  for (const spec of ANIM_SPECS) {
    const { project, assets } = buildProject(spec.id)
    const parts: number[] = []
    for (const p of STEPS) {
      drawFrame(ctx, project, assets, pool, p * span, scale)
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
