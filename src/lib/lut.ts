/**
 * 3D LUTs from .cube files. Adobe's format: a size, then size^3 lines of
 * "r g b", red changing fastest. Values are 0..1 floats.
 */
export interface StoredLut {
  name: string
  size: number
  data: number[]
  amount: number
}

export function toLut3D(s: StoredLut): Lut3D {
  return { size: s.size, data: Float32Array.from(s.data) }
}

export interface Lut3D {
  size: number
  /** r,g,b triples in the file's own order */
  data: Float32Array
  title?: string
}

export function parseCube(text: string): Lut3D | null {
  let size = 0
  let title: string | undefined
  const values: number[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    if (line.startsWith('TITLE')) {
      title = line.replace(/^TITLE\s*/i, '').replace(/^"|"$/g, '')
      continue
    }
    if (line.startsWith('LUT_3D_SIZE')) {
      size = parseInt(line.split(/\s+/)[1], 10)
      continue
    }
    if (/^[A-Z_]/i.test(line)) continue // DOMAIN_MIN and friends
    const parts = line.split(/\s+/).map(Number)
    if (parts.length >= 3 && parts.every((n) => Number.isFinite(n))) values.push(parts[0], parts[1], parts[2])
  }
  if (!size || values.length < size * size * size * 3) return null
  return { size, data: new Float32Array(values.slice(0, size * size * size * 3)), title }
}

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n)

/** Trilinear lookup, so a LUT does not band the way nearest-neighbour would. */
export function sampleLut(lut: Lut3D, r: number, g: number, b: number): [number, number, number] {
  const n = lut.size
  const max = n - 1
  const x = clamp01(r) * max
  const y = clamp01(g) * max
  const z = clamp01(b) * max
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const z0 = Math.floor(z)
  const x1 = Math.min(max, x0 + 1)
  const y1 = Math.min(max, y0 + 1)
  const z1 = Math.min(max, z0 + 1)
  const fx = x - x0
  const fy = y - y0
  const fz = z - z0
  const at = (ix: number, iy: number, iz: number, ch: number) => lut.data[((iz * n + iy) * n + ix) * 3 + ch]
  const out: [number, number, number] = [0, 0, 0]
  for (let ch = 0; ch < 3; ch++) {
    const c00 = at(x0, y0, z0, ch) * (1 - fx) + at(x1, y0, z0, ch) * fx
    const c10 = at(x0, y1, z0, ch) * (1 - fx) + at(x1, y1, z0, ch) * fx
    const c01 = at(x0, y0, z1, ch) * (1 - fx) + at(x1, y0, z1, ch) * fx
    const c11 = at(x0, y1, z1, ch) * (1 - fx) + at(x1, y1, z1, ch) * fx
    const c0 = c00 * (1 - fy) + c10 * fy
    const c1 = c01 * (1 - fy) + c11 * fy
    out[ch] = c0 * (1 - fz) + c1 * fz
  }
  return out
}

/** Applies the LUT to a rectangle of a canvas, in place. */
export function applyLut(ctx: CanvasRenderingContext2D, rect: { x: number; y: number; w: number; h: number }, lut: Lut3D, amount = 1) {
  const x = Math.max(0, Math.floor(rect.x))
  const y = Math.max(0, Math.floor(rect.y))
  const w = Math.min(ctx.canvas.width - x, Math.ceil(rect.w))
  const h = Math.min(ctx.canvas.height - y, Math.ceil(rect.h))
  if (w <= 0 || h <= 0) return
  const img = ctx.getImageData(x, y, w, h)
  const d = img.data
  const a = clamp01(amount)
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b] = sampleLut(lut, d[i] / 255, d[i + 1] / 255, d[i + 2] / 255)
    d[i] = Math.round((d[i] / 255) * (1 - a) * 255 + r * a * 255)
    d[i + 1] = Math.round((d[i + 1] / 255) * (1 - a) * 255 + g * a * 255)
    d[i + 2] = Math.round((d[i + 2] / 255) * (1 - a) * 255 + b * a * 255)
  }
  ctx.putImageData(img, x, y)
}
