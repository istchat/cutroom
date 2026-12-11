/**
 * HSL by colour range, the way CapCut's HSL panel works: eight hue ranges, each
 * with hue, saturation and lightness, plus a master set over all of them.
 *
 * This is a per-pixel pass. It runs on the finished frame of an adjustment clip,
 * which is the only place in the pipeline where the pixels exist as a picture
 * rather than as a chain of CSS filters.
 */

export type HslRangeKey = 'red' | 'orange' | 'yellow' | 'green' | 'cyan' | 'blue' | 'purple' | 'magenta'

export interface HslTriple {
  /** -100..100, shifted by up to 30 degrees */
  h: number
  /** -100..100, 0 leaves saturation alone */
  s: number
  /** -100..100, added to lightness */
  l: number
}

export interface HslSettings {
  master: HslTriple
  ranges: Record<HslRangeKey, HslTriple>
}

export const HSL_RANGES: { key: HslRangeKey; center: number; label: string; swatch: string }[] = [
  { key: 'red', center: 0, label: 'hsl.red', swatch: '#ef4444' },
  { key: 'orange', center: 30, label: 'hsl.orange', swatch: '#f97316' },
  { key: 'yellow', center: 60, label: 'hsl.yellow', swatch: '#eab308' },
  { key: 'green', center: 120, label: 'hsl.green', swatch: '#22c55e' },
  { key: 'cyan', center: 180, label: 'hsl.cyan', swatch: '#06b6d4' },
  { key: 'blue', center: 240, label: 'hsl.blue', swatch: '#3b82f6' },
  { key: 'purple', center: 285, label: 'hsl.purple', swatch: '#8b5cf6' },
  { key: 'magenta', center: 320, label: 'hsl.magenta', swatch: '#ec4899' },
]

const ZERO: HslTriple = { h: 0, s: 0, l: 0 }

export const HSL_DEFAULT: HslSettings = {
  master: { ...ZERO },
  ranges: HSL_RANGES.reduce((acc, r) => {
    acc[r.key] = { ...ZERO }
    return acc
  }, {} as Record<HslRangeKey, HslTriple>),
}

export function hslOf(clip: { hsl?: HslSettings }): HslSettings {
  const raw = clip.hsl
  if (!raw) return HSL_DEFAULT
  return {
    master: { ...ZERO, ...(raw.master || {}) },
    ranges: HSL_RANGES.reduce((acc, r) => {
      acc[r.key] = { ...ZERO, ...((raw.ranges && raw.ranges[r.key]) || {}) }
      return acc
    }, {} as Record<HslRangeKey, HslTriple>),
  }
}

export function hslActive(hsl: HslSettings | undefined): boolean {
  if (!hsl) return false
  const all = [hsl.master, ...HSL_RANGES.map((r) => hsl.ranges[r.key])]
  return all.some((t) => t && (t.h !== 0 || t.s !== 0 || t.l !== 0))
}

/**
 * Weight per range for every degree of hue. A range owns the 60 degrees around
 * its centre and fades to nothing by the time it reaches its neighbour, so a
 * colour between two ranges gets a share of both instead of a hard seam.
 */
const WEIGHTS: Float32Array[] = (() => {
  const table: Float32Array[] = []
  for (const range of HSL_RANGES) {
    const w = new Float32Array(360)
    for (let h = 0; h < 360; h++) {
      let d = Math.abs(h - range.center)
      if (d > 180) d = 360 - d
      w[h] = d <= 30 ? 1 : d >= 60 ? 0 : (60 - d) / 30
    }
    table.push(w)
  }
  return table
})()

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function hueToRgb(p: number, q: number, t: number) {
  let x = t
  if (x < 0) x += 1
  if (x > 1) x -= 1
  if (x < 1 / 6) return p + (q - p) * 6 * x
  if (x < 1 / 2) return q
  if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6
  return p
}

/** Applies the HSL settings to a whole canvas in place. Returns milliseconds spent. */
export function applyHsl(ctx: CanvasRenderingContext2D, hsl: HslSettings): number {
  const started = performance.now()
  const { width: w, height: h } = ctx.canvas
  if (!w || !h || !hslActive(hsl)) return 0
  const image = ctx.getImageData(0, 0, w, h)
  const data = image.data

  const masterH = (hsl.master.h / 100) * 30
  const masterS = 1 + hsl.master.s / 100
  const masterL = hsl.master.l / 200

  const rangeH = new Float32Array(8)
  const rangeS = new Float32Array(8)
  const rangeL = new Float32Array(8)
  HSL_RANGES.forEach((r, i) => {
    const t = hsl.ranges[r.key] || ZERO
    rangeH[i] = (t.h / 100) * 30
    rangeS[i] = t.s / 100
    rangeL[i] = t.l / 200
  })

  for (let p = 0; p < data.length; p += 4) {
    const r0 = data[p] / 255
    const g0 = data[p + 1] / 255
    const b0 = data[p + 2] / 255
    const max = r0 > g0 ? (r0 > b0 ? r0 : b0) : g0 > b0 ? g0 : b0
    const min = r0 < g0 ? (r0 < b0 ? r0 : b0) : g0 < b0 ? g0 : b0
    let l = (max + min) / 2
    const d = max - min
    if (d < 0.0001) continue
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    let hue: number
    if (max === r0) hue = ((g0 - b0) / d + (g0 < b0 ? 6 : 0)) * 60
    else if (max === g0) hue = ((b0 - r0) / d + 2) * 60
    else hue = ((r0 - g0) / d + 4) * 60

    const deg = ((hue % 360) + 360) % 360
    const degIdx = deg | 0

    let dh = 0
    let ds = 0
    let dl = 0
    for (let i = 0; i < 8; i++) {
      const weight = WEIGHTS[i][degIdx]
      if (!weight) continue
      dh += rangeH[i] * weight
      ds += rangeS[i] * weight
      dl += rangeL[i] * weight
    }

    let nh = (deg + dh + masterH) % 360
    if (nh < 0) nh += 360
    let ns = clamp01(s * (1 + ds) * masterS)
    let nl = clamp01(l + dl + masterL)

    // back to RGB
    const q = nl < 0.5 ? nl * (1 + ns) : nl + ns - nl * ns
    const pp = 2 * nl - q
    const hk = nh / 360
    data[p] = Math.round(clamp01(hueToRgb(pp, q, hk + 1 / 3)) * 255)
    data[p + 1] = Math.round(clamp01(hueToRgb(pp, q, hk)) * 255)
    data[p + 2] = Math.round(clamp01(hueToRgb(pp, q, hk - 1 / 3)) * 255)
  }

  ctx.putImageData(image, 0, 0)
  return performance.now() - started
}
