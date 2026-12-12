/**
 * Small sound effects, synthesised in the browser and written as WAV.
 *
 * CapCut's Sound FX tab is a licensed library. Nothing here is licensed or
 * downloaded: every sound is arithmetic, so it can be dropped on the timeline
 * and exported like any other audio clip.
 */

const RATE = 44100

function encodeWav(s: Float32Array): Blob {
  const n = s.length
  const buf = new ArrayBuffer(44 + n * 2)
  const v = new DataView(buf)
  const str = (o: number, t: string) => {
    for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i))
  }
  str(0, 'RIFF')
  v.setUint32(4, 36 + n * 2, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, RATE, true)
  v.setUint32(28, RATE * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) {
    const x = Math.max(-1, Math.min(1, s[i]))
    v.setInt16(44 + i * 2, Math.round(x * 0x7fff), true)
  }
  return new Blob([buf], { type: 'audio/wav' })
}

export type SfxId = 'whoosh' | 'impact' | 'riser' | 'click' | 'pop' | 'sparkle'

const LENGTH: Record<SfxId, number> = {
  whoosh: 0.8,
  impact: 0.9,
  riser: 1.4,
  click: 0.18,
  pop: 0.35,
  sparkle: 0.7,
}

/** One effect as a playable file, ready to hand to the asset probe. */
export function makeSfx(id: SfxId): File {
  const dur = LENGTH[id]
  const n = Math.round(dur * RATE)
  const out = new Float32Array(n)
  let seed = 987654321
  const noise = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    return (seed / 0x7fffffff) * 2 - 1
  }
  let lp = 0
  for (let i = 0; i < n; i++) {
    const u = i / n
    const t = i / RATE
    let x = 0
    if (id === 'whoosh') {
      // noise through a low-pass that opens and closes: air moving past
      const cutoff = 0.02 + 0.45 * Math.sin(Math.PI * u)
      lp += (noise() - lp) * cutoff
      x = lp * Math.sin(Math.PI * u) * 1.7
    } else if (id === 'impact') {
      const env = Math.exp(-t * 6)
      x = (Math.sin(2 * Math.PI * 70 * t) * 0.9 + Math.sin(2 * Math.PI * 140 * t) * 0.3) * env + noise() * Math.exp(-t * 40) * 0.4
    } else if (id === 'riser') {
      const f = 180 + 1500 * u * u
      x = Math.sin(2 * Math.PI * f * t) * u * u * 0.55 + noise() * 0.05 * u
    } else if (id === 'click') {
      const env = Math.exp(-t * 120)
      x = noise() * env * 0.7 + Math.sin(2 * Math.PI * 1900 * t) * env * 0.3
    } else if (id === 'pop') {
      const f = 700 * Math.exp(-t * 8) + 180
      x = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 14) * 0.85
    } else {
      for (let k = 0; k < 3; k++) {
        const st = k * 0.13
        if (t >= st) x += Math.sin(2 * Math.PI * (1400 + k * 520) * (t - st)) * Math.exp(-(t - st) * 18) * 0.28
      }
    }
    out[i] = x
  }
  // a 10 ms fade at each end so nothing clicks at the cut
  const fade = Math.min(n, Math.round(0.01 * RATE))
  for (let i = 0; i < fade; i++) {
    out[i] *= i / fade
    out[n - 1 - i] *= i / fade
  }
  return new File([encodeWav(out)], `${id}.wav`, { type: 'audio/wav' })
}

export const SFX_LIST: { id: SfxId; labelKey: string }[] = [
  { id: 'whoosh', labelKey: 'sfx.whoosh' },
  { id: 'impact', labelKey: 'sfx.impact' },
  { id: 'riser', labelKey: 'sfx.riser' },
  { id: 'click', labelKey: 'sfx.click' },
  { id: 'pop', labelKey: 'sfx.pop' },
  { id: 'sparkle', labelKey: 'sfx.sparkle' },
]
