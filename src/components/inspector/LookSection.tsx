import React from 'react'
import { useEditor } from '../../store'
import { useT } from '../../i18n'
import { Row, Section, Slider } from '../ui'
import { LOOK_PRESETS, filtersForPreset } from '../../lib/look'

/**
 * The project-wide look: one grade over the finished frame. Kept apart from the
 * per-clip Filters panel on purpose, so it is obvious which one is being edited.
 */
export default function LookSection() {
  const t = useT()
  const look = useEditor((s) => s.project.look)
  const setLook = useEditor((s) => s.setLook)
  const active = look?.preset || 'none'
  const amount = look?.amount ?? 1

  return (
    <Section title={t('look.title')}>
      <Row label={t('look.preset')}>
        <div className="flex flex-wrap gap-1">
          {LOOK_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => setLook({ preset: p.id, filters: filtersForPreset(p.id), amount })}
              className={`rounded-full px-2.5 py-1 text-[11px] ${
                active === p.id ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300 hover:bg-ink-700'
              }`}
            >
              {t(p.labelKey as any)}
            </button>
          ))}
        </div>
      </Row>
      <Slider
        label={t('look.amount')}
        min={0}
        max={100}
        step={1}
        value={Math.round(amount * 100)}
        onChange={(v) => setLook({ amount: v / 100 })}
      />
    </Section>
  )
}
