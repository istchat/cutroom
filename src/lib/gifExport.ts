import { buildPalette, encodeGif, quantize, type GifFrame } from './gif'
import { ElementPool, seekElement } from './elements'
import { drawFrame, prepareFrame, warmImages } from './render'
import { projectDuration } from '../store'
import { frameSize, type MediaAsset, type Project } from '../types'

/** A short animated GIF of the timeline, rendered frame by frame through the normal renderer. */

export interface GifSettings {
  fps: number
  width: number
  maxSeconds: number
}

export const DEFAULT_GIF: GifSettings = { fps: 12, width: 480, maxSeconds: 10 }

export interface GifExport {
  blob: Blob
  frames: number
  seconds: number
  width: number
  height: number
}

export async function exportGif(
  project: Project,
  assets: Record<string, MediaAsset>,
  settings: GifSettings = DEFAULT_GIF,
  onProgress?: (fraction: number) => void,
): Promise<GifExport> {
  const duration = Math.min(projectDuration(project), settings.maxSeconds)
  if (duration <= 0) throw new Error('Nothing on the timeline to export yet.')
  const base = frameSize(project)
  const width = Math.max(64, Math.round(settings.width / 2) * 2)
  const height = Math.max(2, Math.round((width * base.h) / base.w / 2) * 2)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('This browser cannot render a GIF.')
  const pool = new ElementPool(false)
  const palette = buildPalette()
  const frames: GifFrame[] = []
  const count = Math.max(1, Math.round(duration * settings.fps))
  const delayCs = Math.max(2, Math.round(100 / settings.fps))
  for (let i = 0; i < count; i++) {
    const time = i / settings.fps
    await warmImages(project, assets, pool, time)
    await prepareFrame(project, assets, pool, time, seekElement)
    drawFrame(ctx, project, assets, pool, time, width / base.w)
    const pixels = ctx.getImageData(0, 0, width, height)
    frames.push({ indices: quantize(pixels.data, palette), delayCs })
    onProgress?.((i + 1) / count)
  }
  return {
    blob: encodeGif(width, height, palette, frames),
    frames: frames.length,
    seconds: Math.round(duration * 100) / 100,
    width,
    height,
  }
}
