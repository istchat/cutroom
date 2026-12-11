import React from 'react'
import { ANIM_GROUPS } from '../../lib/animations'
import { useT, type StringKey } from '../../i18n'
import { Btn } from '../ui'

/** The element animation library: 100+ presets grouped by family, for either edge of the clip. */
export default function AnimationPicker({ onPick }: { onPick: (id: string) => void }) {
  const t = useT()
  return (
    <div className="mb-1 max-h-[30vh] w-full overflow-x-hidden overflow-y-auto pe-0.5">
      {ANIM_GROUPS.map((group) => (
        <div key={group.key} className="mb-1.5">
          <div className="mb-1 text-[10px] uppercase tracking-wide text-neutral-500">{t(group.key)}</div>
          <div className="flex flex-wrap gap-1">
            {group.items.map((spec) => (
              <Btn key={spec.id} size="sm" onClick={() => onPick(spec.id)}>
                {t(spec.id as StringKey)}
              </Btn>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
