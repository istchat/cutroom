import { mkClip, newProject } from '../store/model'
import { ElementPool } from './elements'
import { drawFrame } from './render'
import { frameSize, type Mask, type MediaAsset, type Project } from '../types'

/**
 * Mask check: render one clip with each mask shape and report how much of the
 * frame the clip actually covers, so a shape that does nothing shows up as a
 * coverage identical to no mask at all.
 */

const W = 120
const H = 68
const SHAPES: Mask['shape'][] = ['none', 'linear', 'rect', 'circle', 'band']

function solid(): MediaAsset {
  const c = document.createElement('canvas')
  c.width = 160
  c.height = 90
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#e8e8e8'
  ctx.fillRect(0, 0, 160, 90)
  const url = c.toDataURL('image/png')
  return { id: 'm1', name: 'm', kind: 'image', mime: 'image/png', duration: 5, width: 160, height: 90, thumbnail: url, peaks: [], blob: new Blob(), url, size: 0 }
}

function build(mask: Partial<Mask>): { project: Project; assets: Record<string, MediaAsset> } {
  const project = newProject('mask')
  const track = project.tracks.find((t) => t.kind === 'video')!
  const clip = mkClip({ trackId: track.id, type: 'video', name: 'm', assetId: 'm1', start: 0, duration: 2 })
  clip.mask = { shape: 'none', x: 0, y: 0, width: 0.5, height: 0.5, rotation: 0, invert: false, ...mask }
  project.clips = [clip]
  return { project, assets: { m1: solid() } }
}

export interface MaskReport {
  shapes: { shape: string; invert: boolean; coverage: number }[]
}

export async function measureMasks(): Promise<MaskReport> {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const pool = new ElementPool(false)
  const warm = build({})
  const img = pool.image(Object.values(warm.assets)[0])
  if (!img.complete) await new Promise<void>((r) => img.addEventListener('load', () => r(), { once: true }))
  const scale = W / frameSize(warm.project).w

  const shapes: MaskReport['shapes'] = []
  for (const shape of SHAPES) {
    for (const invert of shape === 'none' ? [false] : [false, true]) {
      const { project, assets } = build({ shape, invert })
      drawFrame(ctx, project, assets, pool, 0.5, scale)
      const d = ctx.getImageData(0, 0, W, H).data
      let lit = 0
      for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 60) lit++
      shapes.push({ shape, invert, coverage: Number((lit / (W * H)).toFixed(3)) })
    }
  }
  pool.dispose()
  return { shapes }
}
