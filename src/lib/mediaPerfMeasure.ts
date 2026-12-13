import { probeFile } from './media'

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
  const report = {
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
