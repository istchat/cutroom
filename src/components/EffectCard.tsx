import React, { useEffect, useRef } from 'react'
import { applyClipEffect } from '../lib/render'
import type { EffectKind } from '../types'
import { PreviewCard, useOnScreen } from './PreviewCard'

const W = 108
const H = 108

/**
 * One structural effect, drawn on a real photograph with the same function the
 * canvas uses, so what the card shows is what the clip gets. The loop only runs
 * while the card is on screen.
 */
export default function EffectCard({
  kind,
  amount,
  photo,
  label,
  active,
  onClick,
}: {
  kind: EffectKind
  amount: number
  photo: string
  label: string
  active?: boolean
  onClick: () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const running = useRef(false)
  const frame = useRef(0)
  const img = useRef<HTMLImageElement | null>(null)

  useEffect(() => {
    const el = new Image()
    el.src = photo
    img.current = el
    return () => {
      img.current = null
    }
  }, [photo])

  const paint = () => {
    const c = canvas.current
    const source = img.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    if (c.width !== W * 2) {
      c.width = W * 2
      c.height = H * 2
    }
    ctx.setTransform(2, 0, 0, 2, 0, 0)
    ctx.clearRect(0, 0, W, H)
    if (source && source.complete && source.naturalWidth > 0) {
      ctx.drawImage(source, 0, 0, W, H)
      ctx.save()
      ctx.translate(W / 2, H / 2)
      applyClipEffect(ctx, { kind, amount }, W, H, performance.now() / 1000, {
        el: source,
        sx: 0,
        sy: 0,
        sw: source.naturalWidth,
        sh: source.naturalHeight,
      })
      ctx.restore()
    } else {
      ctx.fillStyle = '#16181f'
      ctx.fillRect(0, 0, W, H)
    }
  }

  const tick = () => {
    paint()
    if (running.current) frame.current = requestAnimationFrame(tick)
  }

  useOnScreen(canvas, (visible) => {
    running.current = visible
    if (visible) {
      frame.current = requestAnimationFrame(tick)
    } else {
      cancelAnimationFrame(frame.current)
    }
  })

  useEffect(() => {
    const source = img.current
    if (!source) return
    const redraw = () => paint()
    source.addEventListener('load', redraw)
    paint()
    return () => source.removeEventListener('load', redraw)
  })

  return (
    <PreviewCard label={label} active={active} onClick={onClick}>
      <canvas ref={canvas} className="h-full w-full" style={{ width: '100%', height: '100%' }} />
    </PreviewCard>
  )
}
