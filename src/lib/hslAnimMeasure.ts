import { ElementPool } from './elements'
import { drawFrame, warmImages } from './render'
import { mkClip, newProject } from '../store/model'
import { HSL_DEFAULT } from './hsl'
import { frameSize } from '../types'
import type { MediaAsset, Project } from '../types'

function photo(): MediaAsset {
  const c = document.createElement('canvas')
  c.width = 240
  c.height = 135
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#c81e1e'
  ctx.fillRect(0, 0, 240, 135)
  ctx.fillStyle = '#1e3fc8'
  ctx.fillRect(120, 0, 120, 135)
  const url = c.toDataURL('image/png')
  return { id: 'ha', name: 'ha', kind: 'image', mime: 'image/png', duration: 5, width: 240, height: 135, thumbnail: url, peaks: [], blob: new Blob(), url, size: 0 }
}

async function renderAt(project: Project, assets: Record<string, MediaAsset>, time: number) {
  const { w, h } = frameSize(project)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const pool = new ElementPool(false)
  await warmImages(project, assets, pool, time)
  drawFrame(ctx, project, assets, pool, time, 1)
  const at = (x: number, y: number) => {
    const d = ctx.getImageData(x, y, 1, 1).data
    return [d[0], d[1], d[2]]
  }
  return { red: at(Math.round(w * 0.25), Math.round(h * 0.5)), blue: at(Math.round(w * 0.75), Math.round(h * 0.5)) }
}

/**
 * ?measure=hslanim proves an animated HSL range on an adjustment layer moves the
 * colour over time: the same red patch must read differently at the two times.
 */
export async function measureHslAnim() {
  const asset = photo()
  const build = (animated: boolean): Project => {
    const p = newProject('hslanim')
    const video = p.tracks.find((t) => t.kind === 'video')!
    const overlay = p.tracks.find((t) => t.kind === 'overlay')!
    const pic = mkClip({ trackId: video.id, type: 'image', name: 'pic', assetId: 'ha', start: 0, duration: 4 })
    const layer = mkClip({ trackId: overlay.id, type: 'adjustment', name: 'layer', start: 0, duration: 4 })
    const hsl = JSON.parse(JSON.stringify(HSL_DEFAULT))
    hsl.ranges.red = { h: 0, s: 0, l: 0 }
    layer.hsl = hsl
    if (animated) {
      layer.anim = { 'hsl.ranges.red.h': [{ time: 0, value: 0, ease: 'linear' }, { time: 4, value: 120, ease: 'linear' }] }
    }
    p.clips = [pic, layer]
    return p
  }
  const assets = { ha: asset }
  const animated = { early: await renderAt(build(true), assets, 0.3), late: await renderAt(build(true), assets, 3.7) }
  const flat = { early: await renderAt(build(false), assets, 0.3), late: await renderAt(build(false), assets, 3.7) }
  const report = { animated, flat }
  ;(window as unknown as Record<string, unknown>).__hslAnimReport = report
  // eslint-disable-next-line no-console
  console.log('HSL_ANIM ' + JSON.stringify(report))
  return report
}
