import type { TrackMix } from '../types'

/**
 * A track's mixer strip as audio nodes. Every stage is skipped when it would do
 * nothing, so an untouched track passes through the same gain node it always
 * did and no compressor latency lands on the mix.
 */
export interface TrackChain {
  input: GainNode
  output: AudioNode
  /** the analyser the level meters read, live only */
  meter: AnalyserNode | null
}

const dbToGain = (db: number) => Math.pow(10, db / 20)

export function buildTrackChain(ctx: BaseAudioContext, mix: TrackMix | undefined, withMeter: boolean): TrackChain {
  const input = ctx.createGain()
  let tail: AudioNode = input
  const low = mix?.low ?? 0
  const mid = mix?.mid ?? 0
  const high = mix?.high ?? 0
  if (low !== 0 || mid !== 0 || high !== 0) {
    // a shelf for the bottom, a bell in the middle of the voice, a shelf on top
    const lows = ctx.createBiquadFilter()
    lows.type = 'lowshelf'
    lows.frequency.value = 200
    lows.gain.value = low
    const mids = ctx.createBiquadFilter()
    mids.type = 'peaking'
    mids.frequency.value = 1600
    mids.Q.value = 0.9
    mids.gain.value = mid
    const highs = ctx.createBiquadFilter()
    highs.type = 'highshelf'
    highs.frequency.value = 5200
    highs.gain.value = high
    tail.connect(lows)
    lows.connect(mids)
    mids.connect(highs)
    tail = highs
  }
  const comp = mix?.comp ?? 0
  if (comp > 0) {
    // more amount means a lower threshold and a harder ratio, with makeup gain
    const c = ctx.createDynamicsCompressor()
    c.threshold.value = -8 - 26 * comp
    c.ratio.value = 1.6 + 6.4 * comp
    c.knee.value = 12
    c.attack.value = 0.008
    c.release.value = 0.18
    const makeup = ctx.createGain()
    makeup.gain.value = dbToGain(3 + 6 * comp)
    tail.connect(c)
    c.connect(makeup)
    tail = makeup
  }
  if (mix?.limit) {
    // a ceiling, not a squash: fast attack, high ratio, hard knee
    const l = ctx.createDynamicsCompressor()
    l.threshold.value = -1.5
    l.ratio.value = 20
    l.knee.value = 0
    l.attack.value = 0.002
    l.release.value = 0.08
    tail.connect(l)
    tail = l
  }
  let meter: AnalyserNode | null = null
  if (withMeter) {
    meter = ctx.createAnalyser()
    meter.fftSize = 2048
    tail.connect(meter)
  }
  return { input, output: tail, meter }
}

/** Peak level 0..1 of an analyser, for the meters. */
export function meterPeak(a: AnalyserNode | null): number {
  if (!a) return 0
  const buf = new Float32Array(a.fftSize)
  a.getFloatTimeDomainData(buf)
  let peak = 0
  for (let i = 0; i < buf.length; i++) {
    const v = Math.abs(buf[i])
    if (v > peak) peak = v
  }
  return Math.min(1, peak)
}
