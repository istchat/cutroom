import { ElementPool } from './elements'
import { drawFrame, warmImages } from './render'
import { mkClip, newProject } from '../store/model'
import { fitGrade, sampleClipFrame } from './colourMatch'
import type { Filters, MediaAsset, Project } from '../types'

/** Two flat, differently coloured pictures, so a match has something to move. */
function swatch(id: string, a: string, b: string): MediaAsset {
  const c = document.createElement('canvas')
  c.width = 160
  c.height = 90
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 160, 90)
  g.addColorStop(0, a)
  g.addColorStop(1, b)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 160, 90)
  const url = c.toDataURL('image/png')
  return { id, name: id, kind: 'image', mime: 'image/png', duration: 5, width: 160, height: 90, thumbnail: url, peaks: [], blob: new Blob(), url, size: 0 }
}

async function frameMean(project: Project, assets: Record<string, MediaAsset>, at: number) {
  const pool = new ElementPool(false)
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 72
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  await warmImages(project, assets, pool, at)
  drawFrame(ctx, project, assets, pool, at, 128 / 1920)
  const d = ctx.getImageData(0, 0, 128, 72).data
  let r = 0
  let g = 0
  let b = 0
  const n = d.length / 4
  for (let i = 0; i < d.length; i += 4) {
    r += d[i]
    g += d[i + 1]
    b += d[i + 2]
  }
  pool.dispose()
  return [Math.round(r / n), Math.round(g / n), Math.round(b / n)]
}

function projectWith(graded: Partial<Filters> | null): Project {
  const p = newProject('cm')
  const track = p.tracks.find((t) => t.kind === 'video')!
  const clip = mkClip({ trackId: track.id, type: 'image', name: 'target', assetId: 'target', start: 0, duration: 3 })
  if (graded) clip.filters = { ...clip.filters, ...graded }
  p.clips = [clip]
  return p
}

/**
 * ?measure=colormatch samples one clip, fits ordinary filters from it onto a
 * second clip, and reports how far the second clip's frame moved toward the first.
 */
export async function measureColourMatch() {
  const assets = {
    source: swatch('source', '#123f8c', '#2b6fd4'), // cool blue
    target: swatch('target', '#1d7a3a', '#57c26a'), // green
  }
  const srcProject = newProject('src')
  const srcTrack = srcProject.tracks.find((t) => t.kind === 'video')!
  const srcClip = mkClip({ trackId: srcTrack.id, type: 'image', name: 'source', assetId: 'source', start: 0, duration: 3 })
  srcProject.clips = [srcClip]
  const source = await sampleClipFrame(srcProject, assets, srcClip)

  const plain = projectWith(null)
  const targetClip = plain.clips[0]
  const targetStats = await sampleClipFrame(plain, assets, targetClip)
  if (!source || !targetStats) return { error: 'sample failed' }
  const fit = fitGrade(source, targetStats)
  const matched = projectWith(fit)

  return {
    sourceMean: await frameMean(srcProject, assets, 1),
    targetBefore: await frameMean(plain, assets, 1),
    targetAfter: await frameMean(matched, assets, 1),
    fit: {
      brightness: +(fit.brightness ?? 1).toFixed(2),
      contrast: +(fit.contrast ?? 1).toFixed(2),
      saturation: +(fit.saturation ?? 1).toFixed(2),
      tintAmount: +(fit.tintAmount ?? 0).toFixed(2),
      tintMode: fit.tintMode,
    },
    sourceStats: { mean: source.mean.map(Math.round), sat: +source.sat.toFixed(3) },
    targetStats: { mean: targetStats.mean.map(Math.round), sat: +targetStats.sat.toFixed(3) },
  }
}
