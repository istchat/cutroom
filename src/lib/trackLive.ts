import { audioCtx } from './media'
import { buildTrackChain, type TrackChain } from './trackMix'
import type { TrackMix } from '../types'

/**
 * The live preview side of the track strips. One chain per track, shared by
 * every element playing on it, so the preview hears the same EQ, compressor
 * and limiter the export builds, and the meters read what the track sends out.
 */
type Live = { chain: TrackChain; key: string }

const lives = new Map<string, Live>()
/** track id -> the analyser its meter reads */
export const trackMeters = new Map<string, AnalyserNode>()
// a handle for the meter harness: the analysers are the meters' only source
;(globalThis as Record<string, unknown>).__trackMeters = trackMeters

export function mixKey(mix: TrackMix | undefined): string {
  if (!mix) return 'flat'
  return `${mix.low}|${mix.mid}|${mix.high}|${mix.comp}|${mix.limit ? 1 : 0}`
}

/** The chain for a track, rebuilt only when its strip actually changes. */
export function trackChain(trackId: string, mix: TrackMix | undefined): TrackChain | null {
  const key = mixKey(mix)
  const found = lives.get(trackId)
  if (found && found.key === key) return found.chain
  if (found) {
    try {
      found.chain.output.disconnect()
    } catch {
      /* already gone */
    }
    trackMeters.delete(trackId)
  }
  let ctx: AudioContext
  try {
    ctx = audioCtx()
  } catch {
    return null
  }
  // a context created outside a gesture starts suspended, and a suspended graph
  // silences anything routed into it, so ask it to run as soon as it is used
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  const chain = buildTrackChain(ctx, mix, true)
  chain.output.connect(ctx.destination)
  if (chain.meter) trackMeters.set(trackId, chain.meter)
  lives.set(trackId, { chain, key })
  return chain
}
