import React, { useEffect, useRef } from 'react'
import type { Filters } from '../types'
import { applyGrade, filtersCss } from '../lib/render'
import { PREVIEW_PHOTO } from './PreviewCard'

const cache = new Map<string, HTMLImageElement>()

/** One look in the filter library: the clip's own frame with that grade painted on a small canvas. */
export default function FilterTile({
  src,
  filters,
  active,
  label,
  onClick,
}: {
  src?: string | null
  filters: Filters
  active: boolean
  label: string
  onClick: () => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const w = 96
    const h = 60
    if (canvas.width !== w) {
      canvas.width = w
      canvas.height = h
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const paint = (img?: HTMLImageElement) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.filter = filtersCss(filters)
      if (img) {
        ctx.drawImage(img, 0, 0, w, h)
      } else {
        const g = ctx.createLinearGradient(0, 0, w, h)
        g.addColorStop(0, '#ff6b1a')
        g.addColorStop(0.55, '#2b2b31')
        g.addColorStop(1, '#7cf9ff')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, w, h)
      }
      ctx.filter = 'none'
      ctx.save()
      ctx.translate(w / 2, h / 2)
      applyGrade(ctx, filters, w, h, 1, img ? { el: img, sx: 0, sy: 0, sw: img.naturalWidth, sh: img.naturalHeight, dx: -w / 2, dy: -h / 2, dw: w, dh: h } : undefined)
      ctx.restore()
    }
    // a real photograph when the clip has no frame yet, so every look is shown
    // on the same picture and the differences between them read
    const url = src && src.length > 0 ? src : PREVIEW_PHOTO
    let img = cache.get(url)
    if (!img) {
      img = new Image()
      img.src = url
      cache.set(url, img)
    }
    // a broken image throws inside drawImage and takes the whole editor down
    const drawable = () => img.complete && img.naturalWidth > 0
    if (drawable()) paint(img)
    else {
      const onLoad = () => {
        if (drawable()) paint(img)
      }
      img.addEventListener('load', onLoad, { once: true })
      return () => img?.removeEventListener('load', onLoad)
    }
  }, [src, filters])

  return (
    <button
      onClick={onClick}
      className={`min-w-0 overflow-hidden rounded border text-left ${active ? 'border-accent' : 'border-ink-700'}`}
    >
      <canvas ref={ref} className="block h-[44px] w-full max-w-full bg-ink-800" />
      <div className={`truncate px-1 py-0.5 text-[9px] ${active ? 'bg-accent/15 text-accent' : 'bg-ink-800 text-neutral-300'}`}>{label}</div>
    </button>
  )
}
