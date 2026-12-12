import { loadProject, saveProject } from './db'
import { transformAt } from './render'
import { filtersAt, valueAt } from './animate'
import { ElementPool } from './elements'
import { warmImages } from './render'
import { drawFrame, sourceTime } from './render'
import type { MediaAsset } from '../types'
import { mkClip, newProject } from '../store/model'
import type { Clip, Project } from '../types'

/**
 * ?measure=kfcompat proves the property-animation change did not disturb stored
 * projects: a project written in the old shape (transform keyframes only, no
 * anim map) must load and animate exactly as before.
 */

function oldShapeProject(): Project {
  const p = newProject('compat')
  const track = p.tracks.find((t) => t.kind === 'video')!
  const clip = mkClip({ trackId: track.id, type: 'image', name: 'old', assetId: 'old', start: 1, duration: 4 })
  // the shape a project saved before today would have: no anim field at all
  delete (clip as Partial<Clip>).anim
  clip.transform = { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }
  clip.keyframes = [
    { time: 0, x: -100, y: 0, scale: 1, rotation: 0, opacity: 1, ease: 'linear' },
    { time: 2, x: 100, y: 0, scale: 2, rotation: 0, opacity: 0.5, ease: 'linear' },
    { time: 4, x: 0, y: 0, scale: 1, rotation: 90, opacity: 1, ease: 'linear' },
  ]
  clip.filters = { ...clip.filters, brightness: 1.3, contrast: 1.1 }
  p.clips = [clip]
  return p
}

export async function measureKfCompat() {
  try {
    return await run()
  } catch (e: any) {
    const report = {
      ok: false, error: String(e && e.message ? e.message : e) }
    ;(window as unknown as Record<string, unknown>).__kfCompatReport = report
    // eslint-disable-next-line no-console
    console.log('KF_COMPAT ' + JSON.stringify(report))
    return report
  }
}

async function run() {
  const id = 'proj-compat-fixture'
  const old = oldShapeProject()
  old.id = id
  await saveProject(old, {}, null)
  const loaded = await loadProject(id)
  if (!loaded) return { ok: false, reason: 'fixture did not load' }
  const c = loaded.project.clips[0]
  // sample the clip's own timeline: start 1, so local time is t - 1
  const sample = (t: number) => {
    const tr = transformAt(c, t)
    return { t, x: +tr.x.toFixed(2), scale: +tr.scale.toFixed(2), opacity: +tr.opacity.toFixed(2), rotation: +tr.rotation.toFixed(1) }
  }
  const samples = [1, 1.5, 2, 3, 4, 5].map(sample)
  const expected = [
    { t: 1, x: -100, scale: 1, opacity: 1, rotation: 0 },
    { t: 1.5, x: -50, scale: 1.25, opacity: 0.88, rotation: 0 },
    { t: 2, x: 0, scale: 1.5, opacity: 0.75, rotation: 0 },
    { t: 3, x: 100, scale: 2, opacity: 0.5, rotation: 0 },
    { t: 4, x: 50, scale: 1.5, opacity: 0.75, rotation: 45 },
    { t: 5, x: 0, scale: 1, opacity: 1, rotation: 90 },
  ]
  const drift = samples.map((s, i) => ({
    t: s.t,
    dx: +(s.x - expected[i].x).toFixed(2),
    ds: +(s.scale - expected[i].scale).toFixed(3),
    do: +(s.opacity - expected[i].opacity).toFixed(2),
  }))
  const animField = (c as Clip).anim
  const filters = filtersAt(c, 2)
  const filtersUntouched = filters.brightness === c.filters.brightness && filters.contrast === c.filters.contrast

  // a new-shape clip: two keyframes on brightness, linear, sampled across the move
  const fresh = mkClip({ trackId: c.trackId, type: 'image', name: 'new', assetId: 'new', start: 0, duration: 2 })
  fresh.filters = { ...fresh.filters, brightness: 1 }
  fresh.anim = {
    'filters.brightness': [
      { time: 0, value: 1, ease: 'linear' },
      { time: 2, value: 2, ease: 'linear' },
    ],
  }
  const ramp = [0, 0.5, 1, 1.5, 2].map((t) => +valueAt(fresh, 'filters.brightness', t, 1).toFixed(3))
  const withCurve: Clip = JSON.parse(JSON.stringify(fresh))
  withCurve.anim!['filters.brightness'][0].c1 = [0.42, 0]
  withCurve.anim!['filters.brightness'][0].c2 = [0.58, 1]
  const eased = [0, 0.5, 1, 1.5, 2].map((t) => +valueAt(withCurve, 'filters.brightness', t, 1).toFixed(3))

  // the render path itself: one clip whose brightness is animated, drawn at three times
  const photo = (() => {
    const cv = document.createElement('canvas')
    cv.width = 160
    cv.height = 90
    const cx = cv.getContext('2d')!
    cx.fillStyle = '#3366aa'
    cx.fillRect(0, 0, 160, 90)
    const url = cv.toDataURL('image/png')
    return { id: 'kfphoto', name: 'kfphoto', kind: 'image', mime: 'image/png', duration: 5, width: 160, height: 90, thumbnail: url, peaks: [], blob: new Blob(), url, size: 0 } as MediaAsset
  })()
  const litProject = newProject('lit')
  const litTrack = litProject.tracks.find((t) => t.kind === 'video')!
  const lit = mkClip({ trackId: litTrack.id, type: 'image', name: 'lit', assetId: 'kfphoto', start: 0, duration: 2 })
  lit.filters = { ...lit.filters, brightness: 1 }
  lit.anim = { 'filters.brightness': [{ time: 0, value: 1, ease: 'linear' }, { time: 2, value: 2.2, ease: 'linear' }] }
  litProject.clips = [lit]
  const renderProject: Project = litProject
  const canvas = document.createElement('canvas')
  canvas.width = 320
  canvas.height = 180
  const rctx = canvas.getContext('2d')!
  const pool = new ElementPool(false)
  await warmImages(renderProject, { kfphoto: photo }, pool, 0)
  const meanAt = async (t: number) => {
    await drawFrame(rctx, renderProject, { kfphoto: photo }, pool, t, 320 / 1920)
    const d = rctx.getImageData(0, 0, canvas.width, canvas.height).data
    let sum = 0
    let n = 0
    for (let i = 0; i < d.length; i += 400) { sum += (d[i] + d[i + 1] + d[i + 2]) / 3; n++ }
    return Math.round(sum / n)
  }
  const brightness = { at0: await meanAt(0), at1: await meanAt(1), at2: await meanAt(1.99) }

  // masks and crop through the same draw path
  const masked = mkClip({ trackId: litTrack.id, type: 'image', name: 'masked', assetId: 'kfphoto', start: 0, duration: 2 })
  masked.mask = { ...masked.mask, shape: 'circle', width: 0.5, height: 0.7, x: -0.5, y: 0 }
  masked.anim = {
    'mask.x': [{ time: 0, value: -0.5, ease: 'linear' }, { time: 2, value: 0.5, ease: 'linear' }],
  }
  const cropped = mkClip({ trackId: litTrack.id, type: 'image', name: 'cropped', assetId: 'kfphoto', start: 0, duration: 2 })
  cropped.crop = { top: 0, right: 0, bottom: 0, left: 0 }
  cropped.anim = {
    'crop.left': [{ time: 0, value: 0, ease: 'linear' }, { time: 2, value: 50, ease: 'linear' }],
  }
  const drawAt = async (clip: Clip, t: number) => {
    const p2 = newProject('propanim')
    const tr = p2.tracks.find((x) => x.kind === 'video')!
    const c2 = { ...clip, trackId: tr.id }
    p2.clips = [c2]
    const pool2 = new ElementPool(false)
    await warmImages(p2, { kfphoto: photo }, pool2, 0)
    drawFrame(rctx, p2, { kfphoto: photo }, pool2, t, 320 / 1920)
    const at = (x: number, y: number) => {
      const d = rctx.getImageData(x, y, 1, 1).data
      return [d[0], d[1], d[2]]
    }
    return { left: at(80, 90), right: at(240, 90), mid: at(160, 90) }
  }
  const mask = { at0: await drawAt(masked, 0), at2: await drawAt(masked, 1.99) }
  const crop = { at0: await drawAt(cropped, 0), at2: await drawAt(cropped, 1.99) }

  // an animated speed: the source offset is the integral of the curve
  const sped = mkClip({ trackId: litTrack.id, type: 'video', name: 'sped', assetId: 'kfphoto', start: 1, duration: 2 })
  sped.inPoint = 0
  sped.speed = 1
  sped.anim = { speed: [{ time: 0, value: 0.5, ease: 'linear' }, { time: 2, value: 2, ease: 'linear' }] }
  const flat = { ...sped, anim: undefined as any, speed: 1 }
  const at = (c: Clip, t: number) => Math.round(sourceTime(c, t) * 1000) / 1000
  // speed ramps 0.5 -> 2 over 2s, so at local t the integral is 0.5t + 0.375t^2
  const speedSamples = [0, 0.5, 1, 1.5, 2].map((l) => ({
    local: l,
    animated: at(sped, 1 + l),
    constant: at(flat as Clip, 1 + l),
    integral: Math.round((0.5 * l + 0.375 * l * l) * 1000) / 1000,
  }))

  const report = {
    brightness,
    speedSamples,
    mask,
    crop,
    ok: drift.every((d) => Math.abs(d.dx) < 1 && Math.abs(d.ds) < 0.02 && Math.abs(d.do) < 0.02) && filtersUntouched && animField === undefined,
    loadedFrom: id,
    samples,
    expected,
    drift,
    oldClipHasAnimField: animField !== undefined,
    filtersUntouched,
    newRampLinear: ramp,
    newRampEased: eased,
    easeMovesMidpointLater: eased[1] < ramp[1],
  }
  ;(window as unknown as Record<string, unknown>).__kfCompatReport = report
  // eslint-disable-next-line no-console
  console.log('KF_COMPAT ' + JSON.stringify(report))
  return report
}
