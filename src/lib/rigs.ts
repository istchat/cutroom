/**
 * Layered figures and settings.
 *
 * A rig is a small tree of parts, each with its own pivot, so a limb can turn
 * about a shoulder instead of sliding. Every part's rotation is a number the
 * keyframe system already understands (path "rig.<part>"), which is what makes
 * a character poseable on the timeline rather than a flat picture.
 *
 * Sizes are fractions of the figure's own height, so one rig scales cleanly
 * from a 1080-wide reel to a 4K export.
 */

export type PartShape = 'rect' | 'ellipse' | 'line'

export interface RigPart {
  id: string
  shape: PartShape
  /** width and height as fractions of the rig height */
  w: number
  h: number
  /** offset from the parent's pivot, in rig heights */
  x: number
  y: number
  /** rotation origin inside the part, fractions of its own box */
  pivot: [number, number]
  color: string
  parent?: string
  /** rest angle in degrees */
  rot?: number
}

export interface Rig {
  id: string
  name: string
  kind: 'figure' | 'scene'
  /** height as a fraction of the frame height */
  size: number
  /** how far to lift the rig so the whole figure, not its anchor, sits at the clip's centre */
  centre?: number
  parts: RigPart[]
}

const SKIN = '#e8c39e'
const DARK = '#2b2f3a'
const CLOTH = '#3b6ea5'

/** a standing figure: head on a neck, shoulders, two arms with hands, two legs with feet */
function figure(id: string, name: string, cloth: string, hijab = false): Rig {
  const sleeve = shade(cloth, -18)
  const trouser = '#2b2f3a'
  const parts: RigPart[] = [
    // the torso's pivot is its top, so every child offset below is measured from there
    { id: 'legL', shape: 'rect', w: 0.075, h: 0.30, x: -0.055, y: -0.09, pivot: [0.5, 0], color: trouser },
    { id: 'legR', shape: 'rect', w: 0.075, h: 0.30, x: 0.055, y: -0.09, pivot: [0.5, 0], color: trouser },
    { id: 'footL', shape: 'rect', w: 0.1, h: 0.035, x: 0, y: 0.30, pivot: [0.5, 0.5], color: '#1c1f26', parent: 'legL' },
    { id: 'footR', shape: 'rect', w: 0.1, h: 0.035, x: 0, y: 0.30, pivot: [0.5, 0.5], color: '#1c1f26', parent: 'legR' },
    { id: 'torso', shape: 'rect', w: 0.22, h: 0.30, x: 0, y: -0.39, pivot: [0.5, 0], color: cloth },
    { id: 'armL', shape: 'rect', w: 0.055, h: 0.25, x: -0.115, y: 0.005, pivot: [0.5, 0.06], color: sleeve, parent: 'torso' },
    { id: 'armR', shape: 'rect', w: 0.055, h: 0.25, x: 0.115, y: 0.005, pivot: [0.5, 0.06], color: sleeve, parent: 'torso' },
    { id: 'handL', shape: 'ellipse', w: 0.055, h: 0.055, x: 0, y: 0.25, pivot: [0.5, 0.5], color: SKIN, parent: 'armL' },
    { id: 'handR', shape: 'ellipse', w: 0.055, h: 0.055, x: 0, y: 0.25, pivot: [0.5, 0.5], color: SKIN, parent: 'armR' },
    { id: 'neck', shape: 'rect', w: 0.05, h: 0.05, x: 0, y: -0.015, pivot: [0.5, 0.5], color: SKIN, parent: 'torso' },
    { id: 'head', shape: 'ellipse', w: 0.15, h: 0.175, x: 0, y: -0.075, pivot: [0.5, 0.5], color: SKIN, parent: 'torso' },
  ]
  if (hijab) {
    parts.push({ id: 'hijab', shape: 'ellipse', w: 0.19, h: 0.215, x: 0, y: -0.08, pivot: [0.5, 0.5], color: '#7a4b8f', parent: 'torso' })
  }
  return { id, name, kind: 'figure', size: 0.7, centre: 0.1625, parts }
}

/** lighten or darken a hex colour by a percentage, so a sleeve reads apart from a body */
function shade(hex: string, pct: number): string {
  const n = parseInt(hex.replace('#', ''), 16)
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const t = pct < 0 ? 0 : 255
    return Math.round(v + ((t - v) * Math.abs(pct)) / 100)
  })
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('')
}

/** a simple house: wall, roof, door, window */
function house(id: string, name: string, wall: string, roof: string): Rig {
  return {
    id,
    name,
    kind: 'scene',
    size: 0.5,
    parts: [
      { id: 'wall', shape: 'rect', w: 0.42, h: 0.3, x: 0, y: -0.15, pivot: [0.5, 1], color: wall },
      { id: 'roof', shape: 'rect', w: 0.5, h: 0.1, x: 0, y: -0.33, pivot: [0.5, 1], color: roof, parent: 'wall' },
      { id: 'door', shape: 'rect', w: 0.1, h: 0.16, x: 0, y: -0.09, pivot: [0.5, 1], color: '#4a3320', parent: 'wall' },
      { id: 'window', shape: 'rect', w: 0.09, h: 0.09, x: 0.13, y: -0.24, pivot: [0.5, 1], color: '#f2d27a', parent: 'wall' },
    ],
  }
}

export const RIGS: Rig[] = [
  figure('rig.man.young', 'شاب', '#3b6ea5'),
  figure('rig.man.old', 'رجل كبير', '#6b6f76'),
  figure('rig.man.tall', 'رجل طويل', '#2f7d63'),
  figure('rig.woman.hijab', 'ست محجبة', '#7a4b8f', true),
  figure('rig.child', 'طفل', '#c46a2a'),
  house('rig.house.village', 'بيت قرية', '#d9c7a3', '#8a4b2a'),
  house('rig.house.town', 'بيت مدينة', '#c8ccd4', '#3f4b5a'),
]

export function rigById(id: string): Rig | undefined {
  return RIGS.find((r) => r.id === id)
}

/**
 * Draw one part at a time, for measurement: each part is rendered on its own so
 * its box can be compared with the size the data asks for, without a neighbour
 * covering half of it.
 */
export function rigPartBoxes(rig: Rig, height: number) {
  return rig.parts.map((p) => {
    const w = p.w * height
    const h = p.h * height
    return {
      id: p.id,
      shape: p.shape,
      w: Math.round(w * 10) / 10,
      h: Math.round(h * 10) / 10,
      ratio: Math.round((w / Math.max(1, h)) * 100) / 100,
      at: { x: Math.round(p.x * height), y: Math.round(p.y * height) },
    }
  })
}
