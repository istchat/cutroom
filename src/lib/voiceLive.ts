import { audioCtx } from './media'
import { buildVoiceChanger } from './voiceFx'
import type { VoiceChanger } from '../types'

type Entry = {
  src: MediaElementAudioSourceNode
  out: GainNode
  chain: { input: AudioNode; output: AudioNode } | null
  key: string
}

const entries = new WeakMap<HTMLMediaElement, Entry>()

/**
 * Puts a playing element on the same voice chain the exporter builds, so the
 * preview and the exported file hear one graph. An element can only be attached
 * to WebAudio once, so the source node is kept and the chain is swapped.
 */
export function routeVoice(el: HTMLMediaElement, fx: VoiceChanger | undefined) {
  const on = !!fx && fx.preset !== 'none' && (fx.amount ?? 0) > 0
  const key = on ? `${fx!.preset}:${(fx!.amount ?? 1).toFixed(2)}` : 'none'
  let e = entries.get(el)
  if (!e) {
    let ctx: AudioContext
    try {
      ctx = audioCtx()
    } catch {
      return
    }
    const src = ctx.createMediaElementSource(el)
    const out = ctx.createGain()
    out.connect(ctx.destination)
    e = { src, out, chain: null, key: '' }
    entries.set(el, e)
  }
  if (e.key === key) return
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
