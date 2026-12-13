import { buildTrackChain } from './trackMix'
import type { TrackMix } from '../types'

/**
 * ?measure=mixer proves each stage of the track strip by its own numbers:
 * a shelf moves the level of a tone at its frequency and nothing else, the
 * compressor pulls a loud signal down, the limiter caps the peak, and an
 * untouched track passes through sample for sample.
 */

function tone(ctx: OfflineAudioContext, hz: number, gain: number, seconds: number) {
  const osc = ctx.createOscillator()
  osc.type = 'sine'
  osc.frequency.value = hz
  const g = ctx.createGain()
  g.gain.value = gain
  osc.connect(g)
  return { node: g, osc }
}

async function render(mix: TrackMix | undefined, hz: number, level: number, seconds = 0.5) {
  const OfflineCtor: any = (globalThis as any).OfflineAudioContext
  const ctx: OfflineAudioContext = new OfflineCtor(1, Math.ceil(seconds * 48000), 48000)
  const t = tone(ctx, hz, level, seconds)
  const chain = buildTrackChain(ctx, mix, false)
  t.node.connect(chain.input)
  chain.output.connect(ctx.destination)
  t.osc.start(0)
  t.osc.stop(seconds)
  const buf = await ctx.startRendering()
  const d = buf.getChannelData(0)
  // skip the first 50 ms so a filter's start-up transient is not the answer
  const from = Math.floor(0.05 * 48000)
  let peak = 0
  let sum = 0
  for (let i = from; i < d.length; i++) {
    const v = Math.abs(d[i])
    if (v > peak) peak = v
    sum += d[i] * d[i]
  }
  return { peak: Math.round(peak * 10000) / 10000, rms: Math.round(Math.sqrt(sum / (d.length - from)) * 10000) / 10000, data: d, from }
}

/** How far apart two renders are, sample for sample. */
function drift(a: Float32Array, b: Float32Array, from: number) {
  let worst = 0
  for (let i = from; i < Math.min(a.length, b.length); i++) {
    const d = Math.abs(a[i] - b[i])
    if (d > worst) worst = d
  }
  return Math.round(worst * 1e6) / 1e6
}

/** A tone that is loud for half the render and quiet for the other half. */
async function renderRange(mix: TrackMix | undefined, loud: number, quiet: number) {
  const OfflineCtor: any = (globalThis as any).OfflineAudioContext
  const ctx: OfflineAudioContext = new OfflineCtor(1, 48000, 48000)
  const osc = ctx.createOscillator()
  osc.type = 'sine'
  osc.frequency.value = 1000
  const g = ctx.createGain()
  g.gain.setValueAtTime(loud, 0)
  g.gain.setValueAtTime(quiet, 0.5)
  osc.connect(g)
  const chain = buildTrackChain(ctx, mix, false)
  g.connect(chain.input)
  chain.output.connect(ctx.destination)
  osc.start(0)
  osc.stop(1)
  const buf = await ctx.startRendering()
  const d = buf.getChannelData(0)
  const peakIn = (from: number, to: number) => {
    let p = 0
    for (let i = from; i < to; i++) p = Math.max(p, Math.abs(d[i]))
    return Math.round(p * 10000) / 10000
  }
  const loudPeak = peakIn(Math.floor(0.2 * 48000), Math.floor(0.45 * 48000))
  const quietPeak = peakIn(Math.floor(0.7 * 48000), Math.floor(0.95 * 48000))
  return { loudPeak, quietPeak, range: Math.round((loudPeak / Math.max(1e-6, quietPeak)) * 100) / 100 }
}

export async function measureMixer() {
  const flat = await render(undefined, 1000, 0.5)
  const neutral: TrackMix = { low: 0, mid: 0, high: 0, comp: 0, limit: false }
  const neutralRun = await render(neutral, 1000, 0.5)
  const lowBoost = await render({ ...neutral, low: 12 }, 100, 0.5)
  const lowFlat = await render(neutral, 100, 0.5)
  const highCut = await render({ ...neutral, high: -12 }, 8000, 0.5)
  const highFlat = await render(neutral, 8000, 0.5)
  // a compressor acts on dynamic range, so the test signal is loud then quiet
  const compFlat = await renderRange(neutral, 0.9, 0.09)
  const compHeavy = await renderRange({ ...neutral, comp: 1 }, 0.9, 0.09)
  const limited = await render({ ...neutral, limit: true }, 1000, 0.98)
  const quietFlat = await render(neutral, 1000, 0.5)
  const quietLimited = await render({ ...neutral, limit: true }, 1000, 0.5)
  const report = {
    untouchedIsTransparent: { maxSampleDiff: drift(flat.data, neutralRun.data, flat.from) },
    lowShelf12dbAt100hz: { flatPeak: lowFlat.peak, boostedPeak: lowBoost.peak, ratio: Math.round((lowBoost.peak / lowFlat.peak) * 100) / 100 },
    lowShelfAt1khz: {
      flatPeak: flat.peak,
      boostedPeak: (await render({ ...neutral, low: 12 }, 1000, 0.5)).peak,
    },
    highShelfMinus12dbAt8khz: { flatPeak: highFlat.peak, cutPeak: highCut.peak, ratio: Math.round((highCut.peak / highFlat.peak) * 100) / 100 },
    compressorRange: { flat: compFlat, full: compHeavy, rangeShrink: Math.round((compHeavy.range / compFlat.range) * 100) / 100 },
    limiter: {
      unpeakedPeak: (await render(neutral, 1000, 0.98)).peak,
      limitedPeak: limited.peak,
      ceiling: 0.841,
      quietToneUnderCeiling: { flat: quietFlat.peak, limited: quietLimited.peak },
      // a signal under the ceiling must come out sample for sample
      underCeilingDrift: drift(quietFlat.data, quietLimited.data, quietFlat.from),
    },
  }
  ;(window as unknown as Record<string, unknown>).__mixerReport = report
  // eslint-disable-next-line no-console
  console.log('MIXER ' + JSON.stringify(report))
  return report
}
