import React from 'react'
import { Diamond, Plus, Trash2 } from 'lucide-react'
import { useEditor } from '../../store'
import { useT, type StringKey } from '../../i18n'
import type { Clip, Ease } from '../../types'

const EASES: Ease[] = ['inOut', 'linear', 'in', 'out', 'hold']

/**
 * Keyframes on the phone: the list the desktop inspector shows, with the same ease
 * values, so a keyframe made by a long press can be inspected and retimed here.
 */
export function KeyframesPanel({ clip }: { clip: Clip }) {
  const t = useT()
  const time = useEditor((s) => s.time)
  const addKeyframe = useEditor((s) => s.addKeyframe)
  const removeKeyframe = useEditor((s) => s.removeKeyframe)
  const clearKeyframes = useEditor((s) => s.clearKeyframes)
  const updateClip = useEditor((s) => s.updateClip)

  const local = Math.max(0, Math.min(clip.duration, time - clip.start))
  const setEase = (index: number, ease: Ease) =>
    updateClip(clip.id, { keyframes: clip.keyframes.map((k, i) => (i === index ? { ...k, ease } : k)) })

  return (
    <div className="px-3 pb-4 pt-3">
      <div className="flex items-center gap-2 pb-2">
        <button
          data-add-keyframe
          onClick={() => addKeyframe(clip.id, local)}
          className="flex items-center gap-1 rounded-full bg-accent px-3 py-1.5 text-[12px] font-medium text-black"
        >
          <Plus size={13} /> {t('tl.addKeyframe')}
        </button>
        <span className="font-mono text-[11px] text-neutral-500" dir="ltr">
          {local.toFixed(2)}s
        </span>
        <button
          onClick={() => clearKeyframes(clip.id)}
          disabled={!clip.keyframes.length}
          className="ml-auto flex items-center gap-1 rounded-full bg-ink-800 px-3 py-1.5 text-[12px] text-neutral-300 disabled:opacity-40"
        >
          <Trash2 size={12} /> {t('insp.clear')}
        </button>
      </div>

      {clip.keyframes.length === 0 ? (
        <div className="rounded-lg bg-ink-900 px-3 py-4 text-[12px] text-neutral-400">{t('mt.noKeyframes')}</div>
      ) : (
        <div className="space-y-1.5">
          {clip.keyframes.map((k, i) => (
            <div key={i} data-keyframe-row={i} className="rounded-lg bg-ink-900 px-2.5 py-2">
              <div className="flex items-center gap-2">
                <Diamond size={11} className="text-accent" />
                <span className="font-mono text-[11px] text-neutral-200" dir="ltr">
                  {k.time.toFixed(2)}s
                </span>
                <span className="text-[10px] text-neutral-500" dir="ltr">
                  {k.x.toFixed(0)},{k.y.toFixed(0)} · {k.scale.toFixed(2)}× · {k.opacity.toFixed(2)}
                </span>
                <button
                  onClick={() => removeKeyframe(clip.id, i)}
                  aria-label={t('mt.delete')}
                  className="ml-auto rounded p-1 text-neutral-500 active:bg-ink-800"
                >
                  <Trash2 size={12} />
                </button>
              </div>
              <div className="mt-1.5 flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {EASES.map((e) => (
                  <button
                    key={e}
                    data-ease={e}
                    onClick={() => setEase(i, e)}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] ${
                      (k.ease || 'inOut') === e ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300'
                    }`}
                  >
                    {t(('ease.' + e) as StringKey)}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
