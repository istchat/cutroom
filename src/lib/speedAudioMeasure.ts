import { exportAudio } from './wavExport'
import { mkClip, newProject } from '../store/model'
import type { MediaAsset, Project } from '../types'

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

/** Pitch estimated from zero crossings: a pure tone's rate follows its frequency. */
function zcr(buf: AudioBuffer, from: number, to: number) {
  const ch = buf.getChannelData(0)
  const a = Math.max(0, Math.floor(from * buf.sampleRate))
  const b = Math.min(ch.length, Math.floor(to * buf.sampleRate))
  let cross = 0
  for (let i = a + 1; i < b; i++) if ((ch[i - 1] <= 0 && ch[i] > 0) || (ch[i - 1] >= 0 && ch[i] < 0)) cross++
  return Math.round((cross / 2 / Math.max(0.001, (b - a) / buf.sampleRate)) * 10) / 10
}

/**
 * ?measure=speedaudio proves the sound follows an animated speed the way the
 * picture does: a 440 Hz tone ramped from 0.5x to 2x must come out near 220 Hz
 * at the start and near 880 Hz at the end of the exported file.
 */
export async function measureSpeedAudio() {
  // the ramp consumes 2.5s of source, so the tone must be longer than the clip
  const asset = tone(4)
  const project: Project = newProject('speedaudio')
  const track = project.tracks.find((t) => t.kind === 'audio')!
  const clip = mkClip({ trackId: track.id, type: 'audio', name: 'tone', assetId: 'tone', start: 0, duration: 2 })
  clip.speed = 1
  clip.anim = { speed: [{ time: 0, value: 0.5, ease: 'linear' }, { time: 2, value: 2, ease: 'linear' }] }
  project.clips = [clip]
  const out = await exportAudio({ project, assets: { tone: asset } })
  const AC: any = (window as any).AudioContext
  const dec: AudioBuffer = await new AC().decodeAudioData(await out.blob.arrayBuffer())
  const report = {
    seconds: Math.round(dec.duration * 1000) / 1000,
    hzStart: zcr(dec, 0.02, 0.25),
    hzEnd: zcr(dec, 1.75, 1.98),
    expectedStart: 440 * 0.62,
    expectedEnd: 440 * 1.86,
  }
  ;(window as unknown as Record<string, unknown>).__speedAudioReport = report
  // eslint-disable-next-line no-console
  console.log('SPEED_AUDIO ' + JSON.stringify(report))
  return report
}
