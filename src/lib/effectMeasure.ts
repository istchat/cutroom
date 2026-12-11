import { mkClip, newProject } from '../store/model'
import { ElementPool } from './elements'
import { drawFrame } from './render'
import { frameSize, type EffectKind, type MediaAsset, type Project } from '../types'

/** Effect check: how far each clip effect moves the frame away from no effect at all. */

const W = 640
const H = 360
const KINDS: EffectKind[] = ['none', 'grain', 'scanlines', 'vhs', 'glitch', 'lightleak', 'halation', 'flicker']

function photo(): MediaAsset {
  const c = document.createElement('canvas')
  c.width = 320
  c.height = 180
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 320, 180)
  g.addColorStop(0, '#1b3a63')
  g.addColorStop(0.5, '#d9a24a')
  g.addColorStop(1, '#2a1a2e')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 320, 180)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(40, 40, 60, 60)
  ctx.fillStyle = '#111111'
  ctx.fillRect(200, 100, 80, 50)
  const url = c.toDataURL('image/png')
  return { id: 'e1', name: 'e', kind: 'image', mime: 'image/png', duration: 5, width: 320, height: 180, thumbnail: url, peaks: [], blob: new Blob(), url, size: 0 }
}

function build(kind: EffectKind): { project: Project; assets: Record<string, MediaAsset> } {
  const project = newProject('fx')
  const track = project.tracks.find((t) => t.kind === 'video')!
  const clip = mkClip({ trackId: track.id, type: 'video', name: 'fx', assetId: 'e1', start: 0, duration: 2 })
  clip.effect = { kind, amount: 0.7 }
  project.clips = [clip]
  return { project, assets: { e1: photo() } }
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

export interface EffectReport {
  effects: { kind: string; rmsVsNone: number }[]
}

export async function measureEffects(): Promise<EffectReport> {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const pool = new ElementPool(false)
  const warm = build('none')
  const img = pool.image(Object.values(warm.assets)[0])
  if (!img.complete) await new Promise<void>((r) => img.addEventListener('load', () => r(), { once: true }))
  const scale = W / frameSize(warm.project).w

  let base: Uint8ClampedArray | null = null
  const effects: EffectReport['effects'] = []
  for (const kind of KINDS) {
    const { project, assets } = build(kind)
    drawFrame(ctx, project, assets, pool, 0.5, scale)
    const data = new Uint8ClampedArray(ctx.getImageData(0, 0, W, H).data)
    if (!base) {
      base = data
      effects.push({ kind, rmsVsNone: 0 })
      continue
    }
    effects.push({ kind, rmsVsNone: Number(rms(data, base).toFixed(2)) })
  }
  pool.dispose()
  return { effects }
}
