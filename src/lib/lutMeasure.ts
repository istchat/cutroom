import { applyLut, parseCube, type Lut3D } from './lut'

function cubeText(size: number, fn: (r: number, g: number, b: number) => [number, number, number]) {
  const lines: string[] = [`LUT_3D_SIZE ${size}`]
  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        const [R, G, B] = fn(r / (size - 1), g / (size - 1), b / (size - 1))
        lines.push(`${R.toFixed(6)} ${G.toFixed(6)} ${B.toFixed(6)}`)
      }
    }
  }
  return lines.join('\n')
}

function canvasWithGradient() {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  const g = ctx.createLinearGradient(0, 0, 64, 64)
  g.addColorStop(0, '#102040')
  g.addColorStop(0.5, '#c08040')
  g.addColorStop(1, '#f0f0f0')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return { c, ctx }
}

/** ?measure=lut proves a parsed .cube lands on the frame as its table says. */
export async function measureLut() {
  const identity = parseCube(cubeText(17, (r, g, b) => [r, g, b])) as Lut3D
  const invert = parseCube(cubeText(17, (r, g, b) => [1 - r, 1 - g, 1 - b])) as Lut3D
  const before = canvasWithGradient()
  const base = before.ctx.getImageData(0, 0, 64, 64).data
  const maxDiff = (ctx: CanvasRenderingContext2D) => {
    const d = ctx.getImageData(0, 0, 64, 64).data
    let m = 0
    for (let i = 0; i < d.length; i += 4) m = Math.max(m, Math.abs(d[i] - base[i]), Math.abs(d[i + 1] - base[i + 1]), Math.abs(d[i + 2] - base[i + 2]))
    return m
  }
  const id = canvasWithGradient()
  applyLut(id.ctx, { x: 0, y: 0, w: 64, h: 64 }, identity)
  const inv = canvasWithGradient()
  applyLut(inv.ctx, { x: 0, y: 0, w: 64, h: 64 }, invert)
  const invData = inv.ctx.getImageData(0, 0, 64, 64).data
  let invErr = 0
  for (let i = 0; i < invData.length; i += 4) {
    invErr = Math.max(invErr, Math.abs(255 - base[i] - invData[i]), Math.abs(255 - base[i + 1] - invData[i + 1]), Math.abs(255 - base[i + 2] - invData[i + 2]))
  }
  const report = {
    parsed: { identity: identity.size, invert: invert.size },
    identityMaxDiff: maxDiff(id.ctx),
    invertMaxError: invErr,
    rejectsGarbage: parseCube('not a lut') === null,
    rejectsShort: parseCube('LUT_3D_SIZE 4\n0 0 0') === null,
  }
  ;(window as unknown as Record<string, unknown>).__lutReport = report
  // eslint-disable-next-line no-console
  console.log('LUT ' + JSON.stringify(report))
  return report
}
