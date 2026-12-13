import { audioCtx } from './media'
import { buildVoiceChanger } from './voiceFx'
import type { TrackMix, VoiceChanger } from '../types'
import { mixKey, trackChain } from './trackLive'

type Entry = {
  src: MediaElementAudioSourceNode
  out: GainNode
  chain: { input: AudioNode; output: AudioNode } | null
  key: string
  /** the track strip this element feeds, if it has one */
  strip: { input: AudioNode } | null
}

const entries = new WeakMap<HTMLMediaElement, Entry>()

/**
 * Puts a playing element on the same voice chain the exporter builds, so the
 * preview and the exported file hear one graph. An element can only be attached
 * to WebAudio once, so the source node is kept and the chain is swapped.
 */
export function routeVoice(
  el: HTMLMediaElement,
  fx: VoiceChanger | undefined,
  trackId?: string,
  mix?: TrackMix,
) {
  const on = !!fx && fx.preset !== 'none' && (fx.amount ?? 0) > 0
  // the key carries the track strip too: a change to EQ, compressor or limiter
  // has to rebuild the path the same way a change of voice preset does
  const key = `${on ? `${fx!.preset}:${(fx!.amount ?? 1).toFixed(2)}` : 'none'}|${trackId ?? ''}|${mixKey(mix)}`
  let e = entries.get(el)
  if (!e) {
    let ctx: AudioContext
    try {
      ctx = audioCtx()
    } catch {
      return
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    const src = ctx.createMediaElementSource(el)
    const out = ctx.createGain()
    // the track strip sits between the element and the speakers
    const strip = trackId ? trackChain(trackId, mix) : null
    if (strip) out.connect(strip.input)
    else out.connect(ctx.destination)
    e = { src, out, chain: null, key: '', strip }
    entries.set(el, e)
  }
  // a rebuilt track strip leaves this element on the old one, so re-point it
  const wantStrip = trackId ? trackChain(trackId, mix) : null
  const stripChanged = (wantStrip?.input ?? null) !== (e.strip?.input ?? null)
  if (e.key === key && !stripChanged) return
  if (stripChanged) {
    try {
      e.out.disconnect()
    } catch {
      /* not connected */
    }
    if (wantStrip) e.out.connect(wantStrip.input)
    else {
      const ctx = audioCtx()
      e.out.connect(ctx.destination)
    }
    e.strip = wantStrip ? { input: wantStrip.input } : null
  }
  try {
    e.src.disconnect()
  } catch {
    /* not connected yet */
  }
  if (e.chain) {
    try {
      e.chain.output.disconnect()
    } catch {
      /* already gone */
    }
    e.chain = null
  }
  if (!on) {
    e.src.connect(e.out)
  } else {
    const chain = buildVoiceChanger(audioCtx(), fx)
    if (chain) {
      e.src.connect(chain.input)
      chain.output.connect(e.out)
      e.chain = chain
    } else {
      e.src.connect(e.out)
    }
  }
  e.key = key
}
