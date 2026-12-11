import type { MediaAsset, Project } from '../types'
import type { ElementPool } from './elements'

/**
 * A watermark sits above every clip for the whole timeline: his channel mark on
 * a clip he did not shoot. Drawn last so nothing covers it, and drawn by the
 * same code the exporter uses, so the file carries it too.
 */
export interface Watermark {
  enabled: boolean
  /** text is used when assetId is empty */
  text: string
  assetId?: string
  /** 0..1 across the frame, measured to the watermark's centre */
  x: number
  y: number
  /** 1 = the default size for this frame */
  scale: number
  opacity: number
  /** degrees, clockwise */
  rotation: number
  color: string
  bold: boolean
}

export const WATERMARK_DEFAULT: Watermark = {
  enabled: false,
  text: '',
  x: 0.5,
  y: 0.92,
  scale: 1,
  opacity: 0.85,
  rotation: 0,
  color: '#ffffff',
  bold: true,
}

export function watermarkOf(project: Project): Watermark {
  return { ...WATERMARK_DEFAULT, ...(project.watermark || {}) }
}

export function drawWatermark(
  ctx: CanvasRenderingContext2D,
  project: Project,
  assets: Record<string, MediaAsset>,
  pool: ElementPool,
  W: number,
  H: number,
) {
  const wm = watermarkOf(project)
  if (!wm.enabled) return
  const asset = wm.assetId ? assets[wm.assetId] : undefined
  const image = asset && asset.kind === 'image' ? pool.image(asset) : null
  if (!image && !wm.text.trim()) return

  ctx.save()
  ctx.globalAlpha = Math.max(0, Math.min(1, wm.opacity))
  ctx.translate(wm.x * W, wm.y * H)
  if (wm.rotation) ctx.rotate((wm.rotation * Math.PI) / 180)

  if (image && image.complete && image.naturalWidth) {
    const targetW = W * 0.18 * wm.scale
    const targetH = (image.naturalHeight / image.naturalWidth) * targetW
    ctx.drawImage(image, -targetW / 2, -targetH / 2, targetW, targetH)
  } else {
    const size = Math.round(H * 0.055 * wm.scale)
    const weight = wm.bold ? 800 : 500
    ctx.font = `${weight} ${size}px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = wm.color
    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = Math.max(2, size * 0.12)
    ctx.fillText(wm.text.trim(), 0, 0)
  }
  ctx.restore()
}
