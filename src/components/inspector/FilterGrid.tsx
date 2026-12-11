import React from 'react'
import { FILTER_GROUPS } from '../filters'
import FilterTile from '../FilterTile'
import { DEFAULT_FILTERS } from '../../store'
import type { Filters } from '../../types'
import { useT } from '../../i18n'

/** The whole look library, grouped by family. Every tile is painted from the clip's own frame. */
export default function FilterGrid({
  src,
  current,
  onPick,
}: {
  src?: string | null
  current: Filters
  onPick: (f: Filters) => void
}) {
  const t = useT()
  return (
    <div className="mb-2 max-h-[44vh] w-full overflow-x-hidden overflow-y-auto pe-0.5">
      {FILTER_GROUPS.map((group) => (
        <div key={group.key} className="mb-2 last:mb-0">
          <div className="mb-1 text-[10px] uppercase tracking-wide text-neutral-500">{t(group.key)}</div>
          <div className="grid w-full grid-cols-3 gap-1.5">
            {group.items.map((preset) => {
              const full = { ...DEFAULT_FILTERS, ...preset.f }
              const active = (Object.keys(full) as (keyof Filters)[]).every(
                (k) => Math.abs(Number(current[k]) - Number(full[k])) < 0.011,
              )
              return (
                <FilterTile
                  key={preset.key}
                  src={src}
                  filters={full}
                  active={active}
                  label={t(preset.key)}
                  onClick={() => onPick(full)}
                />
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
