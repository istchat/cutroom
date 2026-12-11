/**
 * Frame accurate animated GIF playback. The browser's <img> animates in real time,
 * which the export cannot follow, so a GIF is decoded into frames once and the
 * frame for a clip's own time is drawn instead.
 */

export interface GifSource {
  ready: boolean
  /** ImageDecoder hands back VideoFrames, which canvas can draw directly */
  frames: { image: VideoFrame; durationMs: number }[]
  totalMs: number
}

const cache = new Map<string, GifSource>()
const loading = new Set<string>()

/** Starts decoding on first ask and returns whatever is available right now. */
export function gifSource(assetId: string, blob: Blob): GifSource | undefined {
  const hit = cache.get(assetId)
  if (hit) return hit
  if (loading.has(assetId)) return undefined
  const Decoder: any = (globalThis as any).ImageDecoder
  if (!Decoder) return undefined
  loading.add(assetId)
  const source: GifSource = { ready: false, frames: [], totalMs: 0 }
  cache.set(assetId, source)
  void (async () => {
    try {
      const decoder = new Decoder({ data: await blob.arrayBuffer(), type: 'image/gif' })
      await decoder.tracks.ready
      const count = decoder.tracks.selectedTrack?.frameCount || 1
      const frames: { image: VideoFrame; durationMs: number }[] = []
      for (let i = 0; i < count; i++) {
        const { image } = await decoder.decode({ frameIndex: i })
        const durationMs = Math.max(20, (image.duration || 100000) / 1000)
        frames.push({ image, durationMs })
      }
      source.frames = frames
      source.totalMs = frames.reduce((sum, f) => sum + f.durationMs, 0)
      source.ready = frames.length > 0
    } catch (e) {
      // eslint-disable-next-line no-console
      console.log('GIF_DECODE_FAIL ' + String((e as any)?.message || e))
      cache.delete(assetId)
    } finally {
      loading.delete(assetId)
    }
  })()
  return undefined
}

/** The frame that belongs at `ms` into the GIF, looping. */
export function frameAt(source: GifSource, ms: number): VideoFrame | null {
  if (!source.ready || !source.frames.length) return null
  const total = source.totalMs || 1
  let t = ((ms % total) + total) % total
  for (const f of source.frames) {
    if (t < f.durationMs) return f.image
    t -= f.durationMs
  }
  return source.frames[source.frames.length - 1].image
}

export function isGif(asset: { mime?: string; name?: string }): boolean {
  return /gif/i.test(asset.mime || '') || /\.gif$/i.test(asset.name || '')
}
