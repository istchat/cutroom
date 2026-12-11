import { renderMix } from './audio'
import { mkClip, newProject } from '../store/model'
import type { MediaAsset } from '../types'

/**
 * Voice cleanup check: does noise reduction actually lower the floor between
 * words on a phone-like recording, and does it leave the words alone?
 *
 * The fixture is speech-shaped bursts with hiss and room tone, band limited to
 * a phone's 300 to 3400 Hz. It is synthetic: the sandbox has no microphone, so
 * this measures the filter, not a real handset.
 */

const RATE = 48000
const SECONDS = 8
const SPEECH_TO = 6

function wavBlob(buf: AudioBuffer): Blob {
  const ch = buf.getChannelData(0)
  const rate = buf.sampleRate
  const bytes = new ArrayBuffer(44 + ch.length * 2)
  const v = new DataView(bytes)
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + ch.length * 2, true); str(8, 'WAVE')
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, ch.length * 2, true)
  for (let i = 0; i < ch.length; i++) {
    const s = Math.max(-1, Math.min(1, ch[i]))
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return new Blob([bytes], { type: 'audio/wav' })
}

/** Speech-shaped bursts with hiss and room tone, then squeezed into a phone band. */
async function phoneFixture(): Promise<AudioBuffer> {
  const Ctor: any = (globalThis as any).OfflineAudioContext
  const n = Math.round(SECONDS * RATE)
  const raw = new Ctor(1, n, RATE)
  const buf = raw.createBuffer(1, n, RATE)
  const d = buf.getChannelData(0)
  let seed = 12345
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    return seed / 0x7fffffff - 0.5
  }
  let room = 0
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    // syllables: a burst every 1.1 s, 0.6 s long, with a soft envelope
    const phase = t % 1.1
    let amp = 0
    if (t < SPEECH_TO && phase < 0.6) {
      const p = phase / 0.6
      amp = Math.min(1, p / 0.08) * Math.min(1, (1 - p) / 0.12)
    }
    const f0 = 168 + 12 * Math.sin(2 * Math.PI * 0.7 * t)
    let voice = 0
    for (let k = 1; k <= 6; k++) voice += (Math.sin(2 * Math.PI * f0 * k * t) / k)
    voice = voice * 0.055 * amp
    const hiss = rnd() * 0.012
    room = room * 0.995 + rnd() * 0.0015
    d[i] = voice + hiss + room
  }
  const src = raw.createBufferSource()
  src.buffer = buf
  const hp = raw.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 300
  const lp = raw.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 3400
  src.connect(hp)
  hp.connect(lp)
  lp.connect(raw.destination)
  src.start(0)
  return await raw.startRendering()
}

function rms(buf: AudioBuffer, from: number, to: number): number {
  const d = buf.getChannelData(0)
  const a = Math.max(0, Math.floor(from * buf.sampleRate))
  const b = Math.min(d.length, Math.floor(to * buf.sampleRate))
  if (b <= a) return 0
  let sum = 0
  for (let i = a; i < b; i++) sum += d[i] * d[i]
  return Math.sqrt(sum / (b - a))
}

const db = (x: number) => (x > 0 ? Math.round(20 * Math.log10(x) * 10) / 10 : -120)

export interface VoiceFxReport {
  floorBefore: number
  floorGateOnly: number
  floorAfter: number
  floorDropDb: number
  speechBefore: number
  speechGateOnly: number
  speechAfter: number
  speechChangeDb: number
  snrBeforeDb: number
  snrAfterDb: number
  error?: string
}

export async function measureVoiceFx(): Promise<VoiceFxReport> {
  const empty: VoiceFxReport = {
    floorBefore: 0, floorGateOnly: 0, floorAfter: 0, floorDropDb: 0,
    speechBefore: 0, speechGateOnly: 0, speechAfter: 0, speechChangeDb: 0,
    snrBeforeDb: 0, snrAfterDb: 0,
  }
  try {
    const buf = await phoneFixture()
    const blob = wavBlob(buf)
    const asset: MediaAsset = {
      id: 'vf', name: 'vf', kind: 'audio', mime: 'audio/wav', duration: buf.duration,
      width: 0, height: 0, thumbnail: null, peaks: [], blob, url: URL.createObjectURL(blob), size: blob.size,
    }
    const build = (denoise: number, enhance: number) => {
      const p = newProject('voice-fx')
      const track = p.tracks.find((t) => t.kind === 'audio')!
      const clip = mkClip({ trackId: track.id, type: 'audio', name: 'vf', assetId: 'vf', start: 0, duration: buf.duration })
      clip.denoise = denoise
      clip.enhance = enhance
      p.clips = [clip]
      return p
    }
    const before = await renderMix(build(0, 0), { vf: asset }, buf.duration)
    const gated = await renderMix(build(1, 0), { vf: asset }, buf.duration)
    const after = await renderMix(build(1, 1), { vf: asset }, buf.duration)
    if (!before || !gated || !after) return { ...empty, error: 'render failed' }
    // the tail is the noise floor: speech stops at 6 s, the recording runs to 8 s
    const floorBefore = rms(before, 6.3, 7.8)
    const floorAfter = rms(after, 6.3, 7.8)
    const floorGateOnly = rms(gated, 6.3, 7.8)
    const speechBefore = rms(before, 0.1, 5.9)
    const speechGateOnly = rms(gated, 0.1, 5.9)
    const speechAfter = rms(after, 0.1, 5.9)
    return {
      floorBefore: Math.round(floorBefore * 100000) / 100000,
      floorGateOnly: Math.round(floorGateOnly * 100000) / 100000,
      floorAfter: Math.round(floorAfter * 100000) / 100000,
      floorDropDb: Math.round((db(floorBefore) - db(floorAfter)) * 10) / 10,
      speechBefore: Math.round(speechBefore * 1000) / 1000,
      speechGateOnly: Math.round(speechGateOnly * 1000) / 1000,
      speechAfter: Math.round(speechAfter * 1000) / 1000,
      speechChangeDb: Math.round((db(speechAfter) - db(speechBefore)) * 10) / 10,
      snrBeforeDb: Math.round((db(speechBefore) - db(floorBefore)) * 10) / 10,
      snrAfterDb: Math.round((db(speechAfter) - db(floorAfter)) * 10) / 10,
    }
  } catch (e: any) {
    return { ...empty, error: e?.message || 'failed' }
  }
}
