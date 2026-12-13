import { probeFile } from './media'
import { ElementPool } from './elements'
import { drawFrame } from './render'
import { mkClip, newProject } from '../store/model'
import type { MediaAsset } from '../types'

/**
 * ?measure=mediaperf measures what importing a large still costs today: the
 * bytes kept, how long the decode takes, and what a thumbnail costs when it is
 * made from the original rather than the original itself.
 */

async function bigJpeg(w: number, h: number): Promise<File> {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, w, h)
  g.addColorStop(0, '#123a63')
  g.addColorStop(0.5, '#d8a24a')
  g.addColorStop(1, '#2a1a2e')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = `hsl(${(i * 37) % 360} 60% ${30 + (i % 40)}%)`
    ctx.fillRect((i * 197) % w, (i * 89) % h, 180, 140)
  }
  const blob: Blob = await new Promise((res) => c.toBlob((b) => res(b!), 'image/jpeg', 0.92))
  return new File([blob], 'big.jpg', { type: 'image/jpeg' })
}

async function timeDecode(url: string): Promise<number> {
  const img = new Image()
  const t0 = performance.now()
  await new Promise<void>((res) => {
    img.onload = () => res()
    img.onerror = () => res()
    img.src = url
  })
  // force the decode, not just the metadata
  try {
    await (img as any).decode?.()
  } catch {
    /* decode is best effort */
  }
  return Math.round((performance.now() - t0) * 10) / 10
}

export async function measureMediaPerf() {
  const file = await bigJpeg(6000, 4000)
  void file
  const t0 = performance.now()
  const asset = await probeFile(file)
  const probeMs = Math.round((performance.now() - t0) * 10) / 10
  const originalMs = await timeDecode(asset.url)
  // what a 320px thumbnail costs to decode when it is made from the original
  const thumbBytes = asset.thumbnail && asset.thumbnail.startsWith('data:')
    ? Math.round((asset.thumbnail.length - asset.thumbnail.indexOf(',') - 1) * 0.75)
    : asset.thumbnail === asset.url ? file.size : 0
  const previewUrl = asset.previewUrl || asset.url
  const previewMs = previewUrl === asset.url ? originalMs : await timeDecode(previewUrl)
  // does the preview copy look like the original at preview size?
  const quality = await (async () => {
    const render = async (useOriginal: boolean) => {
      const p = newProject('mq')
      const tr = p.tracks.find((t) => t.kind === 'video')!
      const clip = mkClip({ trackId: tr.id, type: 'image', name: 'big', assetId: asset.id, start: 0, duration: 2 })
      p.clips = [clip]
      const a: MediaAsset = useOriginal ? { ...asset, previewUrl: undefined } : asset
      const canvas = document.createElement('canvas')
      canvas.width = 1280
      canvas.height = 720
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!
      const pool = new ElementPool(false, useOriginal)
      await new Promise<void>((res) => {
        const img = pool.image(a)
        if (img.complete) return res()
        img.onload = () => res()
        img.onerror = () => res()
      })
      const t0 = performance.now()
      drawFrame(ctx, p, { [asset.id]: a }, pool, 0, 1280 / 6000)
      const ms = performance.now() - t0
      return { ms: Math.round(ms * 10) / 10, data: ctx.getImageData(0, 0, 1280, 720).data }
    }
    const withPreview = await render(false)
    const withOriginal = await render(true)
    let max = 0
    let sum = 0
    let n = 0
    for (let i = 0; i < withPreview.data.length; i += 4) {
      for (let ch = 0; ch < 3; ch++) {
        const d = Math.abs(withPreview.data[i + ch] - withOriginal.data[i + ch])
        if (d > max) max = d
        sum += d
        n++
      }
    }
    return { drawMsPreview: withPreview.ms, drawMsOriginal: withOriginal.ms, maxChannelDiff: max, meanChannelDiff: Math.round((sum / n) * 100) / 100 }
  })()

  const report = {
    stored: { original: file.size, capped: asset.blob.size, preview: asset.previewBlob?.size || 0, thumbnail: thumbBytes, total: asset.blob.size + (asset.previewBlob?.size || 0) + thumbBytes },
    quality,
    source: { w: 6000, h: 4000, bytes: file.size },
    asset: {
      w: asset.width,
      h: asset.height,
      blobBytes: asset.blob.size,
      previewW: asset.previewWidth || asset.width,
      previewH: asset.previewHeight || asset.height,
      previewBytes: asset.previewBlob ? asset.previewBlob.size : asset.blob.size,
      thumbnailIsOriginal: asset.thumbnail === asset.url,
    },
    probeMs,
    originalDecodeMs: originalMs,
    previewDecodeMs: previewMs,
    thumbnailBytes: thumbBytes,
    totalKeptBytes: asset.blob.size + (asset.previewBlob ? asset.previewBlob.size : 0) + thumbBytes,
  }
  ;(window as unknown as Record<string, unknown>).__mediaPerfReport = report
  // eslint-disable-next-line no-console
  console.log('MEDIA_PERF ' + JSON.stringify(report))
  return report
}
