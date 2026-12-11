/**
 * Pitch preserving speed change (WSOLA). A plain playbackRate change shifts the
 * pitch with the speed, which is the chipmunk effect; this keeps the voice at its
 * own pitch while the clip plays faster or slower.
 */

const WIN = 2048
const HOP = 512
const SEARCH = 256

function mono(buffer: AudioBuffer): Float32Array {
  const n = buffer.length
  const out = new Float32Array(n)
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c)
    for (let i = 0; i < n; i++) out[i] += d[i] / buffer.numberOfChannels
  }
  return out
}

function bestOffset(src: Float32Array, target: number, natural: number, limit: number, reach = SEARCH): number {
  let best = natural
  let bestScore = -Infinity
  const lo = Math.max(0, natural - reach)
  const hi = Math.min(limit - WIN, natural + reach)
  for (let cand = lo; cand <= hi; cand += 8) {
    let score = 0
    for (let i = 0; i < WIN; i += 16) score += src[cand + i] * src[target + i]
    if (score > bestScore) {
      bestScore = score
      best = cand
    }
  }
  return best
}

/** Stretches src[from..to] to `seconds` of audio with the pitch left alone. */
export function timeStretch(buffer: AudioBuffer, from: number, to: number, seconds: number): AudioBuffer {
  const rate = buffer.sampleRate
  const src = mono(buffer)
  const a = Math.max(0, Math.floor(from * rate))
  const b = Math.min(src.length, Math.floor(to * rate))
  const span = Math.max(WIN, b - a)
  const outLen = Math.max(WIN, Math.round(seconds * rate))
  const Ctor0: typeof AudioBuffer = (window as any).AudioBuffer
  // a stretch that is really a copy must not go through the overlap-add at all,
  // otherwise the segment search adds jitter that reads as a pitch shift
  if (Math.abs(outLen - span) <= WIN) {
    const same = new Ctor0({ length: Math.min(span, outLen), sampleRate: rate, numberOfChannels: 1 })
    const d = same.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = src[a + i] || 0
    return same
  }
  const out = new Float32Array(outLen + WIN)
  const wsum = new Float32Array(outLen + WIN)
  const win = new Float32Array(WIN)
  for (let i = 0; i < WIN; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WIN - 1))
  const ratio = outLen / span
  const search = Math.max(32, Math.min(SEARCH, Math.round(Math.abs(ratio - 1) * span)))
  let pos = 0
  let outPos = 0
  let prev = a
  while (outPos < outLen) {
    const natural = Math.min(a + Math.round(pos), b - WIN)
    const start = bestOffset(src, Math.max(a, prev), Math.max(a, natural), b, search)
    for (let i = 0; i < WIN; i++) {
      const o = outPos + i
      if (o < out.length) {
        out[o] += src[Math.min(src.length - 1, start + i)] * win[i]
        wsum[o] += win[i]
      }
    }
    prev = start
    pos += HOP / ratio
    outPos += HOP
  }
  const Ctor: typeof AudioBuffer = (window as any).AudioBuffer
  const result = new Ctor({ length: outLen, sampleRate: rate, numberOfChannels: 1 })
  const dest = result.getChannelData(0)
  // divide by the summed window: without this the overlap-add leaves a ripple at the
  // hop rate, which is heard as a wobble and measured as a pitch shift
  for (let i = 0; i < outLen; i++) dest[i] = Math.max(-1, Math.min(1, out[i] / Math.max(0.15, wsum[i])))
  return result
}
