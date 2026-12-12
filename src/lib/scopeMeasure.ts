import { parade, peakRow, vectorscope, waveform } from './scopes'

function split(): ImageData {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#000000'
  ctx.fillRect(0, 0, 32, 64)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(32, 0, 32, 64)
  return ctx.getImageData(0, 0, 64, 64)
}

function grey(level = 128): ImageData {
  const c = document.createElement('canvas')
  c.width = 32
  c.height = 32
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = `rgb(${level},${level},${level})`
  ctx.fillRect(0, 0, 32, 32)
  return ctx.getImageData(0, 0, 32, 32)
}

function red(): ImageData {
  const c = document.createElement('canvas')
  c.width = 32
  c.height = 32
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#ff0000'
  ctx.fillRect(0, 0, 32, 32)
  return ctx.getImageData(0, 0, 32, 32)
}

/** ?measure=scopes proves the scopes land where the picture says they should. */
export async function measureScopes() {
  const img = split()
  const wave = waveform(img)
  const left = peakRow(wave, 0, wave.width / 2)
  const right = peakRow(wave, wave.width / 2, wave.width)
  const vec = vectorscope(red())
  // red sits up and to the right of centre in the U/V plane
  let bestI = 0
  for (let i = 0; i < vec.cells.length; i++) if (vec.cells[i] > vec.cells[bestI]) bestI = i
  const vx = bestI % vec.width
  const vy = Math.floor(bestI / vec.width)
  // a single grey level: exactly one row per strip should light up
  const par = parade(grey(128))
  const report = {
    waveform: { leftPeakRow: left, rightPeakRow: right, height: wave.height },
    vectorscope: { x: vx, y: vy, size: vec.width, centre: vec.width / 2 },
    paradePeaks: [0, 1, 2].map((ch) => {
      const w = Math.floor(par.width / 3)
      return peakRow(par, ch * w, (ch + 1) * w)
    }),
  }
  ;(window as unknown as Record<string, unknown>).__scopeReport = report
  // eslint-disable-next-line no-console
  console.log('SCOPES ' + JSON.stringify(report))
  return report
}
