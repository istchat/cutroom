import { renderMix } from './audio'
import { mkClip, newProject } from '../store/model'
import type { MediaAsset, Project } from '../types'

/** Pitch check: a speed change with keep-pitch on must not move the tone. */

const RATE = 44100

function toneBuffer(seconds: number, hz: number): AudioBuffer {
  const Ctor: any = (window as any).AudioBuffer
  const buf = new Ctor({ length: Math.round(seconds * RATE), sampleRate: RATE, numberOfChannels: 1 })
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = 0.4 * Math.sin((2 * Math.PI * hz * i) / RATE)
  return buf
}

function wav(buf: AudioBuffer): Blob {
  const ch = buf.getChannelData(0)
  const bytes = new ArrayBuffer(44 + ch.length * 2)
  const v = new DataView(bytes)
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + ch.length * 2, true); str(8, 'WAVE')
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, ch.length * 2, true)
  for (let i = 0; i < ch.length; i++) {
    const s = Math.max(-1, Math.min(1, ch[i]))
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return new Blob([bytes], { type: 'audio/wav' })
}

/** Frequency by autocorrelation, which ignores the windowing artefacts of a stretch. */
function autocorrPitch(buf: AudioBuffer, from: number): number {
  const d = buf.getChannelData(0)
  const start = Math.floor(from * buf.sampleRate)
  const n = Math.min(8192, d.length - start - 1000)
  if (n <= 0) return 0
  let bestLag = 0
  let best = -Infinity
  const minLag = Math.floor(buf.sampleRate / 1200)
  const maxLag = Math.floor(buf.sampleRate / 80)
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0
    for (let i = 0; i < n; i += 2) sum += d[start + i] * d[start + i + lag]
    if (sum > best) {
      best = sum
      bestLag = lag
    }
  }
  return bestLag ? Math.round(buf.sampleRate / bestLag) : 0
}

/** Frequency from zero crossings, accurate enough to tell 440 from 660. */
function pitchOf(buf: AudioBuffer, from: number, to: number): number {
  const d = buf.getChannelData(0)
  const a = Math.floor(from * buf.sampleRate)
  const b = Math.min(d.length, Math.floor(to * buf.sampleRate))
  let crossings = 0
  for (let i = a + 1; i < b; i++) {
    if ((d[i - 1] < 0 && d[i] >= 0) || (d[i - 1] >= 0 && d[i] < 0)) crossings++
  }
  const seconds = (b - a) / buf.sampleRate
  return Math.round(crossings / 2 / seconds)
}

function projectWith(asset: MediaAsset, preservePitch: boolean, speed: number): Project {
  const p = newProject('pitch')
  const track = p.tracks.find((t) => t.kind === 'audio')!
  const clip = mkClip({ trackId: track.id, type: 'audio', name: 'tone', assetId: asset.id, start: 0, duration: 2 })
  clip.speed = speed
  clip.preservePitch = preservePitch
  p.clips = [clip]
  return p
}

export interface PitchReport {
  baseHz: number
  plainSpeedHz: number
  keptPitchHz: number
  baseAutocorr: number
  plainAutocorr: number
  keptAutocorr: number
  plainSeconds: number
  keptSeconds: number
  ms: number
}

export async function measurePitch(): Promise<PitchReport> {
  const started = performance.now()
  const blob = wav(toneBuffer(4, 440))
  const asset: MediaAsset = {
    id: 'tone', name: 'tone', kind: 'audio', mime: 'audio/wav', duration: 4, width: 0, height: 0,
    thumbnail: null, peaks: [], blob, url: URL.createObjectURL(blob), size: blob.size,
  }
  const assets = { tone: asset }
  const plain = await renderMix(projectWith(asset, false, 1.5), assets, 2)
  const kept = await renderMix(projectWith(asset, true, 1.5), assets, 2)
  const base = toneBuffer(2, 440)
  const round = (n: number) => Math.round(n * 10) / 10
  return {
    baseHz: pitchOf(base, 0.2, 1.2),
    plainSpeedHz: plain ? pitchOf(plain, 0.2, 1.0) : 0,
    keptPitchHz: kept ? pitchOf(kept, 0.2, 1.0) : 0,
    baseAutocorr: autocorrPitch(base, 0.2),
    plainAutocorr: plain ? autocorrPitch(plain, 0.2) : 0,
    keptAutocorr: kept ? autocorrPitch(kept, 0.2) : 0,
    plainSeconds: plain ? round(plain.duration) : 0,
    keptSeconds: kept ? round(kept.duration) : 0,
    ms: Math.round(performance.now() - started),
  }
}
