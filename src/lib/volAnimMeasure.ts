import { exportAudio } from './wavExport'
import { mkClip, newProject } from '../store/model'
import type { MediaAsset, Project } from '../types'

/** A short sine written as a WAV blob, so the harness needs no files. */
function tone(seconds = 2, hz = 440): MediaAsset {
  const rate = 44100
  const n = Math.floor(rate * seconds)
  const bytes = new Uint8Array(44 + n * 2)
  const dv = new DataView(bytes.buffer)
  const put = (o: number, s: string) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)) }
  put(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); put(8, 'WAVEfmt ')
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true)
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true)
  put(36, 'data'); dv.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) {
    const v = Math.sin((2 * Math.PI * hz * i) / rate) * 0.6
    dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true)
  }
  const blob = new Blob([bytes], { type: 'audio/wav' })
  return { id: 'tone', name: 'tone', kind: 'audio', mime: 'audio/wav', duration: seconds, width: 0, height: 0, thumbnail: '', peaks: [], blob, url: URL.createObjectURL(blob), size: bytes.length }
}

function rms(buf: AudioBuffer, from: number, to: number) {
  const ch = buf.getChannelData(0)
  const a = Math.max(0, Math.floor(from * buf.sampleRate))
  const b = Math.min(ch.length, Math.floor(to * buf.sampleRate))
  let s = 0
  for (let i = a; i < b; i++) s += ch[i] * ch[i]
  return Math.round(Math.sqrt(s / Math.max(1, b - a)) * 1000) / 1000
}

/**
 * ?measure=volanim proves an animated volume reaches the exported audio: the
 * clip is keyed quiet at the start and loud at the end, so the rms of the two
 * halves of the exported file must differ by roughly the ratio of the keyframes.
 */
export async function measureVolAnim() {
  const asset = tone()
  const project: Project = newProject('volanim')
  const track = project.tracks.find((t) => t.kind === 'audio')!
  const clip = mkClip({ trackId: track.id, type: 'audio', name: 'tone', assetId: 'tone', start: 0, duration: 2 })
  clip.volume = 1
  clip.anim = { volume: [{ time: 0, value: 0.2, ease: 'linear' }, { time: 2, value: 1, ease: 'linear' }] }
  project.clips = [clip]
  const out = await exportAudio({ project, assets: { tone: asset } })
  const AC: any = (window as any).AudioContext
  const dec: AudioBuffer = await new AC().decodeAudioData(await out.blob.arrayBuffer())
  const first = rms(dec, 0.05, 0.45)
  const second = rms(dec, 1.55, 1.95)
  const report = { seconds: Math.round(dec.duration * 1000) / 1000, rmsFirst: first, rmsSecond: second, ratio: +(second / Math.max(0.001, first)).toFixed(2) }
  ;(window as unknown as Record<string, unknown>).__volAnimReport = report
  // eslint-disable-next-line no-console
  console.log('VOL_ANIM ' + JSON.stringify(report))
  return report
}
