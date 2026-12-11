import { ElementPool, seekElement } from './elements'
import { drawFrame, prepareFrame, warmImages } from './render'
import { frameChecksum } from './freeze'
import { mkClip, newProject } from '../store/model'
import { frameSize, type Filters, type MediaAsset, type Project } from '../types'

/** Adjustment layer check: the layer grades the picture the same way a per-clip filter does. */

const LOOK: Partial<Filters> = { contrast: 1.4, saturation: 0.3, brightness: 0.9 }

function photo(): MediaAsset {
  const c = document.createElement('canvas')
  c.width = 320
  c.height = 180
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 320, 180)
  g.addColorStop(0, '#1d4a78')
  g.addColorStop(0.45, '#e6b45a')
  g.addColorStop(1, '#331f2c')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 320, 180)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(40, 30, 60, 60)
  ctx.fillStyle = '#141414'
  ctx.fillRect(200, 96, 80, 54)
  const url = c.toDataURL('image/png')
  return { id: 'ad', name: 'ad', kind: 'image', mime: 'image/png', duration: 5, width: 320, height: 180, thumbnail: url, peaks: [], blob: new Blob(), url, size: 0 }
}

function build(mode: 'plain' | 'direct' | 'layer', layerEnd = 2): Project {
  const p = newProject('adj')
  const video = p.tracks.find((t) => t.kind === 'video')!
  const clip = mkClip({ trackId: video.id, type: 'image', name: 'ad', assetId: 'ad', start: 0, duration: 3 })
  if (mode === 'direct') clip.filters = { ...clip.filters, ...LOOK }
  p.clips = [clip]
  if (mode === 'layer') {
    const overlay = p.tracks.find((t) => t.kind === 'overlay')!
    const layer = mkClip({ trackId: overlay.id, type: 'adjustment', name: 'Adjustment', start: 0, duration: layerEnd })
    layer.filters = { ...layer.filters, ...LOOK }
    p.clips.push(layer)
  }
  return p
}

function px(data: Uint8ClampedArray, w: number, h: number) {
  return { data, w, h }
}

function rms(a: ImageData, b: ImageData): number {
  let sum = 0
  const n = a.data.length / 4
  for (let i = 0; i < a.data.length; i += 4) {
    const dr = a.data[i] - b.data[i]
    const dg = a.data[i + 1] - b.data[i + 1]
    const db = a.data[i + 2] - b.data[i + 2]
    sum += dr * dr + dg * dg + db * db
  }
  return Math.sqrt(sum / n / 3)
}

export interface AdjustmentReport {
  rmsUngradedVsDirect: number
  rmsDirectVsLayer: number
  rmsUngradedVsLayer: number
  layerOutsideItsRange: number
  checksums: { plain: number; direct: number; layer: number; afterLayerEnds: number }
}

export async function measureAdjustment(): Promise<AdjustmentReport> {
  const asset = photo()
  const assets = { ad: asset }
  const render = async (p: Project, time: number) => {
    const { w, h } = frameSize(p)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    const pool = new ElementPool(false)
    await warmImages(p, assets, pool, time)
    await prepareFrame(p, assets, pool, time, seekElement)
    drawFrame(ctx, p, assets, pool, time, 1)
    return { img: ctx.getImageData(0, 0, w, h), sum: frameChecksum(ctx, w, h) }
  }

  const plain = await render(build('plain'), 1.2)
  const direct = await render(build('direct'), 1.2)
  const layer = await render(build('layer'), 1.2)
  const after = await render(build('layer'), 2.6)
  void px

  const round = (n: number) => Math.round(n * 100) / 100
  return {
    rmsUngradedVsDirect: round(rms(plain.img, direct.img)),
    rmsDirectVsLayer: round(rms(direct.img, layer.img)),
    rmsUngradedVsLayer: round(rms(plain.img, layer.img)),
    layerOutsideItsRange: round(rms(plain.img, after.img)),
    checksums: { plain: plain.sum, direct: direct.sum, layer: layer.sum, afterLayerEnds: after.sum },
  }
}
