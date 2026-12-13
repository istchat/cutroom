import type { MediaAsset } from '../types'

let sharedCtx: AudioContext | null = null
export function audioCtx(): AudioContext {
  if (!sharedCtx) sharedCtx = new AudioContext()
  return sharedCtx
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
}

function peaksFromBuffer(buf: AudioBuffer, buckets = 700): number[] {
  const ch = buf.getChannelData(0)
  const step = Math.max(1, Math.floor(ch.length / buckets))
  const out: number[] = []
  for (let i = 0; i < buckets; i++) {
    let max = 0
    const start = i * step
    const end = Math.min(ch.length, start + step)
    for (let j = start; j < end; j += 4) {
      const v = Math.abs(ch[j])
      if (v > max) max = v
    }
    out.push(max)
  }
  return out
}

export async function decodeAudio(blob: Blob): Promise<AudioBuffer | null> {
  try {
    const buf = await blob.arrayBuffer()
    return await audioCtx().decodeAudioData(buf.slice(0))
  } catch {
    return null
  }
}

function videoThumb(video: HTMLVideoElement, at: number, maxW = 240): Promise<string | null> {
  return new Promise((resolve) => {
    const done = () => {
      try {
        const scale = Math.min(1, maxW / (video.videoWidth || maxW))
        const c = document.createElement('canvas')
        c.width = Math.max(2, Math.round((video.videoWidth || maxW) * scale))
        c.height = Math.max(2, Math.round((video.videoHeight || maxW) * scale))
        const ctx = c.getContext('2d')
        if (!ctx) return resolve(null)
        ctx.drawImage(video, 0, 0, c.width, c.height)
        resolve(c.toDataURL('image/jpeg', 0.72))
      } catch {
        resolve(null)
      }
    }
    const timer = setTimeout(() => { video.removeEventListener('seeked', onSeek); done() }, 3000)
    const onSeek = () => {
      clearTimeout(timer)
      video.removeEventListener('seeked', onSeek)
      done()
    }
    video.addEventListener('seeked', onSeek)
    try {
      video.currentTime = Math.min(at, Math.max(0, (video.duration || 1) - 0.05))
    } catch {
      clearTimeout(timer)
      resolve(null)
    }
  })
}


/** Long edge the editor's preview copy is made at. */
const PREVIEW_EDGE = 2048
/** Longest edge kept for the original. Bigger stills are re-encoded at this size. */
const ORIGINAL_EDGE = 4096
const THUMB_EDGE = 320
/** Long edge of a video proxy: the canvas never needs more than the export frame. */
const PROXY_EDGE = 640
/** Files under this are cheap enough to play as they are. */
const PROXY_MIN_BYTES = 1_500_000
/** Recording a proxy runs in real time, so very long clips keep the original. */
const PROXY_MAX_SECONDS = 180

/** A small, fast copy of a video for the editor: recorded off a canvas in real time. */
async function makeVideoProxy(file: File, duration: number, w: number, h: number) {
  if (typeof MediaRecorder === 'undefined') return null
  if (duration <= 0 || duration > PROXY_MAX_SECONDS) return null
  const scale = Math.min(1, PROXY_EDGE / Math.max(w, h))
  const cw = Math.max(2, Math.round(w * scale))
  const ch = Math.max(2, Math.round(h * scale))
  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const types = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
  const mime = types.find((t) => MediaRecorder.isTypeSupported(t))
  if (!mime) return null

  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  const url = URL.createObjectURL(file)
  video.src = url
  await new Promise<void>((resolve) => {
    const finish = () => resolve()
    video.oncanplay = finish
    video.onerror = finish
    setTimeout(finish, 8000)
  })

  const stream = canvas.captureStream(30)
  const chunks: Blob[] = []
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 900_000 })
  rec.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data)
  }
  const stopped = new Promise<Blob>((resolve) => {
    rec.onstop = () => resolve(new Blob(chunks, { type: mime }))
  })
  let raf = 0
  const paint = () => {
    try {
      ctx.drawImage(video, 0, 0, cw, ch)
    } catch {
      /* a frame that has not arrived yet */
    }
    raf = requestAnimationFrame(paint)
  }
  try {
    rec.start(250)
    paint()
    await video.play()
    await new Promise<void>((resolve) => {
      const stop = () => resolve()
      video.addEventListener('ended', stop, { once: true })
      setTimeout(stop, (duration + 2) * 1000)
    })
  } catch {
    /* recording refused: no proxy, the original is still there */
  }
  cancelAnimationFrame(raf)
  try {
    video.pause()
  } catch {
    /* already ended */
  }
  if (rec.state !== 'inactive') rec.stop()
  stream.getTracks().forEach((t) => t.stop())
  const blob = await stopped
  video.removeAttribute('src')
  video.load()
  URL.revokeObjectURL(url)
  return blob.size ? { blob, width: cw, height: ch } : null
}

function drawTo(img: HTMLImageElement, edge: number): HTMLCanvasElement {
  const scale = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(img.naturalWidth * scale))
  c.height = Math.max(1, Math.round(img.naturalHeight * scale))
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, c.width, c.height)
  return c
}

/**
 * A thumbnail for the library and, for a big still, a smaller copy for the
 * canvas. The original blob stays on the asset: the export reads that one.
 */
async function makePreviews(img: HTMLImageElement, url: string) {
  const thumbCanvas = drawTo(img, THUMB_EDGE)
  const thumbnail = thumbCanvas.toDataURL('image/jpeg', 0.8)
  const longest = Math.max(img.naturalWidth, img.naturalHeight)
  const needPreview = longest > PREVIEW_EDGE
  if (!needPreview) {
    return { thumbnail, previewUrl: url, previewBlob: null as Blob | null, previewWidth: img.naturalWidth, previewHeight: img.naturalHeight }
  }
  const previewCanvas = drawTo(img, PREVIEW_EDGE)
  const previewBlob: Blob | null = await new Promise((res) => previewCanvas.toBlob((b) => res(b), 'image/jpeg', 0.9))
  const previewUrl = previewBlob ? URL.createObjectURL(previewBlob) : url
  return { thumbnail, previewUrl, previewBlob, previewWidth: previewCanvas.width, previewHeight: previewCanvas.height }
}

/** What a finished cap re-encode hands back to the asset that is already in use. */
export interface AssetUpgrade {
  blob: Blob
  url: string
  size: number
  width: number
  height: number
}

/**
 * Cap an oversized still at ORIGINAL_EDGE, after the asset is already usable.
 * A 24 MP re-encode at high quality takes seconds, so it must not hold up the
 * import: the editor starts with the original and swaps in the smaller copy.
 */
async function capInBackground(
  img: HTMLImageElement,
  sourceBytes: number,
  id: string,
  onUpgrade?: (id: string, patch: Partial<MediaAsset>) => void,
) {
  const longest = Math.max(img.naturalWidth, img.naturalHeight)
  if (longest <= ORIGINAL_EDGE || !onUpgrade) return
  try {
    const c = drawTo(img, ORIGINAL_EDGE)
    const attempt: Blob | null = await new Promise((res) => c.toBlob((b) => res(b), 'image/jpeg', 0.95))
    // only replace the file when the capped copy is actually smaller: a source
    // that already compresses well would otherwise cost more space after the cap
    if (!attempt || attempt.size >= sourceBytes) return
    const upgrade: AssetUpgrade = {
      blob: attempt,
      url: URL.createObjectURL(attempt),
      size: attempt.size,
      width: Math.round((img.naturalWidth * ORIGINAL_EDGE) / longest),
      height: Math.round((img.naturalHeight * ORIGINAL_EDGE) / longest),
    }
    onUpgrade(id, upgrade)
  } catch {
    /* the original stays: nothing is lost */
  }
}

export async function probeFile(
  file: File,
  onUpgrade?: (id: string, patch: Partial<MediaAsset>) => void,
): Promise<MediaAsset> {
  const url = URL.createObjectURL(file)
  const isImage = file.type.startsWith('image/')
  const isAudio = file.type.startsWith('audio/')
  const kind: MediaAsset['kind'] = isImage ? 'image' : isAudio ? 'audio' : 'video'
  const base: MediaAsset = {
    id: uid('asset'),
    name: file.name.replace(/\.[^.]+$/, ''),
    kind,
    mime: file.type || (isAudio ? 'audio/mpeg' : 'video/mp4'),
    duration: 0,
    width: 0,
    height: 0,
    thumbnail: null,
    peaks: [],
    blob: file,
    url,
    size: file.size,
  }

  if (kind === 'image') {
    const img = new Image()
    let decoded = true
    await new Promise<void>((resolve) => {
      img.onload = () => resolve()
      img.onerror = () => {
        decoded = false
        resolve()
      }
      img.src = url
    })
    if (!decoded || !img.naturalWidth) return { ...base, undecodable: true }
    base.width = img.naturalWidth || 1080
    base.height = img.naturalHeight || 1080
    base.duration = 5
    try {
      const p = await makePreviews(img, url)
      base.thumbnail = p.thumbnail
      base.previewUrl = p.previewUrl
      if (p.previewBlob) base.previewBlob = p.previewBlob
      base.previewWidth = p.previewWidth
      base.previewHeight = p.previewHeight
      // the cap runs after this returns, so a big still is usable straight away
      setTimeout(() => {
        void capInBackground(img, file.size, base.id, onUpgrade)
      }, 0)
    } catch {
      base.thumbnail = url
    }
    return base
  }

  if (kind === 'video') {
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.muted = true
    video.playsInline = true
    video.src = url
    await new Promise<void>((resolve) => {
      const finish = () => resolve()
      video.onloadedmetadata = finish
      video.onerror = finish
      setTimeout(finish, 8000)
    })
    base.duration = isFinite(video.duration) ? video.duration : 0
    // no duration and no picture means the browser refused the file, not that it is empty
    if (!base.duration || !video.videoWidth) return { ...base, undecodable: true }
    base.width = video.videoWidth || 1280
    base.height = video.videoHeight || 720
    base.thumbnail = await videoThumb(video, Math.min(0.6, base.duration / 2))
    // a heavy clip gets a small copy for the canvas; the export keeps the original
    if (file.size > PROXY_MIN_BYTES) {
      try {
        const proxy = await makeVideoProxy(file, base.duration, base.width, base.height)
        if (proxy && proxy.blob.size < file.size) {
          base.proxyBlob = proxy.blob
          base.proxyUrl = URL.createObjectURL(proxy.blob)
          base.proxyWidth = proxy.width
          base.proxyHeight = proxy.height
        }
      } catch {
        /* no proxy: the editor plays the original */
      }
    }
    const decoded = await decodeAudio(file)
    if (decoded) base.peaks = peaksFromBuffer(decoded)
    video.removeAttribute('src')
    video.load()
    return base
  }

  // audio
  const audio = document.createElement('audio')
  audio.preload = 'metadata'
  audio.src = url
  await new Promise<void>((resolve) => {
    const finish = () => resolve()
    audio.onloadedmetadata = finish
    audio.onerror = finish
    setTimeout(finish, 8000)
  })
  base.duration = isFinite(audio.duration) ? audio.duration : 0
  base.width = 0
  base.height = 0
  const decoded = await decodeAudio(file)
  if (decoded) {
    base.peaks = peaksFromBuffer(decoded)
    if (!base.duration) base.duration = decoded.duration
  }
  if (!base.duration) return { ...base, undecodable: true }
  return base
}

export interface ProbeResult {
  assets: MediaAsset[]
  /** files the browser could not decode, kept so the UI can name them */
  failed: MediaAsset[]
  /** files that are not media at all */
  skipped: string[]
}

/** Probe each file and keep the ones that failed separate from the ones that worked. */
export async function probeFilesDetailed(
  files: File[],
  onUpgrade?: (id: string, patch: Partial<MediaAsset>) => void,
): Promise<ProbeResult> {
  const result: ProbeResult = { assets: [], failed: [], skipped: [] }
  for (const f of files) {
    const ok =
      /^(video|audio|image)\//.test(f.type) ||
      /\.(mp4|mov|webm|m4v|mkv|avi|mp3|wav|m4a|aac|ogg|flac|png|jpe?g|webp|gif|avif)$/i.test(f.name)
    if (!ok) {
      result.skipped.push(f.name)
      continue
    }
    try {
      const asset = await probeFile(f, onUpgrade)
      if (asset.undecodable) result.failed.push({ ...asset, name: f.name })
      else result.assets.push(asset)
    } catch {
      result.failed.push({ name: f.name, kind: 'video' } as MediaAsset)
    }
  }
  return result
}

export async function probeFiles(files: File[]): Promise<MediaAsset[]> {
  return (await probeFilesDetailed(files)).assets
}

export function formatTime(t: number, withMs = true): string {
  if (!isFinite(t) || t < 0) t = 0
  const m = Math.floor(t / 60)
  const s = Math.floor(t % 60)
  const ms = Math.floor((t % 1) * 100)
  const pad = (n: number) => String(n).padStart(2, '0')
  return withMs ? `${pad(m)}:${pad(s)}.${pad(ms)}` : `${pad(m)}:${pad(s)}`
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}
