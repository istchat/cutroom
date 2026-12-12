import { useEditor } from '../store'
import { mkClip, newProject } from '../store/model'
import { decodeAudio } from './media'
import { detectBeats } from './beats'
import type { MediaAsset } from '../types'

/** Beat check: a click track at a known tempo, so every detected marker has an
    expected time to be compared against. */

const BPM = 120
const BEATS = 8
const RATE = 44100

function clickTrack(): Blob {
  const gap = 60 / BPM
  const total = Math.ceil((BEATS * gap + 0.2) * RATE)
  const pcm = new Float32Array(total)
  for (let b = 0; b < BEATS; b++) {
    const at = Math.round(b * gap * RATE)
    // 40 ms of a decaying 1 kHz tone: a sharp onset, nothing else
    for (let i = 0; i < RATE * 0.04 && at + i < total; i++) {
      const env = Math.exp(-i / (RATE * 0.008))
      pcm[at + i] += Math.sin((2 * Math.PI * 1000 * i) / RATE) * env * 0.9
    }
  }
  const bytes = new ArrayBuffer(44 + total * 2)
  const view = new DataView(bytes)
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i))
  }
  str(0, 'RIFF')
  view.setUint32(4, 36 + total * 2, true)
  str(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, RATE, true)
  view.setUint32(28, RATE * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  str(36, 'data')
  view.setUint32(40, total * 2, true)
  for (let i = 0; i < total; i++) {
    const v = Math.max(-1, Math.min(1, pcm[i]))
    view.setInt16(44 + i * 2, v * 0x7fff, true)
  }
  return new Blob([bytes], { type: 'audio/wav' })
}

export interface BeatsReport {
  expected: number[]
  found: number[]
  bpm: number
  bpmExpected: number
  worstOffsetMs: number
  missing: number
  extra: number
}

export async function measureBeats(): Promise<BeatsReport> {
  const blob = clickTrack()
  const buf = await decodeAudio(blob)
  const expected = Array.from({ length: BEATS }, (_, i) => Math.round(i * (60 / BPM) * 1000) / 1000)
  const found = buf ? detectBeats(buf).times : []
  const bpm = buf ? detectBeats(buf).bpm : 0
  // each found beat is matched to its nearest expected one
  let worst = 0
  let missing = 0
  for (const e of expected) {
    const near = found.reduce((best, f) => (Math.abs(f - e) < Math.abs(best - e) ? f : best), found[0] ?? -99)
    const off = found.length ? Math.abs(near - e) * 1000 : 9999
    if (off > 60) missing++
    else worst = Math.max(worst, off)
  }
  const extra = Math.max(0, found.length - (expected.length - missing))
  const report: BeatsReport = {
    expected,
    found,
    bpm,
    bpmExpected: BPM,
    worstOffsetMs: Math.round(worst * 10) / 10,
    missing,
    extra,
  }

  // leave the editor holding the same click track, so the phone panel can be
  // exercised against the same known tempo
  const asset: MediaAsset = {
    id: 'clicks',
    name: 'clicks-120bpm.wav',
    kind: 'audio',
    mime: 'audio/wav',
    duration: BEATS * (60 / BPM),
    width: 0,
    height: 0,
    thumbnail: null,
    peaks: [],
    blob,
    url: URL.createObjectURL(blob),
    size: blob.size,
  }
  const project = newProject('beats')
  const audioTrack = project.tracks.find((t) => t.kind === 'audio')!
  project.clips = [mkClip({ trackId: audioTrack.id, type: 'audio', name: 'clicks-120bpm.wav', assetId: 'clicks', start: 0, duration: asset.duration })]
  useEditor.getState().setProject(project, { clicks: asset })
  ;(window as unknown as Record<string, unknown>).__beatsReport = report
  // eslint-disable-next-line no-console
  console.log('BEATS_REPORT ' + JSON.stringify(report))
  return report
}
