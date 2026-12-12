import type { VoiceChanger, VoicePreset } from '../types'

/** Presets a phone editor offers next to voice enhance, all built from plain WebAudio nodes. */
export const VOICE_PRESETS: { id: VoicePreset; labelKey: string }[] = [
  { id: 'none', labelKey: 'voice.none' },
  { id: 'deep', labelKey: 'voice.deep' },
  { id: 'chipmunk', labelKey: 'voice.chipmunk' },
  { id: 'robot', labelKey: 'voice.robot' },
  { id: 'radio', labelKey: 'voice.radio' },
  { id: 'echo', labelKey: 'voice.echo' },
]

const clamp01 = (v: number) => Math.max(0, Math.min(1, v || 0))

/**
 * A delay-line pitch shifter: the delay is swept by a sawtooth, and a delay that
 * grows by s seconds per second shifts pitch by 1/(1-s)... which means the length
 * of the sound never changes, unlike playbackRate. Two taps half a window apart,
 * each gated by a window that fades at its edges, hide the sweep's seam.
 */
function pitchShift(ctx: BaseAudioContext, semitones: number, amount: number) {
  const input = ctx.createGain()
  const output = ctx.createGain()
  const win = 0.08
  const ratio = Math.pow(2, semitones / 12)
  const slope = 1 - 1 / ratio // seconds of delay gained per second of sound
  for (const phase of [0, 0.5]) {
    const delay = ctx.createDelay(1)
    delay.delayTime.value = win
    const lfo = ctx.createOscillator()
    lfo.type = 'sawtooth'
    lfo.frequency.value = 1 / win
    const depth = ctx.createGain()
    depth.gain.value = Math.abs(slope) * win
    lfo.connect(depth).connect(delay.delayTime)
    // a window that opens and closes across the sweep, offset by half a period
    const gate = ctx.createGain()
    gate.gain.value = 0.5
    const mod = ctx.createOscillator()
    mod.type = 'triangle'
    mod.frequency.value = 1 / win
    const modDepth = ctx.createGain()
    modDepth.gain.value = 0.5
    mod.connect(modDepth).connect(gate.gain)
    input.connect(delay).connect(gate).connect(output)
    lfo.start(phase * win)
    mod.start(phase * win)
  }
  const dry = ctx.createGain()
  dry.gain.value = 1 - amount
  const wet = ctx.createGain()
  wet.gain.value = amount
  input.connect(dry).connect(output)
  output.gain.value = 1
  return { input, output, wet }
}

/** One node chain shared by the preview and the export: both call this. */
export function buildVoiceChanger(ctx: BaseAudioContext, fx: VoiceChanger | undefined): { input: AudioNode; output: AudioNode } | null {
  if (!fx || fx.preset === 'none') return null
  const amount = clamp01(fx.amount ?? 1)
  if (amount <= 0) return null
  const input = ctx.createGain()
  const output = ctx.createGain()

  if (fx.preset === 'deep' || fx.preset === 'chipmunk') {
    const shift = pitchShift(ctx, fx.preset === 'deep' ? -5 : 7, amount)
    input.connect(shift.input)
    shift.output.connect(output)
    return { input, output }
  }

  if (fx.preset === 'robot') {
    // ring modulation: the signal multiplied by a 45 Hz tone is the classic robot
    const ring = ctx.createGain()
    ring.gain.value = 0
    const carrier = ctx.createOscillator()
    carrier.type = 'sine'
    carrier.frequency.value = 45
    const depth = ctx.createGain()
    depth.gain.value = 1
    carrier.connect(depth).connect(ring.gain)
    carrier.start()
    const dry = ctx.createGain()
    dry.gain.value = 1 - amount
    input.connect(dry).connect(output)
    input.connect(ring).connect(output)
    return { input, output }
  }

  if (fx.preset === 'radio') {
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 1600
    band.Q.value = 0.9
    const crunch = ctx.createWaveShaper()
    const curve = new Float32Array(1024)
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1
      curve[i] = Math.tanh(x * (1 + amount * 6))
    }
    crunch.curve = curve
    const dry = ctx.createGain()
    dry.gain.value = 1 - amount
    const wet = ctx.createGain()
    wet.gain.value = amount
    input.connect(dry).connect(output)
    input.connect(band).connect(crunch).connect(wet).connect(output)
    return { input, output }
  }

  // echo: a feedback delay, quiet enough to stay a voice effect rather than a wash
  const delay = ctx.createDelay(1)
  delay.delayTime.value = 0.18
  const fb = ctx.createGain()
  fb.gain.value = 0.25 + amount * 0.3
  const wet = ctx.createGain()
  wet.gain.value = amount * 0.7
  const dry = ctx.createGain()
  dry.gain.value = 1
  input.connect(dry).connect(output)
  input.connect(delay)
  delay.connect(fb).connect(delay)
  delay.connect(wet).connect(output)
  return { input, output }
}
