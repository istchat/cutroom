/** Vector shape stickers, drawn with paths so they stay sharp at any size. */

export type ShapeId = 'circle' | 'square' | 'triangle' | 'star' | 'arrow' | 'bubble' | 'heart' | 'badge'

export const SHAPES: { id: ShapeId; label: string }[] = [
  { id: 'circle', label: 'shape.circle' },
  { id: 'square', label: 'shape.square' },
  { id: 'triangle', label: 'shape.triangle' },
  { id: 'star', label: 'shape.star' },
  { id: 'arrow', label: 'shape.arrow' },
  { id: 'bubble', label: 'shape.bubble' },
  { id: 'heart', label: 'shape.heart' },
  { id: 'badge', label: 'shape.badge' },
]

/** Traces the shape centred on the current origin, inside a box of `size`. */
export function shapePath(ctx: CanvasRenderingContext2D, id: ShapeId, size: number) {
  const r = size / 2
  ctx.beginPath()
  switch (id) {
    case 'circle':
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      break
    case 'square':
      ctx.rect(-r, -r, size, size)
      break
    case 'triangle':
      ctx.moveTo(0, -r)
      ctx.lineTo(r, r)
      ctx.lineTo(-r, r)
      ctx.closePath()
      break
    case 'star': {
      const points = 5
      for (let i = 0; i < points * 2; i++) {
        const radius = i % 2 === 0 ? r : r * 0.45
        const a = (Math.PI / points) * i - Math.PI / 2
        const x = Math.cos(a) * radius
        const y = Math.sin(a) * radius
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
      break
    }
    case 'arrow':
      ctx.moveTo(-r, -r * 0.32)
      ctx.lineTo(r * 0.25, -r * 0.32)
      ctx.lineTo(r * 0.25, -r * 0.72)
      ctx.lineTo(r, 0)
      ctx.lineTo(r * 0.25, r * 0.72)
      ctx.lineTo(r * 0.25, r * 0.32)
      ctx.lineTo(-r, r * 0.32)
      ctx.closePath()
      break
    case 'bubble': {
      const w = r * 1.8
      const h = r * 1.3
      const rad = Math.min(w, h) * 0.22
      const left = -w / 2
      const top = -h / 2
      ctx.moveTo(left + rad, top)
      ctx.lineTo(left + w - rad, top)
      ctx.quadraticCurveTo(left + w, top, left + w, top + rad)
      ctx.lineTo(left + w, top + h - rad)
      ctx.quadraticCurveTo(left + w, top + h, left + w - rad, top + h)
      ctx.lineTo(left + rad * 2, top + h)
      ctx.lineTo(left + rad, top + h + rad)
      ctx.lineTo(left + rad, top + h - rad)
      ctx.quadraticCurveTo(left, top + h, left, top + h - rad)
      ctx.lineTo(left, top + rad)
      ctx.quadraticCurveTo(left, top, left + rad, top)
      ctx.closePath()
      break
    }
    case 'heart': {
      ctx.moveTo(0, r * 0.85)
      ctx.bezierCurveTo(-r * 1.35, -r * 0.1, -r * 0.5, -r * 1.05, 0, -r * 0.35)
      ctx.bezierCurveTo(r * 0.5, -r * 1.05, r * 1.35, -r * 0.1, 0, r * 0.85)
      ctx.closePath()
      break
    }
    case 'badge': {
      const points = 12
      for (let i = 0; i < points * 2; i++) {
        const radius = i % 2 === 0 ? r : r * 0.82
        const a = (Math.PI / points) * i - Math.PI / 2
        const x = Math.cos(a) * radius
        const y = Math.sin(a) * radius
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
      break
    }
  }
}

/** Same shapes as SVG path data, for the picker buttons. */
export function shapePreviewPath(id: ShapeId): string {
  switch (id) {
    case 'circle':
      return 'M0,-22 A22,22 0 1,1 0,22 A22,22 0 1,1 0,-22 Z'
    case 'square':
      return 'M-20,-20 H20 V20 H-20 Z'
    case 'triangle':
      return 'M0,-22 L22,18 H-22 Z'
    case 'star':
      return 'M0,-22 L5.2,-6.8 L21,-6.8 L8.1,2.6 L12.9,17.8 L0,8.4 L-12.9,17.8 L-8.1,2.6 L-21,-6.8 L-5.2,-6.8 Z'
    case 'arrow':
      return 'M-22,-7 H6 V-15 L22,0 L6,15 V7 H-22 Z'
    case 'bubble':
      return 'M-19,-14 H19 Q22,-14 22,-11 V7 Q22,10 19,10 H-4 L-8,18 V10 H-19 Q-22,10 -22,7 V-11 Q-22,-14 -19,-14 Z'
    case 'heart':
      return 'M0,18 C-24,-2 -12,-20 0,-8 C12,-20 24,-2 0,18 Z'
    case 'badge':
      return 'M0,-22 L5.7,-16.4 L13.6,-17.3 L15.5,-9.5 L22,-5.7 L18.9,1.4 L21.2,9.1 L13.9,12.3 L10.8,19.6 L3.4,17.8 L-3.4,17.8 L-10.8,19.6 L-13.9,12.3 L-21.2,9.1 L-18.9,1.4 L-22,-5.7 L-15.5,-9.5 L-13.6,-17.3 L-5.7,-16.4 Z'
  }
}
