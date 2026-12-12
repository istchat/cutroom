import { useEditor } from '../store'
import { mkClip, newProject } from '../store/model'
import { exportAudio } from './wavExport'
import type { MediaAsset } from '../types'

/**
 * Fade check: a fade dragged on an audio clip has to show up in the audio that
 * actually comes out, not only in the ramp drawn on the clip.
 *
 * The harness puts a steady 440 Hz tone on the audio track, then exposes
 * `window.__measureFade()`: it exports the open project to WAV through the same
 * mix path the app uses and reports RMS at the head, middle and tail, so a fade
 * dragged on the timeline is measured in decoded samples.
 */

const RATE = 44100
const HZ = 440
const AMP = 0.4

function toneWav(seconds: number): Blob {
  const n = Math.round(seconds * RATE)
  const bytes = new ArrayBuffer(44 + n * 2)
  const v = new DataView(bytes)
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i))
  }
  str(0, 'RIFF')
  v.setUint32(4, 36 + n * 2, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, RATE, true)
  v.setUint32(28, RATE * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(AMP * 32767 * Math.sin((2 * Math.PI * HZ * i) / RATE)), true)
  return new Blob([bytes], { type: 'audio/wav' })
}

export interface FadeReport {
  duration: number
  fadeIn: number
  fadeOut: number
  rms: { head: number; body: number; tail: number }
  peak: number
  seconds: number
  error?: string
}

const round = (x: number) => Math.round(x * 1000) / 1000

export function seedFadeAudio() {
  const seconds = 2
  const blob = toneWav(seconds)
  const asset: MediaAsset = {
    id: 'fa',
    name: 'tone',
    kind: 'audio',
    mime: 'audio/wav',
    duration: seconds,
    width: 0,
    height: 0,
    thumbnail: null,
    peaks: [],
    blob,
    url: URL.createObjectURL(blob),
    size: blob.size,
  }
  const p = newProject('fade-audio')
  const track = p.tracks.find((t) => t.kind === 'audio')!
  p.clips = [mkClip({ trackId: track.id, type: 'audio', name: 'tone', assetId: 'fa', start: 0, duration: seconds })]
  const st = useEditor.getState()
  st.setProject(p, { fa: asset })
  st.setTime(0)

  const measure = async (): Promise<FadeReport> => {
    const now = useEditor.getState()
    const clip = now.project.clips.find((c) => c.type === 'audio')
    const empty: FadeReport = { duration: 0, fadeIn: 0, fadeOut: 0, rms: { head: 0, body: 0, tail: 0 }, peak: 0, seconds: 0 }
    if (!clip) return { ...empty, error: 'no audio clip' }
    try {
      const out = await exportAudio({ project: now.project, assets: now.assets })
      const Ctor: any = (window as any).AudioContext
      const ctx = new Ctor()
      const buf: AudioBuffer = await ctx.decodeAudioData(await out.blob.arrayBuffer())
      void ctx.close()
      const d = buf.getChannelData(0)
      const slice = (t0: number, t1: number) => {
        const a = Math.max(0, Math.floor(t0 * buf.sampleRate))
        const b = Math.min(d.length, Math.ceil(t1 * buf.sampleRate))
        let sum = 0
        let peak = 0
        for (let i = a; i < b; i++) {
          sum += d[i] * d[i]
          peak = Math.max(peak, Math.abs(d[i]))
        }
        const n = Math.max(1, b - a)
        return { rms: Math.sqrt(sum / n), peak }
      }
      const head = slice(0, 0.1)
      const body = slice(clip.duration / 2 - 0.05, clip.duration / 2 + 0.05)
      const tail = slice(clip.duration - 0.1, clip.duration)
      return {
        duration: clip.duration,
        fadeIn: round(clip.fadeIn || 0),
        fadeOut: round(clip.fadeOut || 0),
        rms: { head: round(head.rms), body: round(body.rms), tail: round(tail.rms) },
        peak: round(Math.max(head.peak, body.peak, tail.peak)),
        seconds: round(buf.duration),
      }
    } catch (e: any) {
      return { ...empty, error: String(e?.message || e) }
    }
  }
  ;(window as unknown as Record<string, unknown>).__measureFade = measure
  ;(window as unknown as Record<string, unknown>).__fadeSeeded = true
}
