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
  /** a vertical two-stop gradient, top to bottom, for shading */
  grad?: [string, string]
  /** rounded corners for a rect, as a fraction of its width */
  rx?: number
  /** a thin outline, for a rim that separates a limb from the body behind it */
  line?: string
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

/** lighten or darken a hex colour by a percentage, so a sleeve reads apart from a body */
function shade(hex: string, pct: number): string {
  const n = parseInt(hex.replace('#', ''), 16)
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const t = pct < 0 ? 0 : 255
    return Math.round(v + ((t - v) * Math.abs(pct)) / 100)
  })
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('')
}

/**
 * A standing figure, drawn as a dressed body: hair, head, neck, shirt with a
 * collar and a belt, sleeves, hands, trousers, shoes. Every part is its own
 * layer, so a limb turns about a shoulder and the silhouette still reads.
 *
 * Build, height, age and dress are parameters, so the library can hold figures
 * that are genuinely different rather than one shape in several colours.
 */
function figure(
  id: string,
  name: string,
  opts: { shirt: string; trouser: string; skin?: string; hair: string; hijab?: string; build?: number; height?: number; beard?: boolean; grey?: boolean },
): Rig {
  const skin = opts.skin || '#e6bd97'
  const build = opts.build ?? 1
  const scale = opts.height ?? 1
  const shirtDark = shade(opts.shirt, -22)
  const trouserDark = shade(opts.trouser, -18)
  const shoe = '#1b1d23'
  const w = (base: number) => base * build
  const parts: RigPart[] = [
    { id: 'legL', shape: 'rect', w: w(0.08), h: 0.30 * scale, x: -0.05 * build, y: -0.09, pivot: [0.5, 0], color: opts.trouser, grad: [opts.trouser, trouserDark], rx: 0.18 },
    { id: 'legR', shape: 'rect', w: w(0.08), h: 0.30 * scale, x: 0.05 * build, y: -0.09, pivot: [0.5, 0], color: opts.trouser, grad: [opts.trouser, trouserDark], rx: 0.18 },
    { id: 'shoeL', shape: 'rect', w: 0.105, h: 0.032, x: 0, y: 0.30 * scale, pivot: [0.5, 0.5], color: shoe, rx: 0.5, parent: 'legL' },
    { id: 'shoeR', shape: 'rect', w: 0.105, h: 0.032, x: 0, y: 0.30 * scale, pivot: [0.5, 0.5], color: shoe, rx: 0.5, parent: 'legR' },
    // the shirt hangs to the hips, slightly wider at the shoulder than the waist
    { id: 'torso', shape: 'rect', w: w(0.235), h: 0.31, x: 0, y: -0.39, pivot: [0.5, 0], color: opts.shirt, grad: [shade(opts.shirt, 12), shirtDark], rx: 0.14 },
    { id: 'belt', shape: 'rect', w: w(0.225), h: 0.022, x: 0, y: 0.255, pivot: [0.5, 0], color: '#2a2d36', rx: 0.3, parent: 'torso' },
    { id: 'collar', shape: 'rect', w: w(0.075), h: 0.028, x: 0, y: 0.008, pivot: [0.5, 0], color: shade(opts.shirt, 26), rx: 0.4, parent: 'torso' },
    { id: 'armL', shape: 'rect', w: w(0.058), h: 0.25, x: -0.112 * build, y: 0.012, pivot: [0.5, 0.06], color: opts.shirt, grad: [shade(opts.shirt, 6), shirtDark], rx: 0.4, parent: 'torso' },
    { id: 'armR', shape: 'rect', w: w(0.058), h: 0.25, x: 0.112 * build, y: 0.012, pivot: [0.5, 0.06], color: opts.shirt, grad: [shade(opts.shirt, 6), shirtDark], rx: 0.4, parent: 'torso' },
    { id: 'handL', shape: 'ellipse', w: 0.052, h: 0.058, x: 0, y: 0.245, pivot: [0.5, 0.5], color: skin, parent: 'armL' },
    { id: 'handR', shape: 'ellipse', w: 0.052, h: 0.058, x: 0, y: 0.245, pivot: [0.5, 0.5], color: skin, parent: 'armR' },
    { id: 'neck', shape: 'rect', w: 0.045, h: 0.05, x: 0, y: -0.012, pivot: [0.5, 0.5], color: shade(skin, -12), parent: 'torso' },
    { id: 'head', shape: 'ellipse', w: 0.142, h: 0.168, x: 0, y: -0.078, pivot: [0.5, 0.5], color: skin, grad: [shade(skin, 10), shade(skin, -14)], parent: 'torso' },
    { id: 'hair', shape: 'ellipse', w: 0.148, h: 0.1, x: 0, y: -0.118, pivot: [0.5, 0.5], color: opts.hair, parent: 'torso' },
  ]
  if (opts.beard) {
    parts.push({ id: 'beard', shape: 'ellipse', w: 0.1, h: 0.075, x: 0, y: -0.045, pivot: [0.5, 0.5], color: opts.grey ? '#c9c9c9' : opts.hair, parent: 'torso' })
  }
  if (opts.hijab) {
    parts.push({ id: 'hijab', shape: 'ellipse', w: 0.175, h: 0.205, x: 0, y: -0.082, pivot: [0.5, 0.5], color: opts.hijab, grad: [shade(opts.hijab, 14), shade(opts.hijab, -18)], parent: 'torso' })
    parts.push({ id: 'veil', shape: 'rect', w: 0.16, h: 0.22, x: 0, y: -0.02, pivot: [0.5, 0], color: opts.hijab, grad: [shade(opts.hijab, 8), shade(opts.hijab, -24)], rx: 0.3, parent: 'torso' })
  }
  return { id, name, kind: 'figure', size: 0.7, centre: 0.1625, parts }
}

/**
 * A setting, built in depth: sky, far hills, the building, then the ground in
 * front. The tones step apart so a scene reads as a place rather than a
 * rectangle, and each layer is its own part so it can be moved on its own.
 */
function house(id: string, name: string, wall: string, roof: string, sky: string, hill: string, ground: string): Rig {
  return {
    id,
    name,
    kind: 'scene',
    size: 0.95,
    centre: 0.1,
    parts: [
      { id: 'sky', shape: 'rect', w: 0.68, h: 0.62, x: 0, y: -0.26, pivot: [0.5, 0.5], color: sky, grad: [shade(sky, 26), shade(sky, -22)] },
      { id: 'hills', shape: 'ellipse', w: 0.7, h: 0.26, x: 0, y: 0.06, pivot: [0.5, 0.5], color: hill, grad: [shade(hill, 14), shade(hill, -26)] },
      { id: 'ground', shape: 'rect', w: 0.68, h: 0.16, x: 0, y: 0.12, pivot: [0.5, 0], color: ground, grad: [shade(ground, 10), shade(ground, -30)] },
      { id: 'wall', shape: 'rect', w: 0.40, h: 0.30, x: 0, y: 0.14, pivot: [0.5, 1], color: wall, grad: [shade(wall, 12), shade(wall, -26)], rx: 0.03 },
      { id: 'roof', shape: 'rect', w: 0.48, h: 0.085, x: 0, y: -0.12, pivot: [0.5, 1], color: roof, grad: [shade(roof, 18), shade(roof, -26)], rx: 0.3, parent: 'wall' },
      { id: 'door', shape: 'rect', w: 0.085, h: 0.15, x: 0, y: 0, pivot: [0.5, 1], color: '#4a3320', grad: ['#5d4128', '#382614'], rx: 0.3, parent: 'wall' },
      { id: 'windowL', shape: 'rect', w: 0.08, h: 0.08, x: -0.115, y: -0.19, pivot: [0.5, 0], color: '#f2d27a', grad: ['#ffe9a8', '#c9a44c'], rx: 0.12, parent: 'wall' },
      { id: 'windowR', shape: 'rect', w: 0.08, h: 0.08, x: 0.115, y: -0.19, pivot: [0.5, 0], color: '#f2d27a', grad: ['#ffe9a8', '#c9a44c'], rx: 0.12, parent: 'wall' },
    ],
  }
}

export const RIGS: Rig[] = [
  figure('rig.man.young', 'شاب', { shirt: '#3b6ea5', trouser: '#2f333d', hair: '#241d18' }),
  figure('rig.man.old', 'رجل كبير', { shirt: '#6b6f76', trouser: '#3a3d44', hair: '#d8d8d8', grey: true, beard: true, build: 1.08, height: 0.96 }),
  figure('rig.man.tall', 'رجل طويل', { shirt: '#2f7d63', trouser: '#26302c', hair: '#1c1712', build: 0.9, height: 1.08 }),
  figure('rig.man.broad', 'رجل عريض', { shirt: '#8a5a2b', trouser: '#33302b', hair: '#2a201a', build: 1.22, height: 0.94 }),
  figure('rig.woman.hijab', 'ست محجبة', { shirt: '#7a4b8f', trouser: '#3b2f45', hijab: '#9a6fb0', hair: '#2a201a' }),
  figure('rig.woman.hijab2', 'ست محجبة تانية', { shirt: '#b0574a', trouser: '#3a2b2b', hijab: '#d98b7a', hair: '#2a201a', build: 0.94 }),
  figure('rig.child', 'طفل', { shirt: '#c46a2a', trouser: '#2f3a44', hair: '#241d18', build: 0.86, height: 0.72 }),
  house('rig.house.village', 'بيت قرية', '#d9c7a3', '#8a4b2a', '#8fb6d9', '#9fb98a', '#b8a878'),
  house('rig.house.town', 'بيت مدينة', '#c8ccd4', '#3f4b5a', '#6f7fa6', '#7a8a7a', '#8f8f96'),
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
