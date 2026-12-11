import { exportAudio } from './wavExport'
import { mkClip, newProject } from '../store/model'
import type { MediaAsset } from '../types'

/** Audio export check: the WAV that comes out holds the mix and nothing else. */

const RATE = 44100

function toneWav(seconds: number, hz: number): Blob {
  const n = Math.round(seconds * RATE)
  const bytes = new ArrayBuffer(44 + n * 2)
  const v = new DataView(bytes)
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE')
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(0.4 * 32767 * Math.sin((2 * Math.PI * hz * i) / RATE)), true)
  return new Blob([bytes], { type: 'audio/wav' })
}

export interface AudioExportReport {
  bytes: number
  seconds: number
  channels: number
  sampleRate: number
  rms: number
  riff: string
  error?: string
}

export async function measureAudioExport(): Promise<AudioExportReport> {
  const empty: AudioExportReport = { bytes: 0, seconds: 0, channels: 0, sampleRate: 0, rms: 0, riff: '' }
  try {
    const blob = toneWav(2, 440)
    const asset: MediaAsset = {
      id: 'ae', name: 'ae', kind: 'audio', mime: 'audio/wav', duration: 2, width: 0, height: 0,
      thumbnail: null, peaks: [], blob, url: URL.createObjectURL(blob), size: blob.size,
    }
    const p = newProject('audio-export')
    const track = p.tracks.find((t) => t.kind === 'audio')!
    p.clips = [mkClip({ trackId: track.id, type: 'audio', name: 'ae', assetId: 'ae', start: 0, duration: 2 })]
    const out = await exportAudio({ project: p, assets: { ae: asset } })
    const Ctor: any = (window as any).AudioContext
    const ctx = new Ctor()
    const buf: AudioBuffer = await ctx.decodeAudioData(await out.blob.arrayBuffer())
    void ctx.close()
    const d = buf.getChannelData(0)
    let sum = 0
    for (let i = 0; i < d.length; i++) sum += d[i] * d[i]
    const head = new Uint8Array(await out.blob.slice(0, 4).arrayBuffer())
    return {
      bytes: out.blob.size,
      seconds: Math.round(buf.duration * 100) / 100,
      channels: buf.numberOfChannels,
      sampleRate: buf.sampleRate,
      rms: Math.round(Math.sqrt(sum / d.length) * 1000) / 1000,
      riff: String.fromCharCode(...head),
    }
  } catch (e: any) {
    return { ...empty, error: e?.message || 'failed' }
  }
}
