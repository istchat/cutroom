import { useEditor } from '../store'
import { mkClip, newProject } from '../store/model'
import type { MediaAsset } from '../types'

/** Overlap check: two clips on top of each other, so the phone's tool sheet can be
    tested on the case where "the clip under the playhead" is ambiguous. */

function photo(id: string, name: string, a: string, b: string): MediaAsset {
  const c = document.createElement('canvas')
  c.width = 320
  c.height = 180
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 320, 180)
  g.addColorStop(0, a)
  g.addColorStop(1, b)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 320, 180)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(40, 40, 70, 70)
  const url = c.toDataURL('image/png')
  return { id, name, kind: 'image', mime: 'image/png', duration: 5, width: 320, height: 180, thumbnail: url, peaks: [], blob: new Blob(), url, size: 0 }
}

export interface TracksReport {
  clips: { name: string; start: number; duration: number; track: string }[]
  tracks: { id: string; kind: string }[]
  overlapFrom: number
  overlapTo: number
}

export async function measureTracks(): Promise<TracksReport> {
  const project = newProject('overlap')
  const video = project.tracks.find((t) => t.kind === 'video')!
  const overlay = project.tracks.find((t) => t.kind === 'overlay')!
  const lower = mkClip({ trackId: video.id, type: 'video', name: 'lower', assetId: 'lo', start: 0, duration: 4 })
  const upper = mkClip({ trackId: overlay.id, type: 'video', name: 'upper', assetId: 'up', start: 1, duration: 2 })
  project.clips = [lower, upper]
  useEditor.getState().setProject(project, {
    lo: photo('lo', 'lower', '#173a5e', '#e0a34a'),
    up: photo('up', 'upper', '#2a1a2e', '#22c55e'),
  })
  const report: TracksReport = {
    clips: project.clips.map((c) => ({ name: c.name, start: c.start, duration: c.duration, track: c.trackId })),
    tracks: project.tracks.map((t) => ({ id: t.id, kind: t.kind })),
    overlapFrom: Math.max(lower.start, upper.start),
    overlapTo: Math.min(lower.start + lower.duration, upper.start + upper.duration),
  }
  ;(window as unknown as Record<string, unknown>).__tracksReport = report
  // eslint-disable-next-line no-console
  console.log('TRACKS_REPORT ' + JSON.stringify(report))
  return report
}
