import React from 'react'
import { useEditor } from '../../store'
import { useT } from '../../i18n'
import { Slider } from '../ui'
import { LOOK_PRESETS, filtersForPreset } from '../../lib/look'
import { Field } from './panels'

/**
 * The phone's Look tool: one grade over the whole project, the same controls the
 * desktop inspector shows when no clip is selected.
 */
export default function LookPanel() {
  const t = useT()
  const look = useEditor((s) => s.project.look)
  const setLook = useEditor((s) => s.setLook)
  const active = look?.preset || 'none'
  const amount = look?.amount ?? 1

  return (
    <div className="pb-3">
      <Field label={t('look.title')} value={t(LOOK_PRESETS.find((p) => p.id === active)?.labelKey as any)}>
        <div className="flex flex-wrap gap-1.5">
          {LOOK_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => setLook({ preset: p.id, filters: filtersForPreset(p.id), amount })}
              className={`rounded-full px-3 py-1.5 text-[12px] ${
                active === p.id ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300'
              }`}
            >
              {t(p.labelKey as any)}
            </button>
          ))}
        </div>
      </Field>
      <Slider
        label={t('look.amount')}
        min={0}
        max={100}
        step={1}
        value={Math.round(amount * 100)}
        onChange={(v) => setLook({ amount: v / 100 })}
      />
    </div>
  )
}
