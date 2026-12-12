import React from 'react'
import { useEditor } from '../../store'
import { useT } from '../../i18n'
import { Color, Slider } from '../ui'
import { ASPECTS, type AspectKey } from '../../types'
import { Field } from './panels'

/**
 * The phone's Canvas tool: the frame shape and what fills the empty space
 * around a clip. CapCut phone splits this into Ratio and Background; on a
 * 390 px sheet one panel with both is easier to reach than two tools.
 */
export default function CanvasPanel() {
  const t = useT()
  const project = useEditor((s) => s.project)
  const setAspect = useEditor((s) => s.setAspect)
  const setBackground = useEditor((s) => s.setBackground)

  return (
    <div className="pb-3">
      <Field label={t('insp.aspect')} value={`${ASPECTS[project.aspect].w}×${ASPECTS[project.aspect].h}`}>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(ASPECTS) as AspectKey[]).map((key) => (
            <button
              key={key}
              onClick={() => setAspect(key)}
              dir="ltr"
              className={`rounded-full px-3 py-1.5 text-[12px] ${
                project.aspect === key ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300'
              }`}
            >
              {key}
            </button>
          ))}
        </div>
      </Field>

      <Field label={t('insp.background')}>
        <div className="flex gap-1.5">
          {(['color', 'blur'] as const).map((type) => (
            <button
              key={type}
              onClick={() => setBackground({ type })}
              className={`rounded-full px-3 py-1.5 text-[12px] ${
                project.background.type === type ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300'
              }`}
            >
              {type === 'color' ? t('cv.solid') : t('cv.blurVideo')}
            </button>
          ))}
        </div>
      </Field>

      {project.background.type === 'color' ? (
        <>
          <Color label={t('insp.colour')} value={project.background.color} onChange={(v) => setBackground({ color: v })} />
          <div className="flex gap-1.5 px-3 pt-1">
            {['#000000', '#ffffff', '#111827', '#f97316', '#22c55e', '#3b82f6'].map((c) => (
              <button
                key={c}
                onClick={() => setBackground({ color: c })}
                aria-label={c}
                style={{ backgroundColor: c }}
                className={`h-7 w-7 rounded-full border ${project.background.color.toLowerCase() === c ? 'border-accent' : 'border-ink-700'}`}
              />
            ))}
          </div>
        </>
      ) : (
        <Field label={t('insp.blur')} value={`${Math.round(project.background.blur)}`}>
          <Slider min={0} max={80} step={1} value={project.background.blur} onChange={(v) => setBackground({ blur: v })} />
        </Field>
      )}
    </div>
  )
}
