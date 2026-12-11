/** Lift, gamma and gain colour wheels, applied as three per-channel curves. */

export interface Wheel {
  /** hex colour the wheel pulls toward, '#808080' is neutral */
  color: string
  /** 0 leaves the channel alone */
  strength: number
}

export interface Wheels {
  lift: Wheel
  gamma: Wheel
  gain: Wheel
}

export const NEUTRAL_WHEEL: Wheel = { color: '#808080', strength: 0 }

export const DEFAULT_WHEELS: Wheels = {
  lift: { ...NEUTRAL_WHEEL },
  gamma: { ...NEUTRAL_WHEEL },
  gain: { ...NEUTRAL_WHEEL },
}

export function wheelsActive(w: Wheels | undefined): boolean {
  if (!w) return false
  return (w.lift?.strength || 0) > 0 || (w.gamma?.strength || 0) > 0 || (w.gain?.strength || 0) > 0
}

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

const cache = new Map<string, Uint8ClampedArray[]>()

/** One 256 entry curve per channel, so a whole frame is graded with three lookups. */
export function buildCurves(w: Wheels): Uint8ClampedArray[] {
  const key = `${w.lift.color}${w.lift.strength}|${w.gamma.color}${w.gamma.strength}|${w.gain.color}${w.gain.strength}`
  const hit = cache.get(key)
  if (hit) return hit
  const out: Uint8ClampedArray[] = []
  const lift = rgb(w.lift.color)
  const gamma = rgb(w.gamma.color)
  const gain = rgb(w.gain.color)
  for (let c = 0; c < 3; c++) {
    const curve = new Uint8ClampedArray(256)
    for (let v = 0; v < 256; v++) {
      const x = v / 255
      const shadow = (1 - x) * (1 - x) * (w.lift.strength || 0) * 2
      const mid = 4 * x * (1 - x) * (w.gamma.strength || 0)
      const high = x * x * (w.gain.strength || 0) * 2
      let y = x + (lift[c] - 0.5) * shadow + (gamma[c] - 0.5) * mid + (gain[c] - 0.5) * high
      y = Math.max(0, Math.min(1, y))
      curve[v] = Math.round(y * 255)
    }
    out.push(curve)
  }
  cache.set(key, out)
  return out
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Grades the pixels already drawn inside `rect`, in device pixels. */
export function gradeRect(ctx: CanvasRenderingContext2D, rect: Rect, wheels: Wheels): void {
  if (!wheelsActive(wheels)) return
  const cw = ctx.canvas.width
  const ch = ctx.canvas.height
  const x = Math.max(0, Math.floor(rect.x))
  const y = Math.max(0, Math.floor(rect.y))
  const w = Math.min(cw - x, Math.ceil(rect.w))
  const h = Math.min(ch - y, Math.ceil(rect.h))
  if (w <= 0 || h <= 0) return
  const curves = buildCurves(wheels)
  const data = ctx.getImageData(x, y, w, h)
  const px = data.data
  const cr = curves[0]
  const cg = curves[1]
  const cb = curves[2]
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue
    px[i] = cr[px[i]]
    px[i + 1] = cg[px[i + 1]]
    px[i + 2] = cb[px[i + 2]]
  }
  ctx.putImageData(data, x, y)
}

/** Axis aligned box of a rectangle under the context's current transform. */
export function transformedBox(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): Rect {
  const m = ctx.getTransform()
  const pts = [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ].map(([px, py]) => ({ x: m.a * px + m.c * py + m.e, y: m.b * px + m.d * py + m.f }))
  const xs = pts.map((p) => p.x)
  const ys = pts.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}
