import { useEditor } from '../../store'
import { Slider } from '../ui'
import MotionCurve from './MotionCurve'
import { isAnimated, putKeyframe, valueAt } from '../../lib/animate'
import type { Clip } from '../../types'

/**
 * A filter slider that can carry keyframes. Once the property is animated the
 * slider shows the value at the playhead and writes a keyframe there, which is
 * what people expect from CapCut; before that it edits the clip's static value.
 */
export default function AnimatedSlider({
  clip,
  path,
  label,
  min,
  max,
  step = 0.01,
  value: staticValue,
  onChange: setStatic,
}: {
  clip: Clip
  /** property path, such as "filters.brightness" or "mask.x" */
  path: string
  label: string
  min: number
  max: number
  step?: number
  /** the clip's own value for this property when it is not animated */
  value: number
  /** how to write that value when it is not animated */
  onChange: (v: number) => void
}) {
  const time = useEditor((s) => s.time)
  const updateClip = useEditor((s) => s.updateClip)
  const local = Math.max(0, Math.min(clip.duration, time - clip.start))
  const animated = isAnimated(clip, path)
  const value = animated ? valueAt(clip, path, local, staticValue) : staticValue
  const keyed = animated && !!clip.anim?.[path]?.some((k) => Math.abs(k.time - local) < 0.02)

  const setValue = (v: number) => {
    if (!animated) {
      setStatic(v)
      return
    }
    updateClip(clip.id, { anim: putKeyframe(clip, path, { time: local, value: v, ease: 'inOut' }) })
  }

  const toggleKey = () => {
    const list = clip.anim?.[path] || []
    if (keyed) {
      const next = list.filter((k) => Math.abs(k.time - local) >= 0.02)
      const anim = { ...(clip.anim || {}) }
      if (next.length) anim[path] = next
      else delete anim[path]
      updateClip(clip.id, { anim })
      return
    }
    updateClip(clip.id, { anim: putKeyframe(clip, path, { time: local, value, ease: 'inOut' }) })
  }

  const diamond = (
    <button
      onClick={toggleKey}
      title={keyed ? 'Remove keyframe' : 'Add keyframe'}
      aria-label={keyed ? 'remove-keyframe' : 'add-keyframe'}
      data-keyed={keyed ? '1' : '0'}
      data-animated={animated ? '1' : '0'}
      className={`rounded p-1 ${keyed ? 'text-accent' : animated ? 'text-neutral-300' : 'text-neutral-600 hover:text-neutral-300'}`}
    >
      <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden>
        <path d="M6 1 11 6 6 11 1 6z" fill={keyed ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.2" />
      </svg>
    </button>
  )

  return (
    <div>
      <Slider label={label} min={min} max={max} step={step} value={value} onChange={setValue} trailing={diamond} />
      {animated && <MotionCurve clip={clip} path={path} />}
    </div>
  )
}
