import { useEditor } from '../store'
import { exportVideo } from './export'
import { drawFrame } from './render'
import { ElementPool } from './elements'
import { frameSize } from '../types'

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
/** the block starts near the left of a 1080 frame and steps across it */
const START = -460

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
    transform: { x: START, y: 0, scale: 1, rotation: 0, opacity: 1 },
  })
  // one keyframe per frame: the block's x is the frame number, written down
  const clips = useEditor.getState().project.clips
  const clip = clips.find((c) => c.id === id)!
  const keys = Array.from({ length: FPS }, (_, i) => ({
    time: i / FPS,
    x: START + i * STEP,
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

  // read the file one frame at a time by seeking, not by playing: a seek lands on
  // the frame that covers that instant, so a dropped or duplicated frame shows up
  // as the wrong block position instead of hiding behind a dropped repaint
  const c = document.createElement('canvas')
  c.width = video.videoWidth || frameW
  c.height = video.videoHeight || frameH
  const g = c.getContext('2d')!
  const scale = c.width / frameW

  // the frame we drew, at the same instant, drawn by the same renderer
  const pool = new ElementPool(false, true)
  const ref = document.createElement('canvas')
  ref.width = frameW
  ref.height = frameH
  const rctx = ref.getContext('2d')!
  const projectNow = useEditor.getState().project
  const projectSize = frameSize(projectNow)
  const assetsNow = useEditor.getState().assets

  const rows: { frame: number; drawn: number | null; file: number | null; deltaPx: number | null }[] = []
  for (let i = 0; i < FPS; i++) {
    const t = i / FPS
    // the file is read at the middle of the frame's interval so the seek cannot
    // land on the neighbour, while the reference is drawn at the frame's own time
    const seekT = (i + 0.5) / FPS
    drawFrame(rctx, projectNow, assetsNow, pool, t, frameW / Math.max(1, projectSize.w))
    const drawn = centroidX(rctx.getImageData(0, 0, frameW, frameH).data, frameW, frameH)
    await new Promise<void>((res) => {
      const done = () => {
        video.removeEventListener('seeked', done)
        res()
      }
      video.addEventListener('seeked', done)
      video.currentTime = seekT
    })
    g.drawImage(video, 0, 0, c.width, c.height)
    const got = centroidX(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height)
    const drawnX = drawn == null ? null : +drawn.toFixed(1)
    const fileX = got == null ? null : +(got / scale).toFixed(1)
    rows.push({
      frame: i,
      drawn: drawnX,
      file: fileX,
      deltaPx: drawnX == null || fileX == null ? null : +(fileX - drawnX).toFixed(1),
    })
  }
  pool.dispose()
  URL.revokeObjectURL(url)

  // a match means every frame's block sits where the drawn frame puts it
  const off = rows.filter((r) => r.deltaPx == null || Math.abs(r.deltaPx) > 6)
  return {
    ok: off.length === 0,
    framesChecked: rows.length,
    mismatched: off.length,
    worstDeltaPx: rows.reduce((m, r) => Math.max(m, Math.abs(r.deltaPx ?? 999)), 0),
    firstRows: rows.slice(0, 4),
    badRows: off.slice(0, 6),
    bytes: blob.size,
  }
}
