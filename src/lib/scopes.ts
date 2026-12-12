/**
 * Video scopes computed from the frame the preview already draws.
 * - waveform: for each column, how much luma sits at each level
 * - parade: the same, one strip per channel
 * - vectorscope: chroma plotted by hue angle and saturation radius
 */
export interface ScopeData {
  width: number
  height: number
  /** one 0..1 weight per cell, row 0 is the brightest level */
  cells: Float32Array
}

function empty(width: number, height: number): ScopeData {
  return { width, height, cells: new Float32Array(width * height) }
}

/** Rec.709 luma, 0..1. */
export function luma(r: number, g: number, b: number) {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

export function waveform(img: ImageData, width = 256, height = 128): ScopeData {
  const out = empty(width, height)
  const { data, width: w, height: h } = img
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 40000)))
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4
      const l = luma(data[i], data[i + 1], data[i + 2])
      const col = Math.min(width - 1, Math.floor((x / w) * width))
      const row = Math.min(height - 1, Math.floor((1 - l) * (height - 1)))
      out.cells[row * width + col] += 1
    }
  }
  return normalise(out)
}

export function parade(img: ImageData, width = 256, height = 128): ScopeData {
  const out = empty(width, height)
  const { data, width: w, height: h } = img
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 20000)))
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4
      const col = Math.min(width - 1, Math.floor((x / w) * width))
      for (let ch = 0; ch < 3; ch++) {
        const v = data[i + ch] / 255
        const row = Math.min(height - 1, Math.floor((1 - v) * (height - 1)))
        // the three strips sit side by side, a third of the width each
        const stripW = Math.floor(width / 3)
        const cx = Math.min(width - 1, ch * stripW + Math.min(stripW - 1, Math.floor(((x / w) * width) % stripW)))
        out.cells[row * width + cx] += 1
      }
    }
  }
  return normalise(out)
}

export function vectorscope(img: ImageData, size = 160): ScopeData {
  const out = empty(size, size)
  const { data, width: w, height: h } = img
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 30000)))
  const c = size / 2
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4
      const r = data[i] / 255
      const g = data[i + 1] / 255
      const b = data[i + 2] / 255
      const u = -0.1146 * r - 0.3854 * g + 0.5 * b
      const v = 0.5 * r - 0.4542 * g - 0.0458 * b
      const px = Math.round(c + u * size * 1.4)
      const py = Math.round(c - v * size * 1.4)
      if (px < 0 || py < 0 || px >= size || py >= size) continue
      out.cells[py * size + px] += 1
    }
  }
  return normalise(out)
}

function normalise(s: ScopeData): ScopeData {
  let max = 0
  for (let i = 0; i < s.cells.length; i++) if (s.cells[i] > max) max = s.cells[i]
  if (max > 0) for (let i = 0; i < s.cells.length; i++) s.cells[i] /= max
  return s
}

/** Row of the brightest mass, for asserting in the harness. */
export function peakRow(s: ScopeData, from = 0, to = s.width): number {
  let best = 0
  let bestRow = 0
  for (let y = 0; y < s.height; y++) {
    let sum = 0
    for (let x = from; x < to; x++) sum += s.cells[y * s.width + x]
    if (sum > best) { best = sum; bestRow = y }
  }
  return bestRow
}
