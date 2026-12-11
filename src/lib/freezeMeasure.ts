import { useEditor } from '../store'
import { mkClip, newProject } from '../store/model'
import { ElementPool } from './elements'
import { drawFrame, prepareFrame, warmImages } from './render'
import { seekElement } from './elements'
import { captureFrame, frameChecksum } from './freeze'
import { frameSize, type MediaAsset } from '../types'

/** Freeze check: the new clip's pixels must equal the frame it was frozen from. */

function photo(): MediaAsset {
  const c = document.createElement('canvas')
  c.width = 320
  c.height = 180
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 320, 180)
  g.addColorStop(0, '#173a5e')
  g.addColorStop(0.5, '#e0a34a')
  g.addColorStop(1, '#241a2e')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 320, 180)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(50, 30, 70, 70)
  ctx.fillStyle = '#101010'
  ctx.fillRect(190, 90, 90, 60)
  const url = c.toDataURL('image/png')
  return { id: 'fz', name: 'fz', kind: 'image', mime: 'image/png', duration: 5, width: 320, height: 180, thumbnail: url, peaks: [], blob: new Blob(), url, size: 0 }
}

export interface FreezeReport {
  referenceChecksum: number
  frozenChecksum: number
  identical: boolean
  clip: { type: string; start: number; duration: number; track: string } | null
  sourceEnd: number
  projectDuration: number
}

export async function measureFreeze(): Promise<FreezeReport> {
  const asset = photo()
  const p = newProject('freeze')
  const track = p.tracks.find((t) => t.kind === 'video')!
  const clip = mkClip({ trackId: track.id, type: 'image', name: 'fz', assetId: 'fz', start: 0, duration: 3 })
  p.clips = [clip]

  const { w, h } = frameSize(p)
  const ref = document.createElement('canvas')
  ref.width = w
  ref.height = h
  const refCtx = ref.getContext('2d', { willReadFrequently: true })!
  const pool = new ElementPool(false)
  await warmImages(p, { fz: asset }, pool, 1.2)
  await prepareFrame(p, { fz: asset }, pool, 1.2, seekElement)
  drawFrame(refCtx, p, { fz: asset }, pool, 1.2, 1)
  const referenceChecksum = frameChecksum(refCtx, w, h)

  const st = useEditor.getState()
  st.setProject(p, { fz: asset })
  st.setTime(1.2)
  const id = await useEditor.getState().freezeFrame(1.2)
  const after = useEditor.getState()
  const made = id ? after.project.clips.find((c) => c.id === id) : null
  const madeAsset = made?.assetId ? after.assets[made.assetId] : undefined

  let frozenChecksum = 0
  if (madeAsset) {
    const img = new Image()
    await new Promise<void>((res) => { img.onload = () => res(); img.onerror = () => res(); img.src = madeAsset.url })
    const c2 = document.createElement('canvas')
    c2.width = w
    c2.height = h
    const ctx2 = c2.getContext('2d', { willReadFrequently: true })!
    ctx2.drawImage(img, 0, 0, w, h)
    frozenChecksum = frameChecksum(ctx2, w, h)
  }

  return {
    referenceChecksum,
    frozenChecksum,
    identical: referenceChecksum === frozenChecksum,
    clip: made ? { type: made.type, start: Math.round(made.start * 100) / 100, duration: made.duration, track: made.trackId === track.id ? 'same track' : 'other' } : null,
    sourceEnd: Math.round((clip.start + clip.duration) * 100) / 100,
    projectDuration: Math.round(after.project.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0) * 100) / 100,
  }
}
