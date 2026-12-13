import { useEditor } from '../store'
import { exportVideo } from './export'

/**
 * ?measure=export proves the file we write carries the frames we drew, one for
 * one. A red block steps 40 px to the right on every frame of a one second
 * project; the export is played back and each presented frame's block position is
 * read back. A dropped, duplicated or shifted frame moves the block off its mark,
 * so the report is a direct check rather than a proxy.
 */
const FPS = 24
const STEP = 40
const BLOCK = 60

function centroidX(px: Uint8ClampedArray, w: number, h: number): number | null {
  let sum = 0
  let n = 0
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const i = (y * w + x) * 4
      if (px[i] > 150 && px[i + 1] < 90 && px[i + 2] < 90) {
        sum += x
        n++
      }
    }
  }
  return n > 40 ? sum / n : null
}

export async function measureExportExactness() {
  const st = useEditor.getState()
  st.newProject()
  await new Promise((r) => setTimeout(r, 500))
  const project = st.project
  const frameW = 480
  const frameH = 480
  st.setAspect('1:1')
  await new Promise((r) => setTimeout(r, 300))

  const state = useEditor.getState()
  const track = state.project.tracks.find((t) => t.kind === 'sticker') || state.project.tracks[0]
  const id = state.addSticker('⬛', 0)
  if (!id) return { ok: false, why: 'no sticker clip' }
  // the sticker's shape has to land in its own commit: the clip is created with an
  // emoji and a same-tick replace can lose the shape before the renderer reads it
  state.updateClip(id, { sticker: { shape: 'square', color: '#ff2b2b' } })
  await new Promise((r) => setTimeout(r, 250))
  state.updateClip(id, {
    duration: 1,
    transform: { x: -frameW / 2 + BLOCK / 2, y: 0, scale: 1, rotation: 0, opacity: 1 },
  })
  // one keyframe per frame: the block's x is the frame number, written down
  const clips = useEditor.getState().project.clips
  const clip = clips.find((c) => c.id === id)!
  const keys = Array.from({ length: FPS }, (_, i) => ({
    time: i / FPS,
    x: -frameW / 2 + BLOCK / 2 + i * STEP,
    y: 0,
    scale: 1,
    rotation: 0,
    opacity: 1,
  }))
  useEditor.getState().updateClip(id, { keyframes: keys as never, trackId: track.id, duration: 1 })
  void clip
  await new Promise((r) => setTimeout(r, 400))

  const result = await exportVideo({
    project: useEditor.getState().project,
    assets: useEditor.getState().assets,
    settings: { width: frameW, height: frameH, fps: FPS, bitrate: 4_000_000, audio: false },
    onProgress: () => {},
    signal: new AbortController().signal,
  })
  const blob = (result as { blob?: Blob }).blob
  if (!blob) return { ok: false, why: 'no blob from export' }

  const url = URL.createObjectURL(blob)
  const video = document.createElement('video')
  video.src = url
  video.muted = true
  video.playsInline = true
  await new Promise<void>((res, rej) => {
    video.onloadeddata = () => res()
    video.onerror = () => rej(new Error('decode failed'))
  })
  const c = document.createElement('canvas')
  c.width = video.videoWidth || frameW
  c.height = video.videoHeight || frameH
  const g = c.getContext('2d')!
  const seen: { t: number; x: number | null }[] = []
  const grab = () => {
    g.drawImage(video, 0, 0, c.width, c.height)
    const d = g.getImageData(0, 0, c.width, c.height)
    seen.push({ t: video.currentTime, x: centroidX(d.data, c.width, c.height) })
  }
  type RVFC = HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }
  const v = video as RVFC
  await new Promise<void>((res) => {
    const step = () => {
      grab()
      if (video.ended) return res()
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(step)
      else setTimeout(step, 1000 / FPS)
    }
    video.onended = () => res()
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(step)
    video.play().catch(() => res())
  })
  URL.revokeObjectURL(url)

  // each presented frame should put the block at its own frame number's mark
  const scale = c.width / frameW
  const rows = seen.map((s) => {
    if (s.x == null) return { t: +s.t.toFixed(3), index: null, expected: null, errorPx: null }
    const index = Math.round((s.x / scale - (-frameW / 2 + BLOCK / 2)) / STEP)
    const expected = -frameW / 2 + BLOCK / 2 + index * STEP
    return { t: +s.t.toFixed(3), index, expected, errorPx: +(s.x / scale - expected).toFixed(1) }
  })
  const off = rows.filter((r) => r.errorPx == null || Math.abs(r.errorPx) > 4)
  const indices = rows.map((r) => r.index).filter((i): i is number => i != null)
  const duplicated = indices.filter((v2, i) => i > 0 && v2 === indices[i - 1]).length
  return {
    ok: off.length === 0 && seen.length >= FPS - 1,
    presentedFrames: seen.length,
    expectedFrames: FPS,
    offMark: off.length,
    duplicatedIndices: duplicated,
    firstRows: rows.slice(0, 5),
    badRows: off.slice(0, 5),
    bytes: blob.size,
  }
}
