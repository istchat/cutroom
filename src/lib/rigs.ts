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

export type PartShape = 'rect' | 'ellipse' | 'line' | 'tri'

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
  const shirtDark = shade(opts.shirt, -24)
  const trouserDark = shade(opts.trouser, -18)
  const shoe = '#1b1d23'
  const edge = 'rgba(28,20,14,0.42)'
  const w = (base: number) => base * build
  const hip = 0.30 * scale
  const parts: RigPart[] = [
    // the shadow is drawn first so it sits on the ground under the feet, not over them
    { id: 'shadow', shape: 'ellipse', w: 0.24, h: 0.038, x: 0, y: hip - 0.09 + 0.012, pivot: [0.5, 0.5], color: 'rgba(30,22,10,0.26)' },
    { id: 'legL', shape: 'rect', w: w(0.072), h: hip, x: -0.052 * build, y: -0.09, pivot: [0.5, 0], color: opts.trouser, grad: [opts.trouser, trouserDark], rx: 0.16, line: edge },
    { id: 'legR', shape: 'rect', w: w(0.072), h: hip, x: 0.052 * build, y: -0.09, pivot: [0.5, 0], color: opts.trouser, grad: [opts.trouser, trouserDark], rx: 0.16, line: edge },
    { id: 'shoeL', shape: 'rect', w: 0.092, h: 0.034, x: 0.008, y: hip, pivot: [0.5, 0.5], color: shoe, grad: ['#2b2f38', '#111319'], rx: 0.45, parent: 'legL' },
    { id: 'shoeR', shape: 'rect', w: 0.092, h: 0.034, x: 0.008, y: hip, pivot: [0.5, 0.5], color: shoe, grad: ['#2b2f38', '#111319'], rx: 0.45, parent: 'legR' },
    // the shirt hangs from the shoulders to the hips
    { id: 'torso', shape: 'rect', w: w(0.185), h: 0.32, x: 0, y: -0.40, pivot: [0.5, 0], color: opts.shirt, grad: [shade(opts.shirt, 10), shirtDark], rx: 0.1, line: edge },
    // a form shadow down one side and a wider shoulder line: the block reads as a body
    { id: 'shoulders', shape: 'rect', w: w(0.225), h: 0.075, x: 0, y: -0.008, pivot: [0.5, 0], color: opts.shirt, grad: [shade(opts.shirt, 16), shade(opts.shirt, -6)], rx: 0.5, parent: 'torso' },
    { id: 'belt', shape: 'rect', w: w(0.185), h: 0.024, x: 0, y: 0.292, pivot: [0.5, 0], color: '#2a2d36', rx: 0.3, parent: 'torso' },
    { id: 'armL', shape: 'rect', w: w(0.055), h: 0.235, x: -0.112 * build, y: 0.028, pivot: [0.5, 0.05], color: opts.shirt, grad: [shade(opts.shirt, 4), shirtDark], rx: 0.4, line: edge, parent: 'torso' },
    { id: 'armR', shape: 'rect', w: w(0.055), h: 0.235, x: 0.112 * build, y: 0.028, pivot: [0.5, 0.05], color: opts.shirt, grad: [shade(opts.shirt, 4), shirtDark], rx: 0.4, line: edge, parent: 'torso' },
    { id: 'cuffL', shape: 'rect', w: w(0.058), h: 0.018, x: 0, y: 0.215, pivot: [0.5, 0], color: shade(opts.shirt, -30), rx: 0.5, parent: 'armL' },
    { id: 'cuffR', shape: 'rect', w: w(0.058), h: 0.018, x: 0, y: 0.215, pivot: [0.5, 0], color: shade(opts.shirt, -30), rx: 0.5, parent: 'armR' },
    { id: 'handL', shape: 'ellipse', w: 0.048, h: 0.056, x: 0, y: 0.252, pivot: [0.5, 0.5], color: skin, grad: [shade(skin, 6), shade(skin, -16)], parent: 'armL' },
    { id: 'handR', shape: 'ellipse', w: 0.048, h: 0.056, x: 0, y: 0.252, pivot: [0.5, 0.5], color: skin, grad: [shade(skin, 6), shade(skin, -16)], parent: 'armR' },
    { id: 'neck', shape: 'rect', w: 0.052, h: 0.07, x: 0, y: 0.002, pivot: [0.5, 1], color: shade(skin, -16), parent: 'torso' },
  ]
  // a headscarf is drawn behind the face, so the face sits inside it instead of
  // being covered by it, and a scarf means no hairline on top of the head
  if (opts.hijab) {
    parts.push({ id: 'hijab', shape: 'ellipse', w: 0.205, h: 0.245, x: 0, y: -0.125, pivot: [0.5, 0.5], color: opts.hijab, grad: [shade(opts.hijab, 16), shade(opts.hijab, -20)], line: edge, parent: 'torso' })
  }
  parts.push({ id: 'head', shape: 'ellipse', w: 0.15, h: 0.18, x: 0, y: -0.135, pivot: [0.5, 0.5], color: skin, grad: [shade(skin, 10), shade(skin, -18)], line: edge, parent: 'torso' })
  if (!opts.hijab) {
    // the hair is drawn over the top of the head, so it reads as a hairline rather than a rim
    parts.push({ id: 'hair', shape: 'ellipse', w: 0.163, h: 0.115, x: 0, y: -0.20, pivot: [0.5, 0.5], color: opts.hair, grad: [shade(opts.hair, 18), shade(opts.hair, -20)], parent: 'torso' })
  }
  if (opts.beard) {
    // the beard sits on the jaw, not in the middle of the face, and it keeps the
    // hair's own tone so a grey beard reads as hair rather than a white disc
    parts.push({ id: 'beard', shape: 'ellipse', w: 0.115, h: 0.085, x: 0, y: -0.062, pivot: [0.5, 0.5], color: opts.grey ? shade(opts.hair, -8) : opts.hair, grad: [opts.grey ? shade(opts.hair, 4) : shade(opts.hair, 10), shade(opts.hair, -22)], parent: 'torso' })
  }
  if (opts.hijab) {
    parts.push({ id: 'veil', shape: 'rect', w: 0.16, h: 0.21, x: 0, y: 0.005, pivot: [0.5, 0], color: opts.hijab, grad: [shade(opts.hijab, 6), shade(opts.hijab, -26)], rx: 0.3, line: edge, parent: 'torso' })
  }
  return { id, name, kind: 'figure', size: 0.7, centre: 0.1625, parts }
}

/**
 * A setting, built in depth: sky, far hills, near hills, the building, then the
 * ground in front. Each layer is its own part and its own tone, so the scene
 * reads as a place with air in it rather than a rectangle with a box on top.
 */
function house(id: string, name: string, wall: string, roof: string, sky: string, hill: string, ground: string): Rig {
  const hillFar = shade(hill, 24)
  const hillNear = shade(hill, -34)
  return {
    id,
    name,
    kind: 'scene',
    size: 0.95,
    centre: 0.06,
    parts: [
      { id: 'sky', shape: 'rect', w: 0.72, h: 0.78, x: 0, y: -0.30, pivot: [0.5, 0.5], color: sky, grad: [shade(sky, 30), shade(sky, -18)] },
      { id: 'hillsFar', shape: 'ellipse', w: 0.90, h: 0.34, x: -0.18, y: -0.05, pivot: [0.5, 0.5], color: hillFar, grad: [shade(hillFar, 10), shade(hillFar, -18)] },
      { id: 'hillsNear', shape: 'ellipse', w: 0.66, h: 0.20, x: 0.20, y: 0.04, pivot: [0.5, 0.5], color: hillNear, grad: [shade(hillNear, 12), shade(hillNear, -20)] },
      { id: 'ground', shape: 'rect', w: 0.72, h: 0.20, x: 0, y: 0.10, pivot: [0.5, 0], color: ground, grad: [shade(ground, 12), shade(ground, -14)] },
      { id: 'wall', shape: 'rect', w: 0.36, h: 0.30, x: 0, y: 0.13, pivot: [0.5, 1], color: wall, grad: [shade(wall, 14), shade(wall, -22)], rx: 0.02 },
      { id: 'roof', shape: 'tri', w: 0.44, h: 0.15, x: 0, y: -0.30, pivot: [0.5, 1], color: roof, grad: [shade(roof, 22), shade(roof, -22)], parent: 'wall' },
      { id: 'roofLit', shape: 'tri', w: 0.30, h: 0.105, x: 0, y: -0.36, pivot: [0.5, 1], color: shade(roof, 34), grad: [shade(roof, 44), shade(roof, 22)], parent: 'wall' },
      { id: 'lintel', shape: 'rect', w: 0.36, h: 0.02, x: 0, y: -0.30, pivot: [0.5, 0], color: shade(wall, -34), parent: 'wall' },
      { id: 'eave', shape: 'rect', w: 0.44, h: 0.016, x: 0, y: -0.30, pivot: [0.5, 0], color: shade(roof, -12), parent: 'wall' },
      { id: 'plinth', shape: 'rect', w: 0.37, h: 0.026, x: 0, y: 0, pivot: [0.5, 1], color: shade(wall, -30), rx: 0.1, parent: 'wall' },
      { id: 'door', shape: 'rect', w: 0.082, h: 0.175, x: 0, y: 0.026, pivot: [0.5, 1], color: '#4a3320', grad: ['#5d4128', '#33220f'], rx: 0.35, parent: 'wall' },
      { id: 'windowL', shape: 'rect', w: 0.085, h: 0.085, x: -0.12, y: -0.265, pivot: [0.5, 0], color: '#f2d27a', grad: ['#ffe9a8', '#c9a44c'], rx: 0.15, parent: 'wall' },
      { id: 'windowR', shape: 'rect', w: 0.085, h: 0.085, x: 0.12, y: -0.265, pivot: [0.5, 0], color: '#f2d27a', grad: ['#ffe9a8', '#c9a44c'], rx: 0.15, parent: 'wall' },
      // the front band sits in front of the building, so the house stands in the ground rather than on a line
      { id: 'foreground', shape: 'rect', w: 0.72, h: 0.34, x: 0, y: 0.26, pivot: [0.5, 0], color: shade(ground, -30), grad: [shade(ground, -18), shade(ground, -42)] },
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
