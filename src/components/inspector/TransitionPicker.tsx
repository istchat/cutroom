import React from 'react'
import { TRANSITION_GROUPS } from '../../lib/transitions'
import { useT, type StringKey } from '../../i18n'

/** The transition library: 100+ entries grouped by family, one chip each. */
export default function TransitionPicker({
  value,
  onPick,
}: {
  value: string
  onPick: (id: string | null) => void
}) {
  const t = useT()
  const chip = (active: boolean) =>
    `rounded border px-2 py-1 text-[10px] ${active ? 'border-accent bg-accent/15 text-accent' : 'border-ink-700 bg-ink-800 text-neutral-300'}`

  return (
    <div className="mb-1 max-h-[32vh] w-full overflow-x-hidden overflow-y-auto pe-0.5">
      <button onClick={() => onPick(null)} className={`mb-1 ${chip(value === 'none')}`}>
        {t('trans.none')}
      </button>
      {TRANSITION_GROUPS.map((group) => (
        <div key={group.key} className="mb-1.5">
          <div className="mb-1 text-[10px] uppercase tracking-wide text-neutral-500">{t(group.key)}</div>
          <div className="flex flex-wrap gap-1">
            {group.items.map((spec) => (
              <button key={spec.id} onClick={() => onPick(spec.id)} className={chip(value === spec.id)}>
                {t(spec.id as StringKey)}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
