import { Muxer, ArrayBufferTarget } from 'mp4-muxer'
import type { MediaAsset, Project } from '../types'
import { frameSize } from '../types'
import { projectDuration } from '../store'
import { ElementPool, seekElement, waitReady } from './elements'
import { drawFrame, prepareFrame } from './render'
import { renderMix, scheduleMix } from './audio'
import { audioCtx } from './media'

export interface ExportSettings {
  width: number
  height: number
  fps: number
  bitrate: number
  audio: boolean
}

export interface ExportNote {
  key: string
  vars?: Record<string, string | number>
}

export interface ExportResult {
  blob: Blob
  ext: string
  backend: string
  note?: ExportNote
}

export interface ExportArgs {
  project: Project
  assets: Record<string, MediaAsset>
  settings: ExportSettings
  onProgress: (p: number, message: string) => void
  signal: AbortSignal
}

const VideoEncoderCtor: any = (globalThis as any).VideoEncoder
const AudioEncoderCtor: any = (globalThis as any).AudioEncoder
const VideoFrameCtor: any = (globalThis as any).VideoFrame
const AudioDataCtor: any = (globalThis as any).AudioData

export function webCodecsAvailable(): boolean {
  return !!VideoEncoderCtor && !!VideoFrameCtor
}

/** ?rec=1 forces the real-time recorder, so the fallback path can be tested on a browser that has WebCodecs. */
function forceRecorder(): boolean {
  try {
    return new URLSearchParams(location.search).get('rec') === '1'
  } catch {
    return false
  }
}

interface CodecChoice {
  codec: string
  mux: 'avc' | 'hevc' | 'vp9'
}

// H.264 first because every player takes it. At 4K many browsers only expose a
// 4K hardware encoder through HEVC or VP9, so those come next instead of
// dropping the whole export onto the real-time recorder.
const CANDIDATES: CodecChoice[] = [
  { codec: 'avc1.640028', mux: 'avc' },
  { codec: 'avc1.4d0028', mux: 'avc' },
  { codec: 'avc1.42001f', mux: 'avc' },
  { codec: 'avc1.42E01E', mux: 'avc' },
  { codec: 'hvc1.1.6.L153.B0', mux: 'hevc' },
  { codec: 'vp09.00.10.08', mux: 'vp9' },
]

async function pickCodec(config: any): Promise<CodecChoice | null> {
  for (const choice of CANDIDATES) {
    try {
      const support = await VideoEncoderCtor.isConfigSupported({ ...config, codec: choice.codec })
      if (support?.supported) return choice
    } catch {
      /* try the next codec */
    }
  }
  return null
}

async function preload(project: Project, assets: Record<string, MediaAsset>, pool: ElementPool) {
  const jobs: Promise<void>[] = []
  const seen = new Set<string>()
  for (const clip of project.clips) {
    if (!clip.assetId || seen.has(clip.assetId)) continue
    seen.add(clip.assetId)
    const asset = assets[clip.assetId]
    if (!asset) continue
    if (asset.kind === 'video') jobs.push(waitReady(pool.video(asset)))
    if (asset.kind === 'image') jobs.push(waitReady(pool.image(asset)))
  }
  await Promise.all(jobs)
}

export async function exportVideo({ project, assets, settings, onProgress, signal }: ExportArgs): Promise<ExportResult> {
  const duration = projectDuration(project)
  if (duration <= 0) throw new Error('Nothing on the timeline to export yet.')
  const { width, height, fps, bitrate } = settings
  const pool = new ElementPool(false)
  try {
    onProgress(0, 'Loading media')
    await preload(project, assets, pool)
    if (webCodecsAvailable() && !forceRecorder()) {
      return await exportWithWebCodecs(project, assets, pool, settings, duration, onProgress, signal)
    }
    return await exportWithRecorder(project, assets, pool, settings, duration, onProgress, signal)
  } finally {
    pool.dispose()
  }
}

async function encodeAudioTrack(
  muxer: any,
  mix: AudioBuffer,
  onProgress: (p: number, msg: string) => void,
  signal: AbortSignal,
) {
  if (!AudioEncoderCtor || !AudioDataCtor) return false
  const sampleRate = mix.sampleRate
  const channels = Math.min(2, mix.numberOfChannels)
  const support = await AudioEncoderCtor.isConfigSupported({ codec: 'mp4a.40.2', sampleRate, numberOfChannels: channels, bitrate: 160000 }).catch(() => null)
  if (!support?.supported) return false
  const enc = new AudioEncoderCtor({
    output: (chunk: any, meta: any) => muxer.addAudioChunk(chunk, meta),
    error: () => {},
  })
  enc.configure({ codec: 'mp4a.40.2', sampleRate, numberOfChannels: channels, bitrate: 160000 })
  const frameSize = 1024
  const total = mix.length
  const chans: Float32Array[] = []
  for (let c = 0; c < channels; c++) chans.push(mix.getChannelData(c))
  for (let offset = 0; offset < total; offset += frameSize) {
    if (signal.aborted) break
    const n = Math.min(frameSize, total - offset)
    const planar = new Float32Array(n * channels)
    for (let c = 0; c < channels; c++) planar.set(chans[c].subarray(offset, offset + n), c * n)
    const data = new AudioDataCtor({
      format: 'f32-planar',
      sampleRate,
      numberOfFrames: n,
      numberOfChannels: channels,
      timestamp: Math.round((offset / sampleRate) * 1e6),
      data: planar,
    })
    enc.encode(data)
    data.close()
    if (enc.encodeQueueSize > 60) await new Promise((r) => setTimeout(r, 5))
    if (offset % (frameSize * 200) === 0) onProgress(0.15 + (offset / total) * 0.05, 'Encoding audio')
  }
  await enc.flush()
  enc.close()
  return true
}

async function exportWithWebCodecs(
  project: Project,
  assets: Record<string, MediaAsset>,
  pool: ElementPool,
  settings: ExportSettings,
  duration: number,
  onProgress: (p: number, msg: string) => void,
  signal: AbortSignal,
): Promise<ExportResult> {
  const { width, height, fps, bitrate } = settings
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('Canvas 2D is not available in this browser.')

  onProgress(0.02, 'Preparing encoder')
  const choice = await pickCodec({ width, height, bitrate, framerate: fps })
  if (!choice) return exportWithRecorder(project, assets, pool, settings, duration, onProgress, signal)
  const codec = choice.codec

  const includeAudio = settings.audio
  const mix = includeAudio ? await renderMix(project, assets, duration) : null

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: choice.mux as any, width, height, frameRate: fps },
    audio: mix ? { codec: 'aac', numberOfChannels: Math.min(2, mix.numberOfChannels), sampleRate: mix.sampleRate } : undefined,
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  })

  const encoder = new VideoEncoderCtor({
    output: (chunk: any, meta: any) => muxer.addVideoChunk(chunk, meta),
    error: (e: any) => { throw e },
  })
  encoder.configure({ codec, width, height, bitrate, framerate: fps, latencyMode: 'quality', avc: { format: 'avc' } })

  const totalFrames = Math.max(1, Math.ceil(duration * fps))
  const frameUs = Math.round(1e6 / fps)
  for (let i = 0; i < totalFrames; i++) {
    if (signal.aborted) {
      try { encoder.close() } catch {}
      throw new DOMException('Export cancelled', 'AbortError')
    }
    const time = i / fps
    await prepareFrame(project, assets, pool, time, seekElement)
    drawFrame(ctx, project, assets, pool, time, width / frameSize(project).w)
    const frame = new VideoFrameCtor(canvas, { timestamp: i * frameUs, duration: frameUs })
    encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 })
    frame.close()
    if (encoder.encodeQueueSize > 12) await new Promise((r) => setTimeout(r, 4))
    if (i % 3 === 0) onProgress(0.1 + (i / totalFrames) * 0.75, `Rendering frame ${i + 1} of ${totalFrames}`)
  }
  onProgress(0.86, 'Finishing video')
  await encoder.flush()
  encoder.close()

  let audioNote: ExportNote | undefined
  if (mix) {
    const ok = await encodeAudioTrack(muxer, mix, onProgress, signal)
    if (!ok) audioNote = { key: 'ex.noteNoAudio' }
  }
  onProgress(0.95, 'Writing MP4')
  muxer.finalize()
  const buffer = (muxer.target as any).buffer as ArrayBuffer
  onProgress(1, 'Done')
  const codecNote: ExportNote | undefined =
    choice.mux === 'avc' ? undefined : { key: 'ex.noteCodec', vars: { codec: choice.mux.toUpperCase() } }
  return {
    blob: new Blob([buffer], { type: 'video/mp4' }),
    ext: 'mp4',
    backend: `webcodecs:${choice.mux}`,
    note: codecNote ?? audioNote,
  }
}

async function exportWithRecorder(
  project: Project,
  assets: Record<string, MediaAsset>,
  pool: ElementPool,
  settings: ExportSettings,
  duration: number,
  onProgress: (p: number, msg: string) => void,
  signal: AbortSignal,
): Promise<ExportResult> {
  const { width, height, fps, bitrate } = settings
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('Canvas 2D is not available in this browser.')
  const stream = (canvas as any).captureStream(fps) as MediaStream

  let ac: AudioContext | null = null
  let mix: AudioBuffer | null = null
  let live: AudioBufferSourceNode | null = null
  if (settings.audio) {
    mix = await renderMix(project, assets, duration)
    if (mix) {
      ac = audioCtx()
      const dest = ac.createMediaStreamDestination()
      live = new (globalThis as any).AudioBufferSourceNode(ac) as AudioBufferSourceNode
      live.buffer = mix
      live.connect(dest)
      dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t))
      ;(stream as any).__live = live
    }
  }

  const mimeCandidates = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
  const mime = mimeCandidates.find((m) => (globalThis as any).MediaRecorder?.isTypeSupported?.(m)) || ''
  const recorder = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: bitrate } as any)
  const chunks: BlobPart[] = []
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
  const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve() })
  // Seek frame 0 before the recorder starts, then paint it the instant recording
  // begins, so picture and sound both start at zero. Painting only after the
  // first seek (the old order) cost the recording its first ~70 ms, and starting
  // the sound late cost it a matching audio lag.
  await prepareFrame(project, assets, pool, 0, seekElement)
  recorder.start(1000)
  if (ac && live) {
    if (ac.state === 'suspended') await ac.resume().catch(() => {})
    live.start()
  }
  drawFrame(ctx, project, assets, pool, 0, width / frameSize(project).w)

  // The recorder keeps wall-clock time, so the timeline has to advance with the
  // wall clock too. Pacing by frame index (the old way) made a slow render
  // stretch a 3 s clip into 8 s of slow motion with the audio out of step.
  // Now a frame the device cannot draw in time is dropped, not stretched.
  const startWall = performance.now()
  const wanted = Math.max(1, Math.ceil(duration * fps))
  let drawn = 1
  for (;;) {
    if (signal.aborted) {
      recorder.stop()
      throw new DOMException('Export cancelled', 'AbortError')
    }
    const elapsed = (performance.now() - startWall) / 1000
    if (elapsed >= duration) break
    const time = elapsed
    await prepareFrame(project, assets, pool, time, seekElement)
    drawFrame(ctx, project, assets, pool, time, width / frameSize(project).w)
    drawn++
    if (drawn % 4 === 0) onProgress(0.05 + (elapsed / duration) * 0.9, `Recording ${time.toFixed(1)}s of ${duration.toFixed(1)}s`)
  }
  recorder.stop()
  await stopped
  onProgress(1, 'Done')
  const type = mime.includes('mp4') ? 'video/mp4' : 'video/webm'
  const dropped = Math.max(0, wanted - drawn)
  return {
    blob: new Blob(chunks, { type }),
    ext: type.includes('mp4') ? 'mp4' : 'webm',
    backend: 'recorder',
    note: dropped > 2 ? { key: 'ex.noteRecorderDropped', vars: { n: dropped } } : { key: 'ex.noteRecorder' },
  }
}
