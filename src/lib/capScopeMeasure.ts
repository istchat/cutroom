import { useEditor } from '../store'
import { mkClip, newProject } from '../store/model'
import { defaultCurves, type Curves } from './curves'
import type { MediaAsset } from '../types'

/**
 * ?measure=capscope leaves a project in the store where the only graded clip
 * sits at the end of the timeline. The editor's preview should then stay at its
 * full working size on the ungraded part and drop only where the curve shows.
 */

function photo(id: string, a: string, b: string): MediaAsset {
  const c = document.createElement('canvas')
  c.width = 320
  c.height = 180
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 320, 180)
  g.addColorStop(0, a)
  g.addColorStop(1, b)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 320, 180)
  const url = c.toDataURL('image/png')
  return { id, name: id, kind: 'image', mime: 'image/png', duration: 5, width: 320, height: 180, thumbnail: url, peaks: [], blob: new Blob(), url, size: 0 }
}

function sCurve(): Curves {
  const c = defaultCurves()
  c.rgb = [0, 0.14, 0.5, 0.86, 1]
  return c
}

export async function measureCapScope() {
  const project = newProject('capscope')
  const video = project.tracks.find((t) => t.kind === 'video')!
  const overlay = project.tracks.find((t) => t.kind === 'overlay')!
  const plain = mkClip({ trackId: video.id, type: 'image', name: 'plain', assetId: 'pl', start: 0, duration: 4 })
  const graded = mkClip({ trackId: overlay.id, type: 'image', name: 'graded', assetId: 'gr', start: 2.5, duration: 1.5 })
  graded.curves = sCurve()
  project.clips = [plain, graded]
  useEditor.getState().setProject(project, { pl: photo('pl', '#173a5e', '#e0a34a'), gr: photo('gr', '#2a1a2e', '#22c55e') })
  const report = {
    plain: { start: plain.start, end: plain.start + plain.duration, curves: false },
    graded: { start: graded.start, end: graded.start + graded.duration, curves: true },
    checkAt: { ungraded: 1, graded: 3 },
  }
  ;(window as unknown as Record<string, unknown>).__capScopeReport = report
  // eslint-disable-next-line no-console
  console.log('CAP_SCOPE ' + JSON.stringify(report))
  return report
}
