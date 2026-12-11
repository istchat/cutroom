import { ElementPool } from './elements'
import { drawFrame, prepareFrame, warmImages } from './render'
import { mkClip, mkTrack, newProject, defaultText } from '../store/model'
import { TEMPLATES } from '../components/templates'
import { frameSize, type MediaAsset, type Project } from '../types'

/** Template check: Arabic text must fit inside the frame, and the set must look varied. */

const ARABIC: Record<string, string> = {
  'tpl.hookTitle': 'عنوان يجذب من أول ثانية',
  'tpl.hookSub': 'اسحب وشوف الباقي',
  'tpl.promoTitle': 'خصم ٢٠٪ النهاردة',
  'tpl.cinemaTitle': 'فيلم من صنعك',
  'tpl.captionText': 'اكتب حاجة تستحق القراءة',
  'tpl.countdownText': '٣',
  'tpl.introTitle': 'اسم القناة',
  'tpl.introSub': 'فيديو جديد كل أسبوع',
  'tpl.creamTitle': 'حكاية على مهلك',
  'tpl.creamSub': 'فكرة واحدة تتقال صح',
  'tpl.yellowTitle': 'خبر النهاردة',
  'tpl.yellowSub': 'دوس تقرأ',
  'tpl.newsTitle': 'عاجل دلوقتي',
  'tpl.newsSub': 'تغطية مباشرة الليلة',
  'tpl.pastelTitle': 'صغير وجميل',
  'tpl.pastelSub': 'فيد هادي',
}

function projectFor(index: number): Project {
  const tpl = TEMPLATES[index]
  const p = newProject(tpl.key)
  p.aspect = tpl.aspect
  p.background = { ...p.background, type: 'color', color: tpl.bg }
  // one track per layer: the renderer draws one clip per track
  const tracks = tpl.layers.map((_, i) => {
    const t = mkTrack('text', `Text ${i + 1}`)
    p.tracks.push(t)
    return t
  })
  p.clips = tpl.layers.map((layer, i) => {
    const clip = mkClip({
      trackId: tracks[i].id,
      type: 'text',
      name: layer.content,
      start: 0,
      duration: 4,
      text: { ...defaultText(), ...layer.patch, content: ARABIC[layer.content] || 'نص عربي للتجربة' },
    })
    clip.transform = { ...clip.transform, y: layer.y, scale: layer.scale }
    return clip
  })
  return p
}

function renderTemplate(index: number): { data: Uint8ClampedArray; w: number; h: number } {
  const p = projectFor(index)
  const { w, h } = frameSize(p)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const pool = new ElementPool(false)
  drawFrame(ctx, p, {} as Record<string, MediaAsset>, pool, 1, 1)
  return { data: ctx.getImageData(0, 0, w, h).data, w, h }
}

function coverage(data: Uint8ClampedArray): number {
  // count pixels that are not the frame's own corner colour, i.e. the text
  const bg = [data[0], data[1], data[2]]
  let n = 0
  for (let i = 0; i < data.length; i += 4) {
    if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 24) n++
  }
  return Math.round((n / (data.length / 4)) * 1000) / 1000
}

/** Is there ink in the band where this layer should be? */
function bandHasInk(data: Uint8ClampedArray, w: number, h: number, yCentre: number, bandHeight: number): boolean {
  const bg = [data[0], data[1], data[2]]
  const from = Math.max(0, Math.round(yCentre - bandHeight / 2))
  const to = Math.min(h, Math.round(yCentre + bandHeight / 2))
  let n = 0
  for (let y = from; y < to; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const i = (y * w + x) * 4
      if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 24) n++
    }
  }
  return n > 20
}

function borderTouch(data: Uint8ClampedArray, w: number, h: number): boolean {
  const bg = [data[0], data[1], data[2]]
  const margin = Math.round(Math.min(w, h) * 0.02)
  const differs = (x: number, y: number) => {
    const i = (y * w + x) * 4
    return Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 24
  }
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      if (x > margin && x < w - margin && y > margin && y < h - margin) continue
      if (differs(x, y)) return true
    }
  }
  return false
}

function rms(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  const n = Math.min(a.length, b.length)
  let sum = 0
  let count = 0
  for (let i = 0; i < n; i += 4) {
    const dr = a[i] - b[i]
    const dg = a[i + 1] - b[i + 1]
    const db = a[i + 2] - b[i + 2]
    sum += dr * dr + dg * dg + db * db
    count++
  }
  return Math.round(Math.sqrt(sum / count / 3) * 10) / 10
}

export interface TemplateReport {
  count: number
  templates: { key: string; coverage: number; touchesEdge: boolean; layers: number; layersVisible: number }[]
  minPairRms: number
  closestPair: string
}

export async function measureTemplates(): Promise<TemplateReport> {
  const frames = TEMPLATES.map((_, i) => renderTemplate(i))
  const templates = TEMPLATES.map((tpl, i) => {
    const f = frames[i]
    const visible = tpl.layers.filter((layer) =>
      bandHasInk(f.data, f.w, f.h, f.h / 2 + layer.y * (f.h / 1920), Math.max(60, layer.size * 1.6 * (f.h / 1920))),
    ).length
    return {
      key: String(tpl.key),
      coverage: coverage(f.data),
      touchesEdge: borderTouch(f.data, f.w, f.h),
      layers: tpl.layers.length,
      layersVisible: visible,
    }
  })
  let minPairRms = Infinity
  let closestPair = ''
  for (let i = 0; i < frames.length; i++) {
    for (let j = i + 1; j < frames.length; j++) {
      const v = rms(frames[i].data, frames[j].data)
      if (v < minPairRms) {
        minPairRms = v
        closestPair = `${TEMPLATES[i].key} vs ${TEMPLATES[j].key}`
      }
    }
  }
  return { count: TEMPLATES.length, templates, minPairRms, closestPair }
}
