import { trackBox, toMaskKeyframes } from './tracker'

/**
 * ?measure=track proves the subject tracker against a path it cannot see: a
 * bright square crossing a fixed textured background along a known curve. The
 * tracker only gets the first frame's box, so the error it reports is the whole
 * claim.
 */

const W = 640
const H = 360
const DURATION = 5

/** Where the square is at a given moment, in video pixels. */
function pathAt(t: number) {
  return { x: 100 + (400 * t) / DURATION, y: 180 + 40 * Math.sin((2 * Math.PI * t) / 2.5) }
}

function background(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#1b2430'
  ctx.fillRect(0, 0, W, H)
  // a fixed speckle so the background has texture for the matcher to reject
  let seed = 12345
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  for (let i = 0; i < 900; i++) {
    const x = rnd() * W
    const y = rnd() * H
    const r = 2 + rnd() * 6
    ctx.fillStyle = `hsl(${Math.round(rnd() * 360)},40%,${20 + rnd() * 30}%)`
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  return c
}

async function recordMove(): Promise<Blob> {
  const bg = background()
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const stream = canvas.captureStream(30)
  const types = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm']
  const mime = types.find((m) => MediaRecorder.isTypeSupported(m)) || ''
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 3_000_000 } : undefined)
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data)
  }
  const stopped = new Promise<Blob>((res) => {
    rec.onstop = () => res(new Blob(chunks, { type: rec.mimeType }))
  })
  const t0 = performance.now()
  let raf = 0
  const paint = () => {
    const t = (performance.now() - t0) / 1000
    ctx.drawImage(bg, 0, 0)
    const p = pathAt(t)
    ctx.fillStyle = '#ffd23f'
    ctx.fillRect(p.x - 30, p.y - 30, 60, 60)
    ctx.fillStyle = '#202020'
    ctx.fillRect(p.x - 10, p.y - 10, 20, 20)
    if (t < DURATION) raf = requestAnimationFrame(paint)
  }
  rec.start(250)
  paint()
  await new Promise((res) => setTimeout(res, DURATION * 1000 + 200))
  cancelAnimationFrame(raf)
  rec.stop()
  stream.getTracks().forEach((t) => t.stop())
  return await stopped
}

export async function measureTrack() {
  const blob = await recordMove()
  const url = URL.createObjectURL(blob)
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.src = url
  await new Promise<void>((res) => {
    video.onloadeddata = () => res()
    setTimeout(res, 6000)
  })
  const start = pathAt(0)
  const began = performance.now()
  const points = await trackBox(video, { x: start.x, y: start.y, w: 60, h: 60 }, Math.min(DURATION, video.duration || DURATION), { step: 0.1 })
  const elapsed = Math.round(performance.now() - began)
  let maxErr = 0
  let sumErr = 0
  let minScore = 1
  for (const p of points) {
    const want = pathAt(p.t)
    const e = Math.hypot(p.x - want.x, p.y - want.y)
    maxErr = Math.max(maxErr, e)
    sumErr += e
    minScore = Math.min(minScore, p.score)
  }
  const report = {
    video: { bytes: blob.size, duration: Math.round((video.duration || 0) * 100) / 100, w: video.videoWidth, h: video.videoHeight },
    points: points.length,
    trackMs: elapsed,
    maxErrorPx: Math.round(maxErr * 10) / 10,
    meanErrorPx: points.length ? Math.round((sumErr / points.length) * 10) / 10 : null,
    minScore: Math.round(minScore * 1000) / 1000,
    firstThree: points.slice(0, 3).map((p) => ({ t: p.t, x: Math.round(p.x), y: Math.round(p.y), score: p.score })),
    maskKeyframes: toMaskKeyframes(points, video.videoWidth || W, video.videoHeight || H).slice(0, 3),
  }
  URL.revokeObjectURL(url)
  ;(window as unknown as Record<string, unknown>).__trackReport = report
  // eslint-disable-next-line no-console
  console.log('TRACK ' + JSON.stringify(report))
  return report
}
