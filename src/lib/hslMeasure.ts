import { applyHsl, HSL_DEFAULT, type HslSettings } from './hsl'
import { hslGpuAvailable, hslPass } from './hslGl'

/**
 * HSL check: does the shader shift the colour it claims to shift, and what does a
 * frame cost at the sizes he exports?
 *
 * The frame here is drawn by the same 2D pipeline the timeline uses, at 720p,
 * 1080p and 4K. The shader cost is per pixel, so the 4K number is what matters.
 */

function paint(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, w, h)
  g.addColorStop(0, '#c81e1e')
  g.addColorStop(0.25, '#e0a020')
  g.addColorStop(0.5, '#1f9d3a')
  g.addColorStop(0.75, '#1d6fd6')
  g.addColorStop(1, '#8b2fbe')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = `hsl(${(i * 37) % 360} 70% 55%)`
    ctx.fillRect((i * w) / 24, 0, w / 48, h * 0.18)
  }
  return c
}

function hueOf(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  const d = max - min
  if (d < 1e-6) return 0
  let h: number
  if (max === r / 255) h = ((g - b) / 255 / d + (g < b ? 6 : 0)) * 60
  else if (max === g / 255) h = ((b - r) / 255 / d + 2) * 60
  else h = ((r - g) / 255 / d + 4) * 60
  return (h + 360) % 360
}

function patch(w: number, h: number, colour: string): { hue: number; rgb: [number, number, number] } {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.fillStyle = colour
  ctx.fillRect(0, 0, w, h)
  return { ctx, ...sample(ctx, w, h) } as any
}

function sample(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const d = ctx.getImageData(Math.floor(w / 2), Math.floor(h / 2), 1, 1).data
  return { rgb: [d[0], d[1], d[2]] as [number, number, number], hue: hueOf(d[0], d[1], d[2]) }
}

export async function runHslMeasure() {
  const report: any = { gpu: hslGpuAvailable(), timings: {}, correctness: {}, cpu: {} }
  const sizes: [string, number, number][] = [
    ['720p', 1280, 720],
    ['1080p', 1920, 1080],
    ['4k', 3840, 2160],
  ]

  const settings: HslSettings = {
    ...HSL_DEFAULT,
    ranges: { ...HSL_DEFAULT.ranges, red: { h: 100, s: 40, l: 10 } },
  }

  for (const [name, w, h] of sizes) {
    const canvas = paint(w, h)
    const ctx = canvas.getContext('2d')!
    const runs: number[] = []
    for (let i = 0; i < 5; i++) {
      const repaint = paint(w, h)
      const c2 = repaint.getContext('2d')!
      const ms = hslPass(c2, settings)
      if (ms !== null) runs.push(ms)
    }
    runs.sort((a, b) => a - b)
    report.timings[name] = { median: +((runs[2] ?? 0)).toFixed(2), runs: runs.map((r) => +r.toFixed(2)) }
    void ctx
  }

  // correctness: pure red shifted +30 degrees in the red range
  const red = document.createElement('canvas')
  red.width = 64
  red.height = 64
  const rctx = red.getContext('2d')!
  rctx.fillStyle = '#ff0000'
  rctx.fillRect(0, 0, 64, 64)
  const before = sample(rctx, 64, 64)
  hslPass(rctx, { ...HSL_DEFAULT, ranges: { ...HSL_DEFAULT.ranges, red: { h: 100, s: 0, l: 0 } } })
  const after = sample(rctx, 64, 64)
  report.correctness.redHue = { before: +before.hue.toFixed(1), after: +after.hue.toFixed(1), delta: +(after.hue - before.hue).toFixed(1) }

  // a green patch must be untouched by a red-range change
  const green = document.createElement('canvas')
  green.width = 64
  green.height = 64
  const gctx = green.getContext('2d')!
  gctx.fillStyle = '#00c000'
  gctx.fillRect(0, 0, 64, 64)
  const gBefore = sample(gctx, 64, 64)
  hslPass(gctx, { ...HSL_DEFAULT, ranges: { ...HSL_DEFAULT.ranges, red: { h: 100, s: 100, l: 0 } } })
  const gAfter = sample(gctx, 64, 64)
  report.correctness.greenUntouched = { before: gBefore.rgb, after: gAfter.rgb, deltaHue: +(gAfter.hue - gBefore.hue).toFixed(1) }

  // CPU fallback cost at 720p, for the record
  const cpuCanvas = paint(1280, 720)
  const cpuCtx = cpuCanvas.getContext('2d')!
  const cpuMs = applyHsl(cpuCtx, settings)
  report.cpu['720p'] = +cpuMs.toFixed(1)

  ;(window as any).__hslReport = report
  return report
}
