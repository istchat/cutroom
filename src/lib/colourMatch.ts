import { ElementPool } from './elements'
import { drawFrame, warmImages } from './render'
import { frameSize, type MediaAsset, type Project } from '../types'
import type { Clip, Filters } from '../types'

export interface ColourStats {
  /** per channel mean, 0..255 */
  mean: [number, number, number]
  /** per channel standard deviation, 0..255 */
  std: [number, number, number]
  /** mean saturation, 0..1 */
  sat: number
  /** mean luma, 0..255 */
  lum: number
}

const W = 96

/**
 * One small draw of the clip's own frame, then the numbers off it. This is a
 * one-off cost when the user asks for a match, not a per-frame pass: the grade
 * that comes out of it is ordinary Filters, so the preview and the export pay
 * nothing extra for it.
 */
export async function sampleClipFrame(
  project: Project,
  assets: Record<string, MediaAsset>,
  clip: Clip,
): Promise<ColourStats | null> {
  const { w, h } = frameSize(project)
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = Math.max(8, Math.round((W * h) / w))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const pool = new ElementPool(false)
  try {
    const t = Math.min(clip.start + clip.duration / 2, Math.max(0, clip.start + clip.duration - 0.01))
    // only this clip is drawn: sampling the whole frame at its midpoint would pick up
    // whatever sits on top of it, and the numbers would belong to another shot
    const alone = { ...project, clips: [clip] }
    await warmImages(alone, assets, pool, t)
    drawFrame(ctx, alone, assets, pool, t, canvas.width / w)
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    let r = 0
    let g = 0
    let b = 0
    let r2 = 0
    let g2 = 0
    let b2 = 0
    let sat = 0
    const n = d.length / 4
    for (let i = 0; i < d.length; i += 4) {
      const R = d[i]
      const G = d[i + 1]
      const B = d[i + 2]
      r += R
      g += G
      b += B
      r2 += R * R
      g2 += G * G
      b2 += B * B
      const mx = Math.max(R, G, B)
      const mn = Math.min(R, G, B)
      sat += mx ? (mx - mn) / mx : 0
    }
    const meanR = r / n
    const meanG = g / n
    const meanB = b / n
    const sd = (sum2: number, mean: number) => Math.sqrt(Math.max(0, sum2 / n - mean * mean))
    return {
      mean: [meanR, meanG, meanB],
      std: [sd(r2, meanR), sd(g2, meanG), sd(b2, meanB)],
      sat: sat / n,
      lum: 0.2126 * meanR + 0.7152 * meanG + 0.0722 * meanB,
    }
  } finally {
    pool.dispose()
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/**
 * Fits ordinary Filters from the source's numbers to the target's: a brightness
 * for the luma mean, a contrast for the luma spread, a saturation for the chroma,
 * and a tint for whichever channel leans away from neutral.
 */
export function fitGrade(source: ColourStats, target: ColourStats): Partial<Filters> {
  const brightness = clamp(source.lum / Math.max(1, target.lum), 0.3, 2)
  const srcSpread = (source.std[0] + source.std[1] + source.std[2]) / 3
  const tgtSpread = (target.std[0] + target.std[1] + target.std[2]) / 3
  const contrast = clamp(srcSpread / Math.max(1, tgtSpread), 0.4, 2.2)
  const saturation = clamp(source.sat / Math.max(0.02, target.sat), 0, 2.5)
  // the cast is each channel's share of the source's light against the target's share
  const srcSum = source.mean[0] + source.mean[1] + source.mean[2] || 1
  const tgtSum = target.mean[0] + target.mean[1] + target.mean[2] || 1
  const ratios = [0, 1, 2].map((i) => (source.mean[i] / srcSum) / (target.mean[i] / tgtSum || 1))
  const lean = Math.max(...ratios) - Math.min(...ratios)
  const tintAmount = clamp(lean * 3, 0, 0.6)
  const channel = (v: number) => clamp(Math.round(v * 255), 0, 255)
  // the tint colour is the target's own channel balance nudged toward the source's
  const tintColor = `rgb(${channel(ratios[0] / Math.max(...ratios))}, ${channel(ratios[1] / Math.max(...ratios))}, ${channel(
    ratios[2] / Math.max(...ratios),
  )})`
  const brighter = ratios[0] + ratios[1] + ratios[2] > 3
  return {
    brightness,
    contrast,
    saturation,
    tintAmount,
    tintColor,
    tintMode: brighter ? 'screen' : 'multiply',
  }
}
