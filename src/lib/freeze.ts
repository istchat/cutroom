import { ElementPool, seekElement } from './elements'
import { drawFrame, prepareFrame, warmImages } from './render'
import { frameSize, type MediaAsset, type Project } from '../types'

/** Grabs the frame at `time` as a PNG, through the same renderer the preview and the export use. */
export async function captureFrame(
  project: Project,
  assets: Record<string, MediaAsset>,
  time: number,
): Promise<Blob | null> {
  const { w, h } = frameSize(project)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const pool = new ElementPool(false, true)
  // the pool decodes images and seeks videos asynchronously: draw only once they are ready,
  // otherwise a freeze silently captures the black background
  await warmImages(project, assets, pool, time)
  await prepareFrame(project, assets, pool, time, seekElement)
  drawFrame(ctx, project, assets, pool, time, 1)
  return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'))
}

/** Checksum of a rendered frame, so a freeze can be compared with the frame it came from. */
export function frameChecksum(ctx: CanvasRenderingContext2D, w: number, h: number): number {
  const data = ctx.getImageData(0, 0, w, h).data
  // alpha is part of the hash, so a black frame and a transparent one never collide
  let sum = 2166136261
  for (let i = 0; i < data.length; i += 4) {
    sum = (sum ^ (data[i] + data[i + 1] * 3 + data[i + 2] * 7 + data[i + 3] * 11)) * 16777619 % 2147483647
  }
  return sum
}
