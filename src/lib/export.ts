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

export interface ExportResult {
  blob: Blob
  ext: string
  backend: string
  note?: string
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

const CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42001f', 'avc1.42E01E']

async function pickCodec(config: any): Promise<string | null> {
  for (const codec of CODECS) {
    try {
      const support = await VideoEncoderCtor.isConfigSupported({ ...config, codec })
      if (support?.supported) return codec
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
    if (webCodecsAvailable()) {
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
  const codec = await pickCodec({ width, height, bitrate, framerate: fps })
  if (!codec) return exportWithRecorder(project, assets, pool, settings, duration, onProgress, signal)

  const includeAudio = settings.audio
  const mix = includeAudio ? await renderMix(project, assets, duration) : null

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width, height, frameRate: fps },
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

  let audioNote: string | undefined
  if (mix) {
    const ok = await encodeAudioTrack(muxer, mix, onProgress, signal)
    if (!ok) audioNote = 'Audio encoder unavailable, exported without sound.'
  }
  onProgress(0.95, 'Writing MP4')
  muxer.finalize()
  const buffer = (muxer.target as any).buffer as ArrayBuffer
  onProgress(1, 'Done')
  return { blob: new Blob([buffer], { type: 'video/mp4' }), ext: 'mp4', backend: 'webcodecs', note: audioNote }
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
  if (settings.audio) {
    mix = await renderMix(project, assets, duration)
    if (mix) {
      ac = audioCtx()
      const dest = ac.createMediaStreamDestination()
      const live = new (globalThis as any).AudioBufferSourceNode(ac) as AudioBufferSourceNode
      live.buffer = mix
      live.connect(dest)
      const t0 = ac.currentTime + 0.25
      live.start(t0)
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
  recorder.start(1000)

  const totalFrames = Math.max(1, Math.ceil(duration * fps))
  const startWall = performance.now()
  for (let i = 0; i < totalFrames; i++) {
    if (signal.aborted) {
      recorder.stop()
      throw new DOMException('Export cancelled', 'AbortError')
    }
    const time = i / fps
    const targetWall = (time * 1000) / 1
    const wait = targetWall - (performance.now() - startWall)
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    await prepareFrame(project, assets, pool, time, seekElement)
    drawFrame(ctx, project, assets, pool, time, width / frameSize(project).w)
    if (i % 4 === 0) onProgress(0.05 + (i / totalFrames) * 0.9, `Recording ${i + 1} of ${totalFrames}`)
  }
  await new Promise((r) => setTimeout(r, 400))
  recorder.stop()
  await stopped
  onProgress(1, 'Done')
  const type = mime.includes('mp4') ? 'video/mp4' : 'video/webm'
  return {
    blob: new Blob(chunks, { type }),
    ext: type.includes('mp4') ? 'mp4' : 'webm',
    backend: 'recorder',
    note: 'This browser has no WebCodecs encoder, so Cutroom recorded the timeline in real time. Long exports may drop frames.',
  }
}
