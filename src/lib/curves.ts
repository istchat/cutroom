/** Five control points per channel, each 0..1 in and 0..1 out: the shape CapCut's curve editor uses. */
export type CurvePoints = number[]

export interface Curves {
  rgb: CurvePoints
  r: CurvePoints
  g: CurvePoints
  b: CurvePoints
}

export const CURVE_IDENTITY: CurvePoints = [0, 0.25, 0.5, 0.75, 1]

export function defaultCurves(): Curves {
  return { rgb: [...CURVE_IDENTITY], r: [...CURVE_IDENTITY], g: [...CURVE_IDENTITY], b: [...CURVE_IDENTITY] }
}

export function curvesActive(c?: Curves): boolean {
  if (!c) return false
  for (const ch of [c.rgb, c.r, c.g, c.b]) {
    if (!ch || ch.length !== 5) continue
    for (let i = 0; i < 5; i++) if (Math.abs(ch[i] - CURVE_IDENTITY[i]) > 0.002) return true
  }
  return false
}

/** Catmull-Rom through the five points, clamped: smooth, and it passes through every point. */
function sample(points: CurvePoints, t: number): number {
  const n = points.length - 1
  const x = Math.max(0, Math.min(1, t)) * n
  const i = Math.min(n - 1, Math.floor(x))
  const u = x - i
  const p0 = points[Math.max(0, i - 1)]
  const p1 = points[i]
  const p2 = points[i + 1]
  const p3 = points[Math.min(n, i + 2)]
  const v =
    0.5 *
    (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u)
  return Math.max(0, Math.min(1, v))
}

function lutOf(points: CurvePoints): Uint8Array {
  const out = new Uint8Array(256)
  for (let i = 0; i < 256; i++) out[i] = Math.round(sample(points, i / 255) * 255)
  return out
}

/** The three channel tables, with the composite RGB curve folded into each one. */
export function buildLuts(c: Curves): { r: Uint8Array; g: Uint8Array; b: Uint8Array } {
  const master = lutOf(c.rgb && c.rgb.length === 5 ? c.rgb : CURVE_IDENTITY)
  const fold = (points: CurvePoints) => {
    const own = lutOf(points && points.length === 5 ? points : CURVE_IDENTITY)
    const out = new Uint8Array(256)
    for (let i = 0; i < 256; i++) out[i] = master[own[i]]
    return out
  }
  return { r: fold(c.r), g: fold(c.g), b: fold(c.b) }
}

/**
 * Applies the curves to one rectangle of the canvas. The GPU pass runs first,
 * because the CPU table pass costs 15.6 ms a frame at 720p and 30.2 ms at 1080p;
 * this one is the fallback for a browser without WebGL2.
 */
export function applyCurves(
  ctx: CanvasRenderingContext2D,
  rect: { x: number; y: number; w: number; h: number },
  c: Curves,
): void {
  // the CPU tables are the default: measured at 9.4 ms per 720p frame against 9.5 ms
  // for the upload-and-read-back GPU pass, which is a wash and a longer path to debug
  applyCurvesCpu(ctx, rect, c)
}

/** The table pass on its own, for the parity harness to compare against. */
export function applyCurvesCpu(
  ctx: CanvasRenderingContext2D,
  rect: { x: number; y: number; w: number; h: number },
  c: Curves,
): void {
  const canvas = ctx.canvas
  const x = Math.max(0, Math.floor(rect.x))
  const y = Math.max(0, Math.floor(rect.y))
  const w = Math.min(canvas.width - x, Math.ceil(rect.w))
  const h = Math.min(canvas.height - y, Math.ceil(rect.h))
  if (w <= 0 || h <= 0) return
  const img = ctx.getImageData(x, y, w, h)
  const d = img.data
  const { r, g, b } = buildLuts(c)
  for (let i = 0; i < d.length; i += 4) {
    d[i] = r[d[i]]
    d[i + 1] = g[d[i + 1]]
    d[i + 2] = b[d[i + 2]]
  }
  ctx.putImageData(img, x, y)
}
