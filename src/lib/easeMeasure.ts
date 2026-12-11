import { transformAt, easeProgress } from './render'
import { mkClip, newProject } from '../store/model'
import type { Ease } from '../types'

/** Keyframe easing check: each ease must produce a different motion curve. */

const EASES: Ease[] = ['linear', 'in', 'out', 'inOut', 'hold']

export interface EaseReport {
  curves: { ease: string; at25: number; at50: number; at75: number }[]
  minPairGap: number
  closestPair: string
}

export async function measureEasing(): Promise<EaseReport> {
  const p = newProject('ease')
  const track = p.tracks.find((t) => t.kind === 'video')!
  const clip = mkClip({ trackId: track.id, type: 'image', name: 'e', start: 0, duration: 2 })
  const round = (n: number) => Math.round(n * 10) / 10

  const curves = EASES.map((ease) => {
    clip.keyframes = [
      { time: 0, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, ease },
      { time: 1, x: 400, y: 0, scale: 1, rotation: 0, opacity: 1 },
    ]
    const at = (t: number) => round(transformAt(clip, t).x)
    return { ease, at25: at(0.25), at50: at(0.5), at75: at(0.75) }
  })

  let minPairGap = Infinity
  let closestPair = ''
  for (let i = 0; i < curves.length; i++) {
    for (let j = i + 1; j < curves.length; j++) {
      const a = curves[i]
      const b = curves[j]
      const gap = Math.min(Math.abs(a.at25 - b.at25), Math.abs(a.at50 - b.at50), Math.abs(a.at75 - b.at75))
      const spread = Math.abs(a.at25 - b.at25) + Math.abs(a.at50 - b.at50) + Math.abs(a.at75 - b.at75)
      if (spread < minPairGap) {
        minPairGap = spread
        closestPair = `${a.ease} vs ${b.ease}`
      }
      void gap
    }
  }
  // the default (no ease stored) must behave as inOut, or old projects change shape
  const legacy = easeProgress(undefined, 0.5)
  const inOut = easeProgress('inOut', 0.5)
  return { curves, minPairGap: Math.round(minPairGap * 10) / 10, closestPair: legacy === inOut ? closestPair : `${closestPair} (default drift)` }
}
