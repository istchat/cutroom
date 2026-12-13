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
  parts: RigPart[]
}

const SKIN = '#e8c39e'
const DARK = '#2b2f3a'
const CLOTH = '#3b6ea5'

/** a standing figure: head, body, two arms, two legs */
function figure(id: string, name: string, cloth: string, hijab = false): Rig {
  const parts: RigPart[] = [
    { id: 'torso', shape: 'rect', w: 0.26, h: 0.34, x: 0, y: -0.17, pivot: [0.5, 1], color: cloth },
    { id: 'armL', shape: 'rect', w: 0.07, h: 0.28, x: -0.13, y: -0.44, pivot: [0.5, 0.08], color: cloth, parent: 'torso' },
    { id: 'armR', shape: 'rect', w: 0.07, h: 0.28, x: 0.13, y: -0.44, pivot: [0.5, 0.08], color: cloth, parent: 'torso' },
    { id: 'legL', shape: 'rect', w: 0.09, h: 0.32, x: -0.06, y: -0.16, pivot: [0.5, 0.05], color: DARK },
    { id: 'legR', shape: 'rect', w: 0.09, h: 0.32, x: 0.06, y: -0.16, pivot: [0.5, 0.05], color: DARK },
    { id: 'head', shape: 'ellipse', w: 0.18, h: 0.2, x: 0, y: -0.52, pivot: [0.5, 0.5], color: SKIN, parent: 'torso' },
  ]
  if (hijab) {
    parts.push({ id: 'hijab', shape: 'ellipse', w: 0.22, h: 0.25, x: 0, y: -0.525, pivot: [0.5, 0.5], color: '#7a4b8f', parent: 'torso' })
  }
  return { id, name, kind: 'figure', size: 0.55, parts }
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
