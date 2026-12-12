import { frameLayout } from './render'
import type { Clip, Project } from '../types'

/** Which clip sits under a point in the frame, top-most first. Uses the box the
    renderer actually drew for that frame, rotated box included. */
export function clipAtPoint(project: Project, x: number, y: number): Clip | null {
  const order = [...project.tracks].reverse()
  const byId = new Map(project.clips.map((c) => [c.id, c]))
  // the renderer paints the reversed track order in sequence, so the last match wins
  let found: Clip | null = null
  for (const track of order) {
    if (track.hidden || track.kind === 'audio') continue
    for (const clip of project.clips) {
      if (clip.trackId !== track.id) continue
      const box = frameLayout.get(clip.id)
      if (!box) continue
      const rad = (-box.rot * Math.PI) / 180
      const dx = x - box.cx
      const dy = y - box.cy
      const lx = dx * Math.cos(rad) - dy * Math.sin(rad)
      const ly = dx * Math.sin(rad) + dy * Math.cos(rad)
      if (Math.abs(lx) <= box.w / 2 && Math.abs(ly) <= box.h / 2) found = byId.get(clip.id) || null
    }
  }
  return found
}
