import { detectBeats } from './beats'

/** Beat check: a click track at a known tempo must come back at that tempo. */

const RATE = 44100

function clicks(bpm: number, seconds: number): AudioBuffer {
  const Ctor: any = (window as any).AudioBuffer
  const buf = new Ctor({ length: Math.round(seconds * RATE), sampleRate: RATE, numberOfChannels: 1 })
  const d = buf.getChannelData(0)
  const step = 60 / bpm
  for (let t = 0; t < seconds; t += step) {
    const start = Math.round(t * RATE)
    for (let i = 0; i < 600; i++) {
      const env = Math.exp(-i / 120)
      d[start + i] += 0.8 * env * Math.sin((2 * Math.PI * 1000 * i) / RATE)
    }
  }
  return buf
}

export interface BeatReport {
  expectedBpm: number
  detectedBpm: number
  count: number
  expectedCount: number
  meanErrorMs: number
}

export async function measureBeats(): Promise<BeatReport> {
  const bpm = 120
  const seconds = 6
  const buf = clicks(bpm, seconds)
  const found = detectBeats(buf)
  const step = 60 / bpm
  let err = 0
  let n = 0
  for (const t of found.times) {
    const nearest = Math.round(t / step) * step
    err += Math.abs(t - nearest)
    n++
  }
  return {
    expectedBpm: bpm,
    detectedBpm: found.bpm,
    count: found.times.length,
    expectedCount: Math.floor(seconds / step),
    meanErrorMs: n ? Math.round((err / n) * 1000 * 10) / 10 : 0,
  }
}
