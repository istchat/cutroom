import React, { useEffect, useRef } from 'react'
import { animFrames } from '../lib/animationTypes'
import type { AnimSpec } from '../lib/animationTypes'
import { PreviewCard, useOnScreen } from './PreviewCard'

const REST = 'translate3d(0%, 0%, 0) scale(1) rotate(0deg)'

/**
 * The animation as a loop of keyframes. The spec's offsets are in project
 * pixels (a 1080-wide frame), so they are turned into percentages of the card
 * and the same curve reads at any card size. The move takes the first 45% of
 * the loop and the card then holds, so the eye sees where it lands before it
 * starts again.
 */
function loopKeyframes(spec: AnimSpec): Keyframe[] {
  const frames = animFrames(spec, 1)
  const keys: Keyframe[] = frames.map((f) => ({
    offset: Math.min(0.45, f.p * 0.45),
    transform: `translate3d(${(f.x ?? 0) / 10.8}%, ${(f.y ?? 0) / 10.8}%, 0) scale(${f.scale ?? 1}) rotate(${f.rotation ?? 0}deg)`,
    opacity: f.opacity ?? 1,
  }))
  keys.push({ offset: 1, transform: REST, opacity: 1 })
  return keys
}

/** One animation in the library, playing on a real photograph so it reads before it is applied. */
export default function AnimCard({
  spec,
  photo,
  label,
  active,
  onClick,
}: {
  spec: AnimSpec
  photo: string
  label: string
  active?: boolean
  onClick: () => void
}) {
  const img = useRef<HTMLImageElement>(null)
  const anim = useRef<Animation | null>(null)

  useEffect(() => {
    const el = img.current
    if (!el || typeof el.animate !== 'function') return
    const a = el.animate(loopKeyframes(spec), { duration: 1900, iterations: Infinity, easing: 'linear' })
    a.pause()
    anim.current = a
    return () => {
      anim.current = null
      a.cancel()
    }
  }, [spec])

  useOnScreen(img, (visible) => {
    const a = anim.current
    if (!a) return
    if (visible) a.play()
    else a.pause()
  })

  return (
    <PreviewCard label={label} active={active} onClick={onClick}>
      <img ref={img} src={photo} alt="" draggable={false} className="h-full w-full object-cover" />
    </PreviewCard>
  )
}
