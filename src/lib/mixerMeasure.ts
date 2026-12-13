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

export async function measureMixer() {
  const flat = await render(undefined, 1000, 0.5)
  const neutral: TrackMix = { low: 0, mid: 0, high: 0, comp: 0, limit: false }
  const neutralRun = await render(neutral, 1000, 0.5)
  const lowBoost = await render({ ...neutral, low: 12 }, 100, 0.5)
  const lowFlat = await render(neutral, 100, 0.5)
  const highCut = await render({ ...neutral, high: -12 }, 8000, 0.5)
  const highFlat = await render(neutral, 8000, 0.5)
  const compHeavy = await render({ ...neutral, comp: 1 }, 1000, 0.9)
  const compFlat = await render(neutral, 1000, 0.9)
  const limited = await render({ ...neutral, limit: true }, 1000, 0.98)
  const report = {
    untouchedIsTransparent: { maxSampleDiff: drift(flat.data, neutralRun.data, flat.from) },
    lowShelf12dbAt100hz: { flatPeak: lowFlat.peak, boostedPeak: lowBoost.peak, ratio: Math.round((lowBoost.peak / lowFlat.peak) * 100) / 100 },
    lowShelfAt1khz: {
      flatPeak: flat.peak,
      boostedPeak: (await render({ ...neutral, low: 12 }, 1000, 0.5)).peak,
    },
    highShelfMinus12dbAt8khz: { flatPeak: highFlat.peak, cutPeak: highCut.peak, ratio: Math.round((highCut.peak / highFlat.peak) * 100) / 100 },
    compressorFull: { flatPeak: compFlat.peak, compPeak: compHeavy.peak, reductionDb: Math.round(20 * Math.log10(compHeavy.peak / compFlat.peak) * 10) / 10 },
    limiter: { unpeakedPeak: (await render(neutral, 1000, 0.98)).peak, limitedPeak: limited.peak },
  }
  ;(window as unknown as Record<string, unknown>).__mixerReport = report
  // eslint-disable-next-line no-console
  console.log('MIXER ' + JSON.stringify(report))
  return report
}
