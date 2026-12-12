import { frameAt, gifSource } from './gifPlayback'
import { ElementPool } from './elements'
import { drawFrame, sourceTime } from './render'
import { mkClip, newProject } from '../store/model'
import { frameSize, type MediaAsset, type Project } from '../types'

/**
 * Speed curve check: a curve has to change which part of the source plays at a given
 * timeline time, in the same function the preview and the export both call, and it
 * has to change the rendered picture, not only which chip is lit.
 *
 * The clip is a real animated GIF, so the frame that comes out depends on source time.
 */

const CURVES = ['none', 'rampUp', 'rampDown', 'slowMiddle', 'fastMiddle'] as const
const AMOUNT = 0.5
const DURATION = 1

export interface SpeedCurveReport {
  frames: number
  totalMs: number
  curves: { curve: string; sourceAt: number[]; checksums: number[] }[]
  distinctAtSecond: number
  distinctAtThird: number
  error?: string
}

function checksum(ctx: CanvasRenderingContext2D, w: number, h: number): number {
  const d = ctx.getImageData(Math.round(w * 0.25), Math.round(h * 0.25), Math.round(w * 0.5), Math.round(h * 0.5)).data
  let sum = 0
  for (let i = 0; i < d.length; i += 4) sum = (sum + d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7) % 1000003
  return sum
}

export async function measureSpeedCurve(): Promise<SpeedCurveReport> {
  const empty: SpeedCurveReport = { frames: 0, totalMs: 0, curves: [], distinctAtSecond: 0, distinctAtThird: 0 }
  const res = await fetch('/samples/anim-test.gif')
  if (!res.ok) return { ...empty, error: `fixture ${res.status}` }
  const blob = await res.blob()
  const asset: MediaAsset = {
    id: 'speed-gif',
    name: 'anim-test.gif',
    kind: 'image',
    mime: 'image/gif',
    duration: 5,
    width: 64,
    height: 64,
    thumbnail: null,
    peaks: [],
    blob,
    url: URL.createObjectURL(blob),
    size: blob.size,
  }
  gifSource(asset.id, blob)
  let decoded: ReturnType<typeof gifSource>
  for (let i = 0; i < 80; i++) {
    await new Promise((r) => setTimeout(r, 50))
    const now = gifSource(asset.id, blob)
    if (now && now.ready) {
      decoded = now
      break
    }
  }
  if (!decoded) return { ...empty, error: 'decode produced no frames' }
  void frameAt

  const base = newProject('speed-curve')
  const track = base.tracks.find((t) => t.kind === 'video')!
  const seed = mkClip({ trackId: track.id, type: 'image', name: 'gif', assetId: asset.id, start: 0, duration: DURATION })
  const { w: FW, h: FH } = frameSize({ ...base, clips: [seed] })
  const canvas = document.createElement('canvas')
  canvas.width = FW
  canvas.height = FH
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const pool = new ElementPool(false)
  const scale = 1

  const curves: SpeedCurveReport['curves'] = []
  for (const curve of CURVES) {
    const project: Project = { ...base, clips: [] }
    const clip = mkClip({ trackId: track.id, type: 'image', name: 'gif', assetId: asset.id, start: 0, duration: DURATION })
    clip.speedCurve = curve
    clip.curveAmount = AMOUNT
    project.clips = [clip]
    const assets = { [asset.id]: asset }
    const sourceAt = [0.1, 0.25, 0.5, 0.75, 0.95].map((t) => Math.round(sourceTime(clip, t) * 1000) / 1000)
    const checksums = [0.25, 0.5].map((t) => {
      drawFrame(ctx, project, assets, pool, t, scale)
      return checksum(ctx, FW, FH)
    })
    curves.push({ curve, sourceAt, checksums })
  }
  pool.dispose()
  const distinct = (i: number) => new Set(curves.map((c) => c.checksums[i])).size
  return {
    frames: decoded.frames.length,
    totalMs: decoded.totalMs,
    curves,
    distinctAtSecond: distinct(0),
    distinctAtThird: distinct(1),
  }
}
