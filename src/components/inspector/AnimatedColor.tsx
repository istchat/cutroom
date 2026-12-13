import { useEditor } from '../../store'
import { Row } from '../ui'
import { colorAt, isAnimated, putKeyframe } from '../../lib/animate'
import type { Clip } from '../../types'

/**
 * A colour field that can carry keyframes, the colour counterpart of
 * AnimatedSlider. Once the track exists the swatch shows the colour at the
 * playhead and editing writes a keyframe there.
 */
export default function AnimatedColor({
  clip,
  path,
  label,
  value: staticValue,
  onChange: setStatic,
}: {
  clip: Clip
  /** property path, such as "text.color" */
  path: string
  label?: string
  /** the clip's own colour when this path is not animated */
  value: string
  onChange: (v: string) => void
}) {
  const time = useEditor((s) => s.time)
  const updateClip = useEditor((s) => s.updateClip)
  const local = Math.max(0, Math.min(clip.duration, time - clip.start))
  const animated = isAnimated(clip, path)
  const value = animated ? colorAt(clip, path, local, staticValue) : staticValue
  const keyed = animated && !!clip.anim?.[path]?.some((k) => Math.abs(k.time - local) < 0.02)

  const setValue = (v: string) => {
    if (!animated) {
      setStatic(v)
      return
    }
    updateClip(clip.id, { anim: putKeyframe(clip, path, { time: local, value: 0, color: v, ease: 'inOut' }) })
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
    updateClip(clip.id, { anim: putKeyframe(clip, path, { time: local, value: 0, color: value, ease: 'inOut' }) })
  }

  return (
    <Row label={label}>
      <input
        type="color"
        className="h-7 w-9 rounded"
        value={value.startsWith('#') ? value : '#000000'}
        onChange={(e) => setValue(e.target.value)}
        data-testid="anim-colour-swatch"
      />
      <input
        className="flex-1 rounded border border-ink-700 bg-ink-800 px-2 py-1 text-[11px] text-neutral-200 outline-none focus:border-accent"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        dir="ltr"
      />
      <button
        onClick={toggleKey}
        title={keyed ? 'Remove keyframe' : 'Add keyframe'}
        aria-label={keyed ? 'remove-colour-keyframe' : 'add-colour-keyframe'}
        data-keyed={keyed ? '1' : '0'}
        data-animated={animated ? '1' : '0'}
        data-testid="anim-colour-key"
        className={`rounded px-1.5 py-1 text-[10px] ${keyed ? 'text-accent' : animated ? 'text-neutral-300' : 'text-neutral-600 hover:text-neutral-300'}`}
      >
        ◆
      </button>
    </Row>
  )
}
