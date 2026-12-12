import React, { useState } from 'react'
import { useEditor } from '../../store'
import { useT } from '../../i18n'
import { VELOCITY_PRESETS } from '../../lib/velocity'
import type { Clip } from '../../types'
import { Field } from './panels'

/** One-tap speed ramps; with beats detected the clip slides so the ramp turns on a beat. */
export default function VelocityPanel({ clip }: { clip: Clip }) {
  const t = useT()
  const applyVelocity = useEditor((s) => s.applyVelocity)
  const beats = useEditor((s) => s.project.beats)
  const [note, setNote] = useState<string | null>(null)
  return (
    <div className="pb-3">
      <Field label={t('mt.velocity')} value={note || t('vel.hint', { n: beats?.length || 0 })}>
        <div className="flex flex-wrap gap-1.5">
          {VELOCITY_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => {
                const r = applyVelocity(clip.id, p.id)
                setNote(
                  r && r.offsetMs !== null
                    ? t('vel.snapped', { ms: r.offsetMs })
                    : t('vel.noBeats'),
                )
              }}
              className="rounded-full bg-ink-800 px-3 py-1.5 text-[12px] text-neutral-300 active:bg-ink-700"
            >
              {t(p.labelKey as any)}
            </button>
          ))}
        </div>
      </Field>
      <div className="px-3 text-[11px] leading-relaxed text-neutral-500">{t('vel.note')}</div>
    </div>
  )
}
