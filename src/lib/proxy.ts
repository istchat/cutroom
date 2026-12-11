import type { MediaAsset } from '../types'

/**
 * A smaller copy of a clip, small enough to travel with the edit.
 *
 * The sync slot holds a limited number of megabytes, and a phone 4K clip is
 * hundreds of them. A proxy is a 640 px, 24 fps, silent copy: the cut, the
 * captions and the preview work on the other device, and the master file stays
 * where it was shot. Exporting at full quality needs the original back.
 */

const LONG_EDGE = 640
const FPS = 24
const BITRATE = 700_000
const MAX_SECONDS = 180

export interface ProxyResult {
  blob: Blob
  mime: string
  width: number
  height: number
  seconds: number
}

function even(n: number) {
  return Math.max(2, Math.round(n / 2) * 2)
}

function pickMime(): string {
  const candidates = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
  return candidates.find((m) => (globalThis as any).MediaRecorder?.isTypeSupported?.(m)) || ''
}

export function proxyAvailable(): boolean {
  return typeof MediaRecorder !== 'undefined'
}

export async function makeProxy(
  asset: MediaAsset,
  onProgress?: (fraction: number) => void,
): Promise<ProxyResult | null> {
  if (asset.kind !== 'video' || !proxyAvailable()) return null
  const video = document.createElement('video')
  video.src = asset.url
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve()
    video.onerror = () => reject(new Error('media'))
    setTimeout(() => reject(new Error('timeout')), 15000)
  })
  const seconds = asset.duration || video.duration || 0
  if (!seconds || seconds > MAX_SECONDS) return null

  const scale = LONG_EDGE / Math.max(video.videoWidth || 1280, video.videoHeight || 720)
  const width = even((video.videoWidth || 1280) * scale)
  const height = even((video.videoHeight || 720) * scale)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) return null

  const stream = (canvas as any).captureStream(FPS) as MediaStream
  const mime = pickMime()
  const recorder = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: BITRATE } as any)
  const chunks: BlobPart[] = []
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
  const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve() })

  let drawn = false
  const draw = () => {
    if (video.ended || video.paused) return
    ctx.drawImage(video, 0, 0, width, height)
    drawn = true
    onProgress?.(Math.min(1, video.currentTime / seconds))
    if (video.currentTime < seconds - 0.05) requestAnimationFrame(draw)
  }

  recorder.start(1000)
  await video.play().catch(() => {})
  requestAnimationFrame(draw)
  await new Promise<void>((resolve) => {
    const done = () => resolve()
    video.onended = done
    setTimeout(done, Math.min(MAX_SECONDS * 1000, (seconds + 2) * 1000))
  })
  if (!drawn) {
    recorder.stop()
    await stopped
    return null
  }
  recorder.stop()
  await stopped
  video.pause()
  video.src = ''
  const type = mime.includes('mp4') ? 'video/mp4' : 'video/webm'
  const blob = new Blob(chunks, { type })
  onProgress?.(1)
  return { blob, mime: type, width, height, seconds }
}
