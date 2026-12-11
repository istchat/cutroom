import type { Clip } from '../types'

/**
 * Voice cleanup that runs inside the ordinary mix graph, so the preview and the
 * export hear exactly the same thing: a high pass for rumble and handling noise,
 * a level-driven noise gate worked out from the clip's own samples, then a
 * presence lift and a gentle compressor for phone narration.
 *
 * The gate is a computed gain curve rather than a worklet: it needs no module
 * loading, works on an offline context, and stays identical between the two
 * paths because both go through scheduleMix.
 */

const clamp01 = (v: number) => Math.max(0, Math.min(1, v || 0))

/** Short-window RMS over the region that will actually play. */
export function frameLevels(buf: AudioBuffer, from: number, to: number, hop = 0.01): number[] {
  const sr = buf.sampleRate
  const step = Math.max(1, Math.round(hop * sr))
  const a = Math.max(0, Math.floor(from * sr))
  const b = Math.min(buf.length, Math.floor(to * sr))
  const chs: Float32Array[] = []
  for (let c = 0; c < buf.numberOfChannels; c++) chs.push(buf.getChannelData(c))
  const out: number[] = []
  for (let i = a; i + step <= b; i += step) {
    let sum = 0
    for (let k = 0; k < step; k++) {
      let v = 0
      for (let c = 0; c < chs.length; c++) v += chs[c][i + k] || 0
      v /= chs.length
      sum += v * v
    }
    out.push(Math.sqrt(sum / step))
  }
  return out
}

/**
 * Noise floor from the quietest fifth of the clip, then a gain per frame:
 * open on anything above the threshold, closed to a floor that deepens with
 * the amount, with a soft knee so words do not click on and off.
 */
export function gateCurve(levels: number[], amount: number): { curve: Float32Array; floor: number; threshold: number } {
  const empty = { curve: new Float32Array([1]), floor: 0, threshold: 0 }
  if (!levels.length) return empty
  const sorted = [...levels].sort((x, y) => x - y)
  const floor = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.15))]
  // the threshold rides above the measured floor: harder settings push it further up
  const threshold = Math.max(1e-5, floor * (1.7 + 5.5 * amount))
  const minGain = 1 - 0.9 * amount
  const target = levels.map((l) => {
    if (l >= threshold) return 1
    return Math.max(minGain, Math.pow(l / threshold, 1.4))
  })
  // opening is quick so a word never starts under the gate, closing is slower
  const out = new Float32Array(target.length)
  let g = 1
  for (let i = 0; i < target.length; i++) {
    const t = target[i]
    g += (t - g) * (t > g ? 0.55 : 0.12)
    out[i] = g
  }
  return { curve: out, floor, threshold }
}

export interface VoiceFx {
  input: AudioNode
  output: AudioNode
  /** gate gain curve, applied by the caller because it needs the start time */
  curve?: Float32Array
  curveStart: number
  curveDur: number
  floor: number
  threshold: number
}

export function buildVoiceFx(
  ctx: BaseAudioContext,
  buf: AudioBuffer,
  offset: number,
  span: number,
  clip: Clip,
  start: number,
  /** length of the clip on the timeline, in context seconds */
  ctxDur: number,
): VoiceFx | null {
  const denoise = clamp01(clip.denoise || 0)
  const enhance = clamp01(clip.enhance || 0)
  if (denoise <= 0 && enhance <= 0) return null
  const from = Math.max(0, offset)
  const to = Math.min(buf.duration, offset + Math.max(0.01, span))
  if (to - from < 0.05) return null

  let head: AudioNode | null = null
  let tail: AudioNode | null = null
  const push = (n: AudioNode) => {
    if (!head) head = n
    if (tail) tail.connect(n)
    tail = n
  }

  let curve: Float32Array | undefined
  let floor = 0
  let threshold = 0
  if (denoise > 0) {
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 85
    hp.Q.value = 0.7
    push(hp)
    const gate = ctx.createGain()
    const g = gateCurve(frameLevels(buf, from, to), denoise)
    curve = g.curve
    floor = g.floor
    threshold = g.threshold
    try {
      // one curve event only: scheduling a setValue at the same instant makes
      // the browser throw and the gate would silently stay open
      if (g.curve.length > 1) {
        gate.gain.setValueCurveAtTime(g.curve, Math.max(0, start), Math.max(0.05, ctxDur))
      }
    } catch {
      /* if the browser refuses the curve the chain still runs, just ungated */
    }
    push(gate)
  }

  if (enhance > 0) {
    const presence = ctx.createBiquadFilter()
    presence.type = 'peaking'
    presence.frequency.value = 2600
    presence.Q.value = 1.1
    presence.gain.value = 4.5 * enhance
    push(presence)
    const air = ctx.createBiquadFilter()
    air.type = 'highshelf'
    air.frequency.value = 7000
    air.gain.value = 2.5 * enhance
    push(air)
    const comp = ctx.createDynamicsCompressor()
    // keep the compressor above the room so its own make-up gain does not lift
    // the noise back up under the words
    comp.threshold.value = -18
    comp.knee.value = 6
    comp.ratio.value = 1 + 1.5 * enhance
    comp.attack.value = 0.004
    comp.release.value = 0.18
    push(comp)
    const makeup = ctx.createGain()
    // barely any make-up: the point is clarity and even level, not loudness,
    // and every dB of make-up drags the noise floor back up with it
    makeup.gain.value = 1 + 0.1 * enhance
    push(makeup)
  }

  if (!head || !tail) return null
  return {
    input: head,
    output: tail,
    curve,
    curveStart: start,
    curveDur: Math.max(0.01, ctxDur),
    floor,
    threshold,
  }
}
