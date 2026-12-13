import type { Clip, ClipEffect, Filters, Keyframe, Mask, MediaAsset, Project, Track, Transition } from '../types'
import { transitionSpec } from './transitions'
import { easeValue } from './transitionTypes'
import { frameSize } from '../types'
import { activeClipOnTrack, clipsOnTrack } from '../store'
import { ElementPool, waitReady } from './elements'
import { drawWatermark } from './watermark'
import { applyHsl, hslActive, hslOf } from './hsl'
import { NEUTRAL_LOOK, blendLook } from './look'
import { hslPass } from './hslGl'
import { gradeRect, transformedBox, wheelsActive } from './grade'
import { wheelsAt, valueAt } from './animate'
import { rigById, type Rig, type RigPart } from './rigs'
import { applyCurves, curvesActive } from './curves'
import { applyLut, toLut3D } from './lut'
import { chromaAt, cropAt, filtersAt, hslAt, maskAt, sourceOffsetAnimated, textAt } from './animate'
import { shapePath } from './shapes'
import { frameAt, gifSource, isGif } from './gifPlayback'

export function sourceTime(clip: Clip, time: number): number {
  const local = Math.max(0, Math.min(clip.duration, time - clip.start))
  if (clip.anim?.speed?.length) {
    // an animated speed is an integral, so the clip keeps its length and the
    // frames inside it move faster or slower
    const total = sourceOffsetAnimated(clip, clip.duration)
    const travelled = sourceOffsetAnimated(clip, local)
    const pos = clip.reverse ? total - travelled : travelled
    return Math.max(0, clip.inPoint + pos)
  }
  const span = clip.duration * clip.speed
  const travelled = span * curveProgress(clip, clip.duration ? local / clip.duration : 0)
  const pos = clip.reverse ? span - travelled : travelled
  return Math.max(0, clip.inPoint + pos)
}

/** How much of the clip's source a speed curve has played by progress p, normalised so p=1 reaches the end. */
function curveProgress(clip: Clip, p: number): number {
  const kind = clip.speedCurve
  const a = Math.max(0, Math.min(0.9, clip.curveAmount || 0))
  if (!kind || kind === 'none' || a <= 0) return p
  const f = (x: number) => {
    switch (kind) {
      case 'rampUp':
        return x + a * (x * x - x)
      case 'rampDown':
        return x - a * (x * x - x)
      case 'slowMiddle':
        return x - (a * (1 - Math.cos(Math.PI * x))) / Math.PI
      case 'fastMiddle':
        return x + (a * (1 - Math.cos(Math.PI * x))) / Math.PI
      default:
        return x
    }
  }
  const end = f(1)
  return end > 0.0001 ? f(p) / end : p
}

const smooth = (x: number) => x * x * (3 - 2 * x)

/** Progress between two keyframes, shaped by the ease stored on the earlier one. */
export function easeProgress(ease: Clip['keyframes'][number]['ease'], t: number): number {
  const x = Math.max(0, Math.min(1, t))
  switch (ease) {
    case 'linear':
      return x
    case 'in':
      return x * x
    case 'out':
      return 1 - (1 - x) * (1 - x)
    case 'hold':
      return 0
    default:
      return smooth(x)
  }
}

export function transformAt(clip: Clip, time: number): Clip['transform'] {
  const kfs: Keyframe[] = clip.keyframes || []
  const local = Math.max(0, Math.min(clip.duration, time - clip.start))
  if (!kfs.length) return clip.transform
  if (kfs.length === 1) {
    const k = kfs[0]
    return { x: k.x, y: k.y, scale: k.scale, rotation: k.rotation, opacity: k.opacity }
  }
  const sorted = [...kfs].sort((a, b) => a.time - b.time)
  if (local <= sorted[0].time) {
    const k = sorted[0]
    return { x: k.x, y: k.y, scale: k.scale, rotation: k.rotation, opacity: k.opacity }
  }
  const last = sorted[sorted.length - 1]
  if (local >= last.time) {
    return { x: last.x, y: last.y, scale: last.scale, rotation: last.rotation, opacity: last.opacity }
  }
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i]
    const b = sorted[i + 1]
    if (local >= a.time && local <= b.time) {
      const raw = (local - a.time) / Math.max(0.0001, b.time - a.time)
      const p = easeProgress(a.ease, raw)
      return {
        x: a.x + (b.x - a.x) * p,
        y: a.y + (b.y - a.y) * p,
        scale: a.scale + (b.scale - a.scale) * p,
        rotation: a.rotation + (b.rotation - a.rotation) * p,
        opacity: a.opacity + (b.opacity - a.opacity) * p,
      }
    }
  }
  return clip.transform
}

export function filtersCss(f: Filters): string {
  const parts: string[] = []
  if (f.brightness !== 1) parts.push(`brightness(${f.brightness})`)
  if (f.contrast !== 1) parts.push(`contrast(${f.contrast})`)
  if (f.saturation !== 1) parts.push(`saturate(${f.saturation})`)
  if (f.hue) parts.push(`hue-rotate(${f.hue}deg)`)
  if (f.blur) parts.push(`blur(${f.blur}px)`)
  if (f.grayscale) parts.push(`grayscale(${f.grayscale})`)
  if (f.sepia) parts.push(`sepia(${f.sepia})`)
  return parts.length ? parts.join(' ') : 'none'
}

let scratch: HTMLCanvasElement | null = null
function scratchCanvas(w: number, h: number): HTMLCanvasElement {
  if (!scratch) scratch = document.createElement('canvas')
  if (scratch.width !== w || scratch.height !== h) {
    scratch.width = w
    scratch.height = h
  }
  return scratch
}

/**
 * Chroma key on colour alone, not brightness, so shadows on a green screen still
 * key out; then spill suppression pulls the key colour off whatever is left.
 */
function applyChromaKey(
  el: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  w: number,
  h: number,
  color: string,
  similarity: number,
  smoothness: number,
  spill = 0,
): HTMLCanvasElement | null {
  const c = scratchCanvas(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)))
  const g = c.getContext('2d', { willReadFrequently: true })
  if (!g) return null
  g.clearRect(0, 0, c.width, c.height)
  // the clip's own crop rect, at the clip's own size: keying the whole element and
  // stretching it would move the picture, not just cut the key colour out of it
  g.drawImage(el, sx, sy, sw, sh, 0, 0, c.width, c.height)
  const data = g.getImageData(0, 0, c.width, c.height)
  const px = data.data
  const kr = parseInt(color.slice(1, 3), 16)
  const kg = parseInt(color.slice(3, 5), 16)
  const kb = parseInt(color.slice(5, 7), 16)
  // chroma of the key colour: the direction that matters, brightness ignored
  const kSum = kr + kg + kb || 1
  const kcb = kb - kSum / 3
  const kcr = kr - kSum / 3
  const tol = (similarity / 100) * 180
  const soft = Math.max(1, (smoothness / 100) * 180)
  const spillAmount = Math.max(0, Math.min(1, spill))
  // the key colour's dominant channel is the one that spills onto edges
  const dominant = kr >= kg && kr >= kb ? 0 : kg >= kb ? 1 : 2
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i]
    const gr = px[i + 1]
    const b = px[i + 2]
    const sum = r + gr + b || 1
    const cb = b - sum / 3
    const cr = r - sum / 3
    const d = Math.sqrt((cb - kcb) ** 2 + (cr - kcr) ** 2)
    if (d < tol) {
      px[i + 3] = 0
      continue
    }
    if (d < tol + soft) px[i + 3] = Math.round(((d - tol) / soft) * px[i + 3])
    if (spillAmount > 0 && px[i + 3] > 0) {
      const vals = [px[i], px[i + 1], px[i + 2]]
      const others = [0, 1, 2].filter((k) => k !== dominant)
      const ceiling = Math.max(vals[others[0]], vals[others[1]])
      if (vals[dominant] > ceiling) {
        vals[dominant] = Math.round(ceiling + (vals[dominant] - ceiling) * (1 - spillAmount))
        px[i] = vals[0]
        px[i + 1] = vals[1]
        px[i + 2] = vals[2]
      }
    }
  }
  g.putImageData(data, 0, 0)
  return c
}

/** Mask path in frame coordinates, honouring rotation and inversion. */
function maskPath(ctx: CanvasRenderingContext2D, mask: Mask, W: number, H: number) {
  const cx = W / 2 + mask.x * W
  const cy = H / 2 + mask.y * H
  const w = Math.max(0.02, mask.width) * W
  const h = Math.max(0.02, mask.height) * H
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate((mask.rotation * Math.PI) / 180)
  if (mask.invert) ctx.rect(-W * 2, -H * 2, W * 4, H * 4)
  switch (mask.shape) {
    case 'linear':
      ctx.rect(-w / 2, -H * 2, w, H * 4)
      break
    case 'band':
      // a rotatable bar across the whole frame, unlike the rectangle which is boxed
      ctx.rect(-w / 2, -H * 2, w, H * 4)
      break
    case 'circle':
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2)
      break
    case 'rect':
    default:
      ctx.rect(-w / 2, -h / 2, w, h)
      break
  }
  ctx.restore()
}

export interface DrawOpts {
  alpha?: number
  dx?: number
  dy?: number
  extraScale?: number
  filterExtra?: string
  clipRect?: { x: number; y: number; w: number; h: number }
  /** extra rotation in degrees, used by spin and swing transitions */
  rotateExtra?: number
  scaleX?: number
  scaleY?: number
  /** custom clip path in frame coordinates, used by shape transitions */
  clipFn?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
}

/** Any Arabic letter in the string: Arabic must not be uppercased and letter spacing breaks its joins. */
export function hasArabic(s: string): boolean {
  return /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(s)
}

/**
 * Paragraph direction from the first strong character, the same rule a text field
 * uses for dir="auto" (UAX #9 rules P2 and P3). Counting letters instead put a
 * Latin-heavy mixed line in the opposite direction to the field the user typed it
 * in, so the same sentence laid out two ways. Inside the line the browser's own
 * bidi still orders the runs; this only picks the paragraph direction.
 */
export function textDirection(s: string): 'ltr' | 'rtl' {
  for (const ch of s) {
    const c = ch.codePointAt(0) || 0
    if ((c >= 0x0590 && c <= 0x08ff) || (c >= 0xfb1d && c <= 0xfdff) || (c >= 0xfe70 && c <= 0xfeff)) return 'rtl'
    if ((c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a) || (c >= 0xc0 && c <= 0x24f) || (c >= 0x370 && c <= 0x58f)) return 'ltr'
  }
  return 'ltr'
}


/**
 * Draw a layered rig. Each part turns about its own pivot and inherits its
 * parent's transform, so a forearm follows the upper arm. A part's angle comes
 * from the clip's keyframed pose track when there is one, otherwise its rest angle.
 */
function drawRig(
  ctx: CanvasRenderingContext2D,
  rig: Rig,
  pose: Record<string, number> | undefined,
  height: number,
  angleOf: (part: RigPart) => number,
) {
  const kids = new Map<string | null, RigPart[]>()
  for (const part of rig.parts) {
    const key = part.parent || null
    const list = kids.get(key) || []
    list.push(part)
    kids.set(key, list)
  }
  const only = typeof window !== 'undefined' ? ((window as any).__rigIsolate as string | undefined) : undefined
  const walk = (part: RigPart) => {
    ctx.save()
    // every part sits at its offset from the parent's pivot and turns about that point
    ctx.translate(part.x * height, part.y * height)
    ctx.rotate((angleOf(part) * Math.PI) / 180)
    const w = part.w * height
    const h = part.h * height
    if (only && part.id !== only) {
      // measuring one part: walk the tree for its transform, draw only the part asked for
      for (const child of kids.get(part.id) || []) walk(child)
      ctx.restore()
      return
    }
    // a vertical gradient is what gives a limb roundness: light at the top, shadow at the bottom
    let fill: string | CanvasGradient = part.color
    if (part.grad) {
      // a third stop turns a wash into three planes: lit, mid, shadow
      const stops = part.grad as string[]
      const g =
        part.gdir === 'h'
          ? ctx.createLinearGradient(-w * part.pivot[0], 0, -w * part.pivot[0] + w, 0)
          : ctx.createLinearGradient(0, -h * part.pivot[1], 0, -h * part.pivot[1] + h)
      if (stops.length > 2) g.addColorStop(0.5, stops[1])
      g.addColorStop(0, stops[0])
      g.addColorStop(1, stops[stops.length - 1])
      fill = g
    }
    ctx.fillStyle = fill
    if (part.shape === 'ellipse') {
      ctx.beginPath()
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2)
      ctx.fill()
      if (part.line) {
        ctx.strokeStyle = part.line
        ctx.lineWidth = Math.max(1, height * 0.003)
        ctx.stroke()
      }
    } else if (part.shape === 'taper') {
      // a limb narrows toward its end: two straight sides instead of a slab
      const x = -w * part.pivot[0]
      const y = -h * part.pivot[1]
      const wb = (part.w2 ?? part.w) * height
      const dx = (w - wb) / 2
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + w, y)
      ctx.lineTo(x + w - dx, y + h)
      ctx.lineTo(x + dx, y + h)
      ctx.closePath()
      ctx.fill()
      if (part.line) {
        ctx.strokeStyle = part.line
        ctx.lineWidth = Math.max(1, height * 0.003)
        ctx.stroke()
      }
    } else if (part.shape === 'tri') {
      const x = -w * part.pivot[0]
      const y = -h * part.pivot[1]
      ctx.beginPath()
      ctx.moveTo(x, y + h)
      ctx.lineTo(x + w / 2, y)
      ctx.lineTo(x + w, y + h)
      ctx.closePath()
      ctx.fill()
      if (part.line) {
        ctx.strokeStyle = part.line
        ctx.lineWidth = Math.max(1, height * 0.003)
        ctx.stroke()
      }
    } else if (part.shape === 'line') {
      ctx.strokeStyle = part.color
      ctx.lineWidth = Math.max(1, w)
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(0, h)
      ctx.stroke()
    } else {
      const x = -w * part.pivot[0]
      const y = -h * part.pivot[1]
      const r = Math.min(w, h) * (part.rx || 0)
      if (r > 0.5) {
        ctx.beginPath()
        // roundRect keeps the corners clean at any size, and falls back to a plain rect
        if (typeof (ctx as any).roundRect === 'function') (ctx as any).roundRect(x, y, w, h, r)
        else ctx.rect(x, y, w, h)
        ctx.fill()
        if (part.line) {
          ctx.strokeStyle = part.line
          ctx.lineWidth = Math.max(1, height * 0.003)
          ctx.stroke()
        }
      } else {
        ctx.fillRect(x, y, w, h)
      }
    }
    for (const child of kids.get(part.id) || []) walk(child)
    ctx.restore()
  }
  if (rig.centre) ctx.translate(0, rig.centre * height)
  for (const root of kids.get(null) || []) walk(root)
}

function drawTextClip(ctx: CanvasRenderingContext2D, clip: Clip, W: number, H: number, t: Clip['transform'], opts: DrawOpts, local = 0) {
  const text = textAt(clip, local)
  if (!text) return
  const content = text.uppercase ? text.content.toUpperCase() : text.content
  // Arabic must not be uppercased, and letter spacing breaks its joined letters
  const rtl = hasArabic(content)
  const fontSize = text.fontSize
  const font = `${text.italic ? 'italic ' : ''}${text.fontWeight} ${fontSize}px ${text.fontFamily}`
  ctx.font = font
  ctx.textAlign = text.align === 'left' ? 'left' : text.align === 'right' ? 'right' : 'center'
  ctx.textBaseline = 'middle'
  ctx.letterSpacing = rtl ? '0px' : `${text.letterSpacing}px`
  ctx.direction = rtl ? 'rtl' : 'ltr'
  const maxWidth = W * 0.92
  const paragraphs = content.split('\n')
  const lines: string[] = []
  for (const para of paragraphs) {
    if (!para) { lines.push(''); continue }
    ctx.direction = textDirection(para)
    const words = para.split(' ')
    let line = ''
    for (const w of words) {
      const test = line ? `${line} ${w}` : w
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line)
        line = w
      } else line = test
    }
    if (line) lines.push(line)
  }
  // a single word wider than the frame is shrunk to fit rather than run off the edge
  let fitScale = 1
  for (const line of lines) {
    ctx.direction = textDirection(line)
    const w = ctx.measureText(line).width
    if (w > maxWidth) fitScale = Math.min(fitScale, maxWidth / w)
  }
  const lh = fontSize * text.lineHeight
  const totalH = lh * lines.length
  const cx = W / 2 + t.x + (opts.dx || 0)
  const cy = H / 2 + t.y + (opts.dy || 0)
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate((t.rotation * Math.PI) / 180)
  const totalScale = t.scale * (opts.extraScale || 1) * fitScale
  let widest = 0
  for (const line of lines) {
    ctx.direction = textDirection(line)
    widest = Math.max(widest, ctx.measureText(line).width)
  }
  frameLayout.set(clip.id, {
    cx,
    cy,
    w: Math.max(8, widest * totalScale),
    h: Math.max(8, totalH * totalScale),
    rot: t.rotation,
  })
  ctx.scale(totalScale, totalScale)
  ctx.globalAlpha *= (t.opacity ?? 1) * (opts.alpha ?? 1)
  const curve = text.curve ?? 0
  let y = -totalH / 2 + lh / 2
  for (const line of lines) {
    ctx.direction = textDirection(line)
    if (curve !== 0 && !rtl) {
      // one glyph at a time along a circular arc, so the baseline bends rather than the box
      const chars = [...line]
      const widths = chars.map((c) => ctx.measureText(c).width)
      const total = widths.reduce((a, b) => a + b, 0) || 1
      const arc = (curve / 100) * Math.PI
      const R = total / arc
      const prevAlign: CanvasTextAlign = ctx.textAlign
      ctx.textAlign = 'center'
      let acc = 0
      for (let i = 0; i < chars.length; i++) {
        const mid = acc + widths[i] / 2
        acc += widths[i]
        const th = (mid / total - 0.5) * arc
        ctx.save()
        ctx.translate(R * Math.sin(th), y + R * Math.cos(th) - R)
        ctx.rotate(th)
        if (text.shadow) {
          ctx.shadowColor = 'rgba(0,0,0,0.65)'
          ctx.shadowBlur = fontSize * 0.18
          ctx.shadowOffsetY = fontSize * 0.06
        }
        if (text.strokeWidth > 0) {
          ctx.lineWidth = text.strokeWidth
          ctx.strokeStyle = text.strokeColor
          ctx.lineJoin = 'round'
          ctx.strokeText(chars[i], 0, 0)
        }
        ctx.shadowColor = 'transparent'
        ctx.shadowBlur = 0
        ctx.shadowOffsetY = 0
        ctx.fillStyle = text.color
        ctx.fillText(chars[i], 0, 0)
        ctx.restore()
      }
      ctx.textAlign = prevAlign
      y += lh
      continue
    }
    const w = ctx.measureText(line).width
    if (text.backgroundColor && text.backgroundColor !== 'transparent') {
      ctx.fillStyle = text.backgroundColor
      const padX = text.padding
      const padY = text.padding * 0.45
      const x = text.align === 'left' ? -w / 2 - padX : text.align === 'right' ? w / 2 - w - padX : -w / 2 - padX
      ctx.fillRect(x, y - fontSize / 2 - padY, w + padX * 2, fontSize + padY * 2)
    }
    if (text.highlight) {
      ctx.fillStyle = text.color
      ctx.fillRect(-w / 2 - 6, y - fontSize * 0.42, w + 12, fontSize * 0.22)
    }
    if (text.shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.65)'
      ctx.shadowBlur = fontSize * 0.18
      ctx.shadowOffsetY = fontSize * 0.06
    }
    if (text.strokeWidth > 0) {
      ctx.lineWidth = text.strokeWidth
      ctx.strokeStyle = text.strokeColor
      ctx.lineJoin = 'round'
      ctx.miterLimit = 2
      ctx.strokeText(line, 0, y)
    }
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
    ctx.fillStyle = text.color
    ctx.fillText(line, 0, y)
    y += lh
  }
  if (text.badge) {
    // the ayah number sits in a circle under the verse, drawn last so it sits on top
    // and centred on the block: a right-aligned verse would otherwise put it at the line's end
    let widest = 0
    for (const line of lines) widest = Math.max(widest, ctx.measureText(line).width)
    const shift = text.align === 'right' ? -widest / 2 : text.align === 'left' ? widest / 2 : 0
    const r = Math.max(14, fontSize * 0.46)
    const cy = y - lh + r + fontSize * 0.85
    ctx.beginPath()
    ctx.arc(shift, cy, r, 0, Math.PI * 2)
    ctx.fillStyle = text.badgeColor || 'rgba(255,255,255,0.14)'
    ctx.fill()
    ctx.lineWidth = Math.max(1, r * 0.09)
    ctx.strokeStyle = text.badgeStroke || text.color
    ctx.stroke()
    ctx.fillStyle = text.color
    ctx.font = `${Math.round(r * 1.05)}px ${text.fontFamily}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text.badge, shift, cy + r * 0.04)
  }
  ctx.restore()
}

function drawVisualInner(
  ctx: CanvasRenderingContext2D,
  project: Project,
  clip: Clip,
  assets: Record<string, MediaAsset>,
  pool: ElementPool,
  time: number,
  W: number,
  H: number,
  opts: DrawOpts = {},
) {
  const t = transformAt(clip, time)
  const alpha = (opts.alpha ?? 1) * (t.opacity ?? 1)

  if (clip.type === 'text') {
    drawTextClip(ctx, clip, W, H, t, opts, time - clip.start)
    return
  }

  ctx.save()
  if (opts.clipRect) {
    ctx.beginPath()
    ctx.rect(opts.clipRect.x, opts.clipRect.y, opts.clipRect.w, opts.clipRect.h)
    ctx.clip()
  }
  if (opts.clipFn) {
    ctx.beginPath()
    opts.clipFn(ctx, W, H)
    ctx.clip()
  }
  const mask = maskAt(clip, time - clip.start)
  if (mask && mask.shape !== 'none') {
    ctx.beginPath()
    maskPath(ctx, mask, W, H)
    ctx.clip(mask.invert ? 'evenodd' : 'nonzero')
  }
  if (clip.type === 'sticker' && clip.rig) {
    const rig = rigById(clip.rig.id)
    if (rig) {
      const height = H * rig.size * t.scale * (opts.extraScale || 1)
      ctx.translate(W / 2 + t.x + (opts.dx || 0), H / 2 + t.y + (opts.dy || 0))
      ctx.rotate((t.rotation * Math.PI) / 180)
      ctx.globalAlpha = alpha
      const local = time - clip.start
      // measurement hook: what the rig is actually drawn under
      ;(window as any).__rigDebug = {
        H,
        height,
        scale: t.scale,
        m: (() => { const m = ctx.getTransform(); return { a: m.a, b: m.b, c: m.c, d: m.d, e: m.e, f: m.f } })(),
        parts: rig.parts.map((p) => ({ id: p.id, w: p.w * height, h: p.h * height })),
      }
      drawRig(ctx, rig, clip.rig.pose, height, (part) => {
        const path = `rig.${part.id}`
        const rest = part.rot || 0
        return clip.anim?.[path] ? valueAt(clip, path, local, rest) : rest
      })
      ctx.restore()
      return
    }
  }
  if (clip.type === 'sticker' && clip.sticker?.shape) {
    const size = H * 0.24 * t.scale * (opts.extraScale || 1)
    ctx.translate(W / 2 + t.x + (opts.dx || 0), H / 2 + t.y + (opts.dy || 0))
    ctx.rotate((t.rotation * Math.PI) / 180)
    ctx.globalAlpha = alpha
    ctx.fillStyle = clip.sticker.color || '#ff6b1a'
    shapePath(ctx, clip.sticker.shape, size)
    ctx.fill()
    ctx.restore()
    return
  }
  if (clip.type === 'sticker') {
    const emoji = clip.sticker?.emoji || '⭐'
    const size = H * 0.24 * t.scale * (opts.extraScale || 1)
    ctx.translate(W / 2 + t.x + (opts.dx || 0), H / 2 + t.y + (opts.dy || 0))
    ctx.rotate((t.rotation * Math.PI) / 180)
    ctx.globalAlpha = alpha
    ctx.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(emoji, 0, 0)
    ctx.restore()
    return
  }

  // colour and filters can be animated, so every use below reads this frame's values
  const filters = filtersAt(clip, time - clip.start)
  const asset = clip.assetId ? assets[clip.assetId] : undefined
  if (!asset) { ctx.restore(); return }
  const el: CanvasImageSource | null =
    asset.kind === 'image' ? pool.image(asset) : asset.kind === 'video' ? pool.video(asset) : null
  if (!el) { ctx.restore(); return }
  if (asset.kind === 'image') {
    // a picture can be present and still undecodable: its bytes are gone after a
    // restore, or it failed to load. drawImage throws on that, and the throw used
    // to unmount the whole editor, so a broken asset now draws nothing instead.
    const img = el as HTMLImageElement
    if (img.complete && img.naturalWidth === 0) { ctx.restore(); return }
  }

  const srcW = asset.kind === 'image' ? (el as HTMLImageElement).naturalWidth || asset.width : (el as HTMLVideoElement).videoWidth || asset.width
  const srcH = asset.kind === 'image' ? (el as HTMLImageElement).naturalHeight || asset.height : (el as HTMLVideoElement).videoHeight || asset.height
  if (!srcW || !srcH) { ctx.restore(); return }

  const crop = cropAt(clip, time - clip.start)
  const cropX = (crop.left / 100) * srcW
  const cropY = (crop.top / 100) * srcH
  const cropW = srcW * (1 - (crop.left + crop.right) / 100)
  const cropH = srcH * (1 - (crop.top + crop.bottom) / 100)

  const fit = Math.min(W / cropW, H / cropH)
  const s = fit * t.scale * (opts.extraScale || 1)
  const dw = cropW * s
  const dh = cropH * s
  frameLayout.set(clip.id, { cx: W / 2 + t.x + (opts.dx || 0), cy: H / 2 + t.y + (opts.dy || 0), w: dw, h: dh, rot: t.rotation })

  ctx.translate(W / 2 + t.x + (opts.dx || 0), H / 2 + t.y + (opts.dy || 0))
  ctx.rotate((t.rotation * Math.PI) / 180)
  if (opts.rotateExtra) ctx.rotate((opts.rotateExtra * Math.PI) / 180)
  if (clip.flipH) ctx.scale(-1, 1)
  if (clip.flipV) ctx.scale(1, -1)
  if (opts.scaleX !== undefined || opts.scaleY !== undefined) ctx.scale(opts.scaleX ?? 1, opts.scaleY ?? 1)
  ctx.globalAlpha = alpha
  ctx.globalCompositeOperation = clip.blendMode || 'source-over'
  const f = filtersCss(filters)
  ctx.filter = opts.filterExtra ? `${opts.filterExtra} ${f === 'none' ? '' : f}`.trim() : f

  const mb = clip.motionBlur
  const chroma = chromaAt(clip, time - clip.start)
  const mbOn = !!mb && mb.amount > 0.001 && !chroma.enabled
  const drawIt = (source: CanvasImageSource) => {
    if (chroma.enabled) {
      const keyed = applyChromaKey(
        source,
        cropX,
        cropY,
        cropW,
        cropH,
        dw,
        dh,
        chroma.color,
        chroma.similarity,
        chroma.smoothness,
        clip.chroma.spill || 0,
      )
      if (keyed) ctx.drawImage(keyed, -dw / 2, -dh / 2, dw, dh)
    } else if (mbOn && mb) {
      // a short trail of offset copies along the angle: the frame is drawn six
      // times at a sixth of the alpha, which reads as movement rather than fog
      const n = 6
      const dist = mb.amount * dw * 0.06
      const rad = (mb.angle * Math.PI) / 180
      const keep = ctx.globalAlpha
      ctx.globalAlpha = keep / n
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1) - 0.5
        ctx.drawImage(
          source,
          cropX,
          cropY,
          cropW,
          cropH,
          -dw / 2 + Math.cos(rad) * dist * k,
          -dh / 2 + Math.sin(rad) * dist * k,
          dw,
          dh,
        )
      }
      ctx.globalAlpha = keep
    } else {
      ctx.drawImage(source, cropX, cropY, cropW, cropH, -dw / 2, -dh / 2, dw, dh)
    }
  }

  if (asset.kind === 'video') {
    const v = el as HTMLVideoElement
    if (v.readyState >= 2) drawIt(v)
  } else if (isGif(asset)) {
    // an animated GIF must follow the clip's own source time, not wall clock time,
    // so speed, a speed curve and reverse reach it the way they reach a video
    const source = gifSource(asset.id, asset.blob)
    const bitmap = source ? frameAt(source, sourceTime(clip, time) * 1000) : null
    drawIt(bitmap || el)
  } else {
    drawIt(el)
  }
  ctx.filter = 'none'
  if (clip.effect && clip.effect.kind !== 'none') {
    ctx.save()
    applyClipEffect(ctx, clip.effect, dw, dh, time, { el, sx: cropX, sy: cropY, sw: cropW, sh: cropH })
    ctx.restore()
  }
  applyGrade(ctx, filters, dw, dh, alpha, {
    el,
    sx: cropX,
    sy: cropY,
    sw: cropW,
    sh: cropH,
    dx: -dw / 2,
    dy: -dh / 2,
    dw,
    dh,
  })
  const frameWheels = wheelsAt(clip, time - clip.start)
  if (frameWheels && wheelsActive(frameWheels)) gradeRect(ctx, transformedBox(ctx, dw, dh), frameWheels)
  // curves run last, over the clip's own box, in the same device pixels the grade used
  if (clip.lut) applyLut(ctx, transformedBox(ctx, dw, dh), toLut3D(clip.lut), clip.lut.amount ?? 1)
  if (curvesActive(clip.curves)) applyCurves(ctx, transformedBox(ctx, dw, dh), clip.curves!)
  ctx.restore()

  if (filters.vignette > 0) {
    ctx.save()
    ctx.globalAlpha = filters.vignette * 0.85 * alpha
    const grad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.72)
    grad.addColorStop(0, 'rgba(0,0,0,0)')
    grad.addColorStop(1, 'rgba(0,0,0,1)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
  }
}


/** Colour grade that CSS filters cannot express: bloom, lifted blacks, split toning and a flat cast. */
export function applyGrade(
  ctx: CanvasRenderingContext2D,
  f: Filters,
  w: number,
  h: number,
  alpha: number,
  source?: { el: CanvasImageSource; sx: number; sy: number; sw: number; sh: number; dx: number; dy: number; dw: number; dh: number },
) {
  if (f.bloom > 0 && source) {
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = Math.min(1, f.bloom) * 0.85 * alpha
    ctx.filter = `blur(${Math.max(1, w * 0.018)}px) brightness(1.15)`
    try {
      ctx.drawImage(source.el, source.sx, source.sy, source.sw, source.sh, source.dx, source.dy, source.dw, source.dh)
    } catch {
      /* source not ready */
    }
    ctx.restore()
  }
  if (f.lift > 0) {
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = Math.min(1, f.lift) * 0.32 * alpha
    ctx.filter = 'none'
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(-w / 2, -h / 2, w, h)
    ctx.restore()
  }
  if (f.split > 0) {
    const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
    g.addColorStop(0, 'hsl(32 90% 62%)')
    g.addColorStop(0.5, 'rgba(255,255,255,0)')
    g.addColorStop(1, `hsl(${f.splitHue} 85% 55%)`)
    ctx.save()
    ctx.globalCompositeOperation = 'soft-light'
    ctx.globalAlpha = Math.min(1, f.split) * alpha
    ctx.filter = 'none'
    ctx.fillStyle = g
    ctx.fillRect(-w / 2, -h / 2, w, h)
    ctx.restore()
  }
  if (f.tintAmount > 0) {
    ctx.save()
    ctx.globalCompositeOperation = f.tintMode || 'multiply'
    ctx.globalAlpha = Math.min(1, f.tintAmount) * alpha
    ctx.filter = 'none'
    ctx.fillStyle = f.tintColor
    ctx.fillRect(-w / 2, -h / 2, w, h)
    ctx.restore()
  }
  if (f.tint2Amount > 0) {
    ctx.save()
    ctx.globalCompositeOperation = f.tint2Mode || 'screen'
    ctx.globalAlpha = Math.min(1, f.tint2Amount) * alpha
    ctx.filter = 'none'
    ctx.fillStyle = f.tint2Color
    ctx.fillRect(-w / 2, -h / 2, w, h)
    ctx.restore()
  }
}

function previousClip(project: Project, trackId: string, start: number): Clip | null {
  const list = clipsOnTrack(project, trackId).filter((c) => c.start + c.duration <= start + 0.001)
  return list.length ? list[list.length - 1] : null
}

function halfPlane(ux: number, uy: number, p: number, offset = 0) {
  return (ctx: CanvasRenderingContext2D, W: number, H: number) => {
    const L = Math.abs(ux) * W + Math.abs(uy) * H
    const k = -L / 2 + Math.max(0, Math.min(1, p + offset)) * L
    const nx = -uy
    const ny = ux
    const far = L * 2
    const cx = W / 2
    const cy = H / 2
    ctx.moveTo(cx + ux * k - nx * far, cy + uy * k - ny * far)
    ctx.lineTo(cx + ux * (k + far * 2) - nx * far, cy + uy * (k + far * 2) - ny * far)
    ctx.lineTo(cx + ux * (k + far * 2) + nx * far, cy + uy * (k + far * 2) + ny * far)
    ctx.lineTo(cx + ux * k + nx * far, cy + uy * k + ny * far)
    ctx.closePath()
  }
}

function circleClip(p: number) {
  return (ctx: CanvasRenderingContext2D, W: number, H: number) => {
    const r = (Math.hypot(W, H) / 2) * Math.max(0, Math.min(1, p))
    ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2)
  }
}

function wedgeClip(startDeg: number, p: number) {
  return (ctx: CanvasRenderingContext2D, W: number, H: number) => {
    const r = Math.hypot(W, H)
    const a0 = (startDeg * Math.PI) / 180
    ctx.moveTo(W / 2, H / 2)
    ctx.arc(W / 2, H / 2, r, a0, a0 + Math.PI * 2 * Math.max(0, Math.min(1, p)))
    ctx.closePath()
  }
}

function blindsClip(axis: 'x' | 'y', count: number, p: number) {
  return (ctx: CanvasRenderingContext2D, W: number, H: number) => {
    const n = Math.max(1, count)
    const size = axis === 'x' ? H / n : W / n
    for (let i = 0; i < n; i++) {
      const q = Math.max(0, Math.min(1, p * n - i))
      if (q <= 0) continue
      if (axis === 'x') ctx.rect(0, i * size, W * q, size)
      else ctx.rect(i * size, 0, size, H * q)
    }
  }
}

function splitClip(axis: 'x' | 'y', dir: 'in' | 'out', p: number) {
  return (ctx: CanvasRenderingContext2D, W: number, H: number) => {
    const q = Math.max(0, Math.min(1, p))
    if (dir === 'out') {
      const half = (1 - q) / 2
      if (axis === 'x') {
        ctx.rect(0, 0, W * half, H)
        ctx.rect(W - W * half, 0, W * half, H)
      } else {
        ctx.rect(0, 0, W, H * half)
        ctx.rect(0, H - H * half, W, H * half)
      }
      return
    }
    if (axis === 'x') ctx.rect(W / 2 - (W / 2) * q, 0, W * q, H)
    else ctx.rect(0, H / 2 - (H / 2) * q, W, H * q)
  }
}

function checkerClip(count: number, p: number) {
  return (ctx: CanvasRenderingContext2D, W: number, H: number) => {
    const n = Math.max(2, count)
    const cw = W / n
    const ch = H / n
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const phase = ((x + y) % 2) * 0.5
        const q = Math.max(0, Math.min(1, (p - phase) * 2))
        if (q <= 0) continue
        ctx.rect(x * cw, y * ch, cw * q, ch * q)
      }
    }
  }
}

/**
 * One interpreter for the whole transition library. A transition is a primitive
 * plus numbers, so a hundred of them share this code instead of a hundred cases.
 */
let featherScratch: HTMLCanvasElement | null = null

/**
 * Draws a clip, then keeps only what its mask keeps. A feathered mask has to soften
 * the edge, which a clip path cannot do, so the clip is drawn aside and the blurred
 * shape is composited into it before it lands on the frame.
 */
function drawVisual(
  ctx: CanvasRenderingContext2D,
  project: Project,
  clip: Clip,
  assets: Record<string, MediaAsset>,
  pool: ElementPool,
  time: number,
  W: number,
  H: number,
  opts: DrawOpts = {},
) {
  const mask = maskAt(clip, time - clip.start)
  const feather = mask && mask.shape !== 'none' ? Math.max(0, Math.min(0.25, mask.feather || 0)) : 0
  if (feather <= 0) {
    drawVisualInner(ctx, project, clip, assets, pool, time, W, H, opts)
    return
  }
  if (!featherScratch) featherScratch = document.createElement('canvas')
  const scratch = featherScratch
  if (scratch.width !== W || scratch.height !== H) {
    scratch.width = W
    scratch.height = H
  }
  const sctx = scratch.getContext('2d')!
  sctx.setTransform(1, 0, 0, 1, 0, 0)
  sctx.clearRect(0, 0, W, H)
  drawVisualInner(sctx, project, clip, assets, pool, time, W, H, opts)
  sctx.save()
  sctx.globalCompositeOperation = 'destination-in'
  const px = Math.round(feather * Math.min(W, H) * 0.5)
  sctx.filter = px > 0 ? `blur(${px}px)` : 'none'
  sctx.fillStyle = '#ffffff'
  sctx.beginPath()
  maskPath(sctx, mask, W, H)
  sctx.fill(mask.invert ? 'evenodd' : 'nonzero')
  sctx.restore()
  ctx.drawImage(scratch, 0, 0)
}

function drawTransition(
  ctx: CanvasRenderingContext2D,
  project: Project,
  track: Track,
  clip: Clip,
  assets: Record<string, MediaAsset>,
  pool: ElementPool,
  time: number,
  W: number,
  H: number,
  trans: Transition,
) {
  const prev = previousClip(project, track.id, clip.start)
  const raw = Math.max(0, Math.min(1, (time - clip.start) / Math.max(0.001, trans.duration)))
  const spec = transitionSpec(trans.type)
  const e = easeValue(raw, spec?.ease)
  const drawIn = (opts: DrawOpts) => drawVisual(ctx, project, clip, assets, pool, time, W, H, opts)

  if (!prev) {
    drawIn({ alpha: e })
    return
  }
  // the previous clip holds its final frame while the new one comes in
  const holdTime = prev.start + prev.duration - 0.001
  const drawPrev = (opts: DrawOpts) => drawVisual(ctx, project, prev, assets, pool, holdTime, W, H, opts)

  if (!spec) {
    drawPrev({ alpha: 1 - e })
    drawIn({ alpha: e })
    return
  }

  const rad = ((spec.angle ?? 0) * Math.PI) / 180
  const ux = Math.cos(rad)
  const uy = Math.sin(rad)
  const spin = spec.dir === 'ccw' ? -1 : 1

  switch (spec.kind) {
    case 'fade':
      drawPrev({ alpha: 1 - e })
      drawIn({ alpha: e })
      break
    case 'blur': {
      const b = spec.blur ?? 12
      drawPrev({ filterExtra: `blur(${e * b}px)` })
      drawIn({ alpha: e })
      break
    }
    case 'slide':
      drawPrev({})
      drawIn({ dx: ux * W * (1 - e), dy: uy * H * (1 - e) })
      break
    case 'push':
      drawPrev({ dx: -ux * W * e, dy: -uy * H * e })
      drawIn({ dx: ux * W * (1 - e), dy: uy * H * (1 - e) })
      break
    case 'whip': {
      const b = spec.blur ?? 14
      drawPrev({ dx: -ux * W * e, dy: -uy * H * e, filterExtra: `blur(${e * b}px)` })
      drawIn({ dx: ux * W * (1 - e), dy: uy * H * (1 - e), filterExtra: `blur(${(1 - e) * b}px)` })
      break
    }
    case 'wipe':
      drawPrev({})
      drawIn({ clipFn: halfPlane(ux, uy, e, spec.offset ?? 0) })
      break
    case 'zoom': {
      const s = spec.strength ?? 0.4
      if (spec.dir === 'out') {
        drawPrev({ alpha: 1 - e })
        drawIn({ alpha: e, extraScale: 1 + s * (1 - e) })
      } else {
        drawPrev({ alpha: 1 - e, extraScale: 1 + s * e })
        drawIn({ alpha: e, extraScale: 1 - s + s * e })
      }
      break
    }
    case 'rotate': {
      const a = (spec.angle ?? 20) * spin
      drawPrev({ alpha: 1 - e })
      drawIn({ alpha: e, rotateExtra: a * (1 - e) })
      break
    }
    case 'swing': {
      const a = (spec.angle ?? 20) * spin
      drawPrev({ alpha: 1 - e, rotateExtra: -a * e * 0.6 })
      drawIn({ alpha: e, rotateExtra: a * (1 - e) })
      break
    }
    case 'flip': {
      drawPrev({ alpha: 1 - e })
      if (spec.axis === 'y') drawIn({ scaleY: Math.max(0.001, e) })
      else drawIn({ scaleX: Math.max(0.001, e) })
      break
    }
    case 'stretch':
      drawPrev({})
      if (spec.axis === 'y') drawIn({ scaleY: Math.max(0.001, e) })
      else drawIn({ scaleX: Math.max(0.001, e) })
      break
    case 'iris':
      drawPrev({})
      drawIn({ clipFn: circleClip(spec.mode === 'close' ? 1 - e : e) })
      break
    case 'clock':
      drawPrev({})
      drawIn({ clipFn: wedgeClip(spec.start ?? 0, e) })
      break
    case 'blinds':
      drawPrev({})
      drawIn({ clipFn: blindsClip(spec.axis === 'y' ? 'y' : 'x', spec.count ?? 6, e) })
      break
    case 'split':
      drawPrev({})
      drawIn({ clipFn: splitClip(spec.axis === 'y' ? 'y' : 'x', spec.dir === 'out' ? 'out' : 'in', e) })
      break
    case 'checker':
      drawPrev({})
      drawIn({ clipFn: checkerClip(spec.count ?? 6, e) })
      break
    case 'glitch': {
      const n = Math.max(2, spec.slices ?? 5)
      drawPrev({ alpha: 1 - e })
      for (let i = 0; i < n; i++) {
        const y = (H / n) * i
        const jitter = Math.sin((i + 1) * 12.9898 + e * 40) * W * 0.09 * (1 - e)
        drawIn({ clipRect: { x: 0, y, w: W, h: H / n + 1 }, dx: jitter, alpha: Math.min(1, 0.4 + e) })
      }
      break
    }
    case 'drop':
      drawPrev({})
      drawIn({ dx: ux * W * (1 - e), dy: uy * H * (1 - e) })
      break
    default:
      drawPrev({ alpha: 1 - e })
      drawIn({ alpha: e })
  }
}

export function drawBackground(ctx: CanvasRenderingContext2D, project: Project, assets: Record<string, MediaAsset>, pool: ElementPool, time: number, W: number, H: number) {
  if (project.background.type === 'blur') {
    const videoTrack = project.tracks.find((t) => t.kind === 'video')
    const clip = videoTrack ? activeClipOnTrack(project, videoTrack.id, time) : null
    const asset = clip?.assetId ? assets[clip.assetId] : undefined
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, W, H)
    if (asset) {
      const el = asset.kind === 'image' ? pool.image(asset) : asset.kind === 'video' ? pool.video(asset) : null
      if (el) {
        const sw = asset.kind === 'image' ? (el as HTMLImageElement).naturalWidth : (el as HTMLVideoElement).videoWidth
        const sh = asset.kind === 'image' ? (el as HTMLImageElement).naturalHeight : (el as HTMLVideoElement).videoHeight
        if (sw && sh && (asset.kind === 'image' || (el as HTMLVideoElement).readyState >= 2)) {
          const cover = Math.max(W / sw, H / sh) * 1.25
          ctx.save()
          ctx.filter = `blur(${project.background.blur}px)`
          ctx.globalAlpha = 0.9
          ctx.drawImage(el, (W - sw * cover) / 2, (H - sh * cover) / 2, sw * cover, sh * cover)
          ctx.restore()
        }
      }
    }
    return
  }
  ctx.fillStyle = project.background.color
  ctx.fillRect(0, 0, W, H)
}

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  project: Project,
  assets: Record<string, MediaAsset>,
  pool: ElementPool,
  time: number,
  scale = 1,
) {
  const { w: W, h: H } = frameSize(project)
  frameLayout.clear()
  ctx.save()
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, W, H)
  drawBackground(ctx, project, assets, pool, time, W, H)

  const order = [...project.tracks].reverse()
  for (const track of order) {
    if (track.hidden || track.kind === 'audio') continue
    const clip = activeClipOnTrack(project, track.id, time)
    if (!clip) continue
    const trans = clip.transitionIn
    if (trans && trans.type !== 'none' && trans.duration > 0 && time < clip.start + trans.duration) {
      drawTransition(ctx, project, track, clip, assets, pool, time, W, H, trans)
    } else if (clip.type === 'adjustment') {
      applyAdjustmentLayer(ctx, clip, time)
    } else {
      drawVisual(ctx, project, clip, assets, pool, time, W, H, {})
    }
  }
  applyProjectLook(ctx, project)
  drawGrain(ctx, W, H, scale)
  drawWatermark(ctx, project, assets, pool, W, H)
  ctx.restore()
}

/** a tiled noise texture at very low alpha: one canvas built once, stamped over the frame */
let paperTile: HTMLCanvasElement | null = null
function paperPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (!paperTile && typeof document !== 'undefined') {
    const c = document.createElement('canvas')
    c.width = 128
    c.height = 128
    const g = c.getContext('2d')
    if (!g) return null
    const img = g.createImageData(128, 128)
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 120 + Math.random() * 60
      img.data[i] = v
      img.data[i + 1] = v
      img.data[i + 2] = v
      img.data[i + 3] = 255
    }
    g.putImageData(img, 0, 0)
    paperTile = c
  }
  return paperTile ? ctx.createPattern(paperTile, 'repeat') : null
}

function drawGrain(ctx: CanvasRenderingContext2D, W: number, H: number, scale: number) {
  const pat = paperPattern(ctx)
  if (!pat) return
  ctx.save()
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.globalAlpha = 0.05
  ctx.globalCompositeOperation = 'overlay'
  ctx.fillStyle = pat
  ctx.fillRect(0, 0, W, H)
  ctx.restore()
}

/**
 * A project-wide look: the grade an adjustment layer runs, applied once to the
 * finished frame so it covers every track at every moment, and the exporter gets
 * it for free because it draws through drawFrame too.
 */
function applyProjectLook(ctx: CanvasRenderingContext2D, project: Project) {
  const look = project.look
  if (!look || look.amount <= 0) return
  const cw = ctx.canvas.width
  const ch = ctx.canvas.height
  if (!cw || !ch) return
  const f = blendLook(NEUTRAL_LOOK, look.filters, look.amount)
  const css = filtersCss(f)
  const graded = f.bloom > 0.001 || f.lift > 0.001 || f.split > 0.001 || f.tintAmount > 0.001 || f.tint2Amount > 0.001 || f.vignette > 0.001
  if (css === 'none' && !graded) return
  const tmp = document.createElement('canvas')
  tmp.width = cw
  tmp.height = ch
  const tctx = tmp.getContext('2d')
  if (!tctx) return
  tctx.drawImage(ctx.canvas, 0, 0)
  const source = { el: tmp as CanvasImageSource, sx: 0, sy: 0, sw: cw, sh: ch, dx: 0, dy: 0, dw: cw, dh: ch }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.clearRect(0, 0, cw, ch)
  ctx.filter = css
  ctx.drawImage(tmp, 0, 0)
  ctx.filter = 'none'
  applyGrade(ctx, f, cw, ch, 1, source)
  ctx.restore()
}

/** Seeks every element the frame needs so an export frame is exact. */
/**
 * Waits for the still images visible at `time` to decode. prepareFrame only seeks video,
 * so a one-shot capture of a cold project would otherwise draw an empty frame.
 */
export async function warmImages(
  project: Project,
  assets: Record<string, MediaAsset>,
  pool: ElementPool,
  time: number,
): Promise<void> {
  const jobs: Promise<unknown>[] = []
  for (const track of project.tracks) {
    if (track.hidden || track.kind === 'audio') continue
    const clip = activeClipOnTrack(project, track.id, time)
    if (!clip?.assetId) continue
    const asset = assets[clip.assetId]
    if (asset?.kind !== 'image') continue
    const el = pool.image(asset)
    // an image that already loaded will not fire 'load' again, so only wait when it is not ready
    if (!pool.ready(asset)) jobs.push(waitReady(el, 4000))
  }
  await Promise.all(jobs)
}

export async function prepareFrame(
  project: Project,
  assets: Record<string, MediaAsset>,
  pool: ElementPool,
  time: number,
  seek: (el: HTMLMediaElement, t: number) => Promise<void>,
) {
  const jobs: Promise<unknown>[] = []
  for (const track of project.tracks) {
    if (track.hidden || track.kind === 'audio') continue
    const clip = activeClipOnTrack(project, track.id, time)
    if (!clip || !clip.assetId) continue
    const asset = assets[clip.assetId]
    if (!asset || asset.kind !== 'video') continue
    const el = pool.video(asset)
    const t = sourceTime(clip, time)
    jobs.push(seek(el, t))
    const trans = clip.transitionIn
    if (trans && trans.type !== 'none' && time < clip.start + trans.duration) {
      const prev = previousClip(project, track.id, clip.start)
      if (prev?.assetId) {
        const pa = assets[prev.assetId]
        if (pa?.kind === 'video') jobs.push(seek(pool.video(pa), prev.start + prev.duration - 0.001))
      }
    }
  }
  await Promise.all(jobs)
}

/**
 * Clip effects: a structural pass over the clip's own rectangle, separate from
 * the colour grade. Each one is a primitive with an amount, drawn in the clip's
 * local space so it follows the clip's transform.
 */
/** An adjustment clip grades and effects whatever is already drawn under it. */
function applyAdjustmentLayer(
  ctx: CanvasRenderingContext2D,
  clip: Clip,
  time: number,
) {
  const cw = ctx.canvas.width
  const ch = ctx.canvas.height
  if (!cw || !ch) return
  const tmp = document.createElement('canvas')
  tmp.width = cw
  tmp.height = ch
  const tctx = tmp.getContext('2d')
  if (!tctx) return
  tctx.drawImage(ctx.canvas, 0, 0)
  const source = { el: tmp as CanvasImageSource, sx: 0, sy: 0, sw: cw, sh: ch, dx: 0, dy: 0, dw: cw, dh: ch }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.clearRect(0, 0, cw, ch)
  const frameFilters = filtersAt(clip, time - clip.start)
  const css = filtersCss(frameFilters)
  ctx.filter = css
  ctx.drawImage(tmp, 0, 0)
  ctx.filter = 'none'
  if (clip.effect && clip.effect.kind !== 'none') {
    applyClipEffect(ctx, clip.effect, cw, ch, time, { el: tmp as CanvasImageSource, sx: 0, sy: 0, sw: cw, sh: ch })
  }
  applyGrade(ctx, frameFilters, cw, ch, 1, source)
  const frameWheels2 = wheelsAt(clip, time - clip.start)
  if (frameWheels2 && wheelsActive(frameWheels2)) gradeRect(ctx, { x: 0, y: 0, w: cw, h: ch }, frameWheels2)
  const hsl = hslAt(clip, time - clip.start) || hslOf(clip)
  if (hslActive(hsl)) {
    // GPU first, and the same shader runs in the exporter; the CPU pass is the fallback
    if (hslPass(ctx, hsl) === null) applyHsl(ctx, hsl)
  }
  ctx.restore()
}

/** 128 px of mid-grey noise, rebuilt only when the frame seed changes: overlay
    leaves flat mid-grey untouched and pushes everything else up or down. */
let grainCache: { seed: number; tile: HTMLCanvasElement } | null = null
function grainTile(seed: number): HTMLCanvasElement {
  if (grainCache && grainCache.seed === seed) return grainCache.tile
  const size = 128
  const tile = document.createElement('canvas')
  tile.width = size
  tile.height = size
  const ctx = tile.getContext('2d')
  if (ctx) {
    const img = ctx.createImageData(size, size)
    let s = (seed * 2654435761) % 4294967296
    for (let i = 0; i < img.data.length; i += 4) {
      s = (s * 1664525 + 1013904223) % 4294967296
      const n = s / 4294967296
      // clustered a little toward mid-grey so the pattern reads as film, not static
      const v = 128 + (n - 0.5) * (n > 0.5 ? 150 : 110)
      img.data[i] = v
      img.data[i + 1] = v
      img.data[i + 2] = v
      img.data[i + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
  }
  grainCache = { seed, tile }
  return tile
}

/** Where each clip landed in frame space on the last draw. The preview's drag
    handles read this instead of re-deriving the geometry, so a handle can never
    disagree with the pixels under it. */
export interface ClipBox {
  cx: number
  cy: number
  w: number
  h: number
  rot: number
}
export const frameLayout = new Map<string, ClipBox>()

export function applyClipEffect(
  ctx: CanvasRenderingContext2D,
  effect: ClipEffect,
  w: number,
  h: number,
  time: number,
  source: { el: CanvasImageSource; sx: number; sy: number; sw: number; sh: number } | null,
) {
  const a = Math.max(0, Math.min(1, effect.amount))
  if (effect.kind === 'none' || a <= 0) return
  const seed = Math.floor(time * 24)
  const rand = (i: number) => {
    const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453
    return x - Math.floor(x)
  }
  ctx.save()
  ctx.filter = 'none'
  switch (effect.kind) {
    case 'grain': {
      // film grain is a full-frame texture, not a sprinkle of dots: a tiled noise
      // pattern over the whole picture at overlay, one tile per frame seed, so the
      // cost stays a single fillRect at any frame size
      const tile = grainTile(seed)
      const pattern = ctx.createPattern(tile, 'repeat')
      if (pattern) {
        ctx.globalCompositeOperation = 'overlay'
        ctx.globalAlpha = 0.55 * a
        ctx.fillStyle = pattern
        ctx.fillRect(-w / 2, -h / 2, w, h)
        // a touch of plain contrast keeps the grain visible on flat colour
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = 0.10 * a
        ctx.fillStyle = pattern
        ctx.fillRect(-w / 2, -h / 2, w, h)
      }
      break
    }
    case 'scanlines': {
      const step = Math.max(2, Math.round(6 - a * 4))
      ctx.globalAlpha = 0.10 + a * 0.28
      ctx.fillStyle = '#000000'
      for (let y = -h / 2; y < h / 2; y += step) ctx.fillRect(-w / 2, y, w, 1)
      break
    }
    case 'vhs': {
      if (source) {
        ctx.globalCompositeOperation = 'screen'
        ctx.globalAlpha = 0.25 * a
        ctx.fillStyle = '#ff0033'
        ctx.fillRect(-w / 2 - a * 6, -h / 2, w, h)
        ctx.fillStyle = '#00ffe0'
        ctx.fillRect(-w / 2 + a * 6, -h / 2, w, h)
      }
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 0.10 + a * 0.30
      ctx.fillStyle = '#000000'
      for (let y = -h / 2; y < h / 2; y += 3) ctx.fillRect(-w / 2, y, w, 1)
      const bandY = ((time * 220) % (h + 80)) - h / 2 - 40
      ctx.globalAlpha = 0.10 * a
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(-w / 2, bandY, w, 24)
      break
    }
    case 'glitch': {
      if (source) {
        const slices = Math.round(3 + a * 7)
        for (let i = 0; i < slices; i++) {
          const sy = source.sy + (source.sh / slices) * i
          const sh = source.sh / slices
          const dy = -h / 2 + (h / slices) * i
          const dx = (rand(i) - 0.5) * w * 0.25 * a
          ctx.globalAlpha = 0.85
          try {
            ctx.drawImage(source.el, source.sx, sy, source.sw, sh, dx - w / 2, dy, w, sh * (h / source.sh))
          } catch {
            /* source not ready */
          }
        }
      }
      break
    }
    case 'lightleak': {
      const g = ctx.createRadialGradient(-w * 0.35, -h * 0.3, 0, -w * 0.35, -h * 0.3, Math.max(w, h) * 0.9)
      g.addColorStop(0, `rgba(255,140,40,${0.55 * a})`)
      g.addColorStop(0.45, `rgba(255,90,40,${0.18 * a})`)
      g.addColorStop(1, 'rgba(255,60,0,0)')
      ctx.globalCompositeOperation = 'screen'
      ctx.fillStyle = g
      ctx.fillRect(-w / 2, -h / 2, w, h)
      break
    }
    case 'halation': {
      if (source) {
        ctx.globalCompositeOperation = 'screen'
        ctx.globalAlpha = 0.35 * a
        ctx.filter = `blur(${Math.max(2, w * 0.012)}px) brightness(1.2)`
        try {
          ctx.drawImage(source.el, source.sx, source.sy, source.sw, source.sh, -w / 2, -h / 2, w, h)
        } catch {
          /* source not ready */
        }
      }
      break
    }
    case 'flicker': {
      const f = 0.5 + 0.5 * Math.sin(time * 22)
      ctx.globalAlpha = 0.10 * a + 0.22 * a * f
      ctx.fillStyle = '#000000'
      ctx.fillRect(-w / 2, -h / 2, w, h)
      break
    }
    default:
      break
  }
  ctx.restore()
}
