import { exportGif } from './gifExport'
import { defaultText, mkClip, newProject } from '../store/model'
import { frameSize } from '../types'

/** GIF export check: the file we write must decode back to the frames we drew. */

export interface GifExportReport {
  bytes: number
  frames: number
  decodedFrames: number
  width: number
  height: number
  samplePixels: { frame: number; expected: number[]; decoded: number[] }[]
  matches: boolean
  error?: string
}

export async function measureGifExport(): Promise<GifExportReport> {
  const empty: GifExportReport = { bytes: 0, frames: 0, decodedFrames: 0, width: 0, height: 0, samplePixels: [], matches: false }
  try {
    // a text clip sliding across the frame: real motion, so a wrong LZW or palette shows up
    const p = newProject('gif-export')
    p.aspect = '1:1'
    p.background = { ...p.background, type: 'color', color: '#101820' }
    const track = p.tracks.find((t) => t.kind === 'text')!
    const clip = mkClip({ trackId: track.id, type: 'text', name: 'move', start: 0, duration: 1 })
    clip.text = { ...defaultText(), content: 'GIF', fontSize: 200, color: '#ffcc00', fontWeight: 900 }
    clip.keyframes = [
      { time: 0, x: -300, y: 0, scale: 1, rotation: 0, opacity: 1 },
      { time: 1, x: 300, y: 0, scale: 1, rotation: 0, opacity: 1 },
    ]
    p.clips = [clip]

    const out = await exportGif(p, {}, { fps: 6, width: 120, maxSeconds: 1 })
    const Decoder: any = (globalThis as any).ImageDecoder
    const decoder = new Decoder({ data: await out.blob.arrayBuffer(), type: 'image/gif' })
    await decoder.tracks.ready
    const count = decoder.tracks.selectedTrack?.frameCount || 0

    // find the yellow text in a decoded frame: how many warm pixels, and where they sit
    const scan = async (index: number) => {
      const { image } = await decoder.decode({ frameIndex: index })
      const c = document.createElement('canvas')
      c.width = out.width
      c.height = out.height
      const ctx = c.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(image, 0, 0)
      if (image.close) image.close()
      const d = ctx.getImageData(0, 0, out.width, out.height).data
      let count = 0
      let sumX = 0
      for (let y = 0; y < out.height; y++) {
        for (let x = 0; x < out.width; x++) {
          const i = (y * out.width + x) * 4
          if (d[i] > 150 && d[i + 1] > 110 && d[i + 2] < 110) {
            count++
            sumX += x
          }
        }
      }
      return { count, centroidX: count ? Math.round(sumX / count) : 0 }
    }

    const first = await scan(0)
    const last = await scan(Math.max(0, count - 1))
    const samplePixels: GifExportReport['samplePixels'] = [
      { frame: 0, expected: [255, 204, 0], decoded: [first.count, first.centroidX, 0] },
      { frame: count - 1, expected: [255, 204, 0], decoded: [last.count, last.centroidX, 0] },
    ]
    return {
      bytes: out.blob.size,
      frames: out.frames,
      decodedFrames: count,
      width: out.width,
      height: out.height,
      samplePixels,
      matches: count === out.frames && first.count > 20 && last.count > 20 && last.centroidX > first.centroidX,
    }
  } catch (e: any) {
    return { ...empty, error: String(e?.message || e) }
  }
}
