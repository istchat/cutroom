import React from 'react'
import { ANIM_GROUPS } from '../../lib/animations'
import { useT, type StringKey } from '../../i18n'
import AnimCard from '../AnimCard'
import { PreviewGroup, previewSrc } from '../PreviewCard'

/**
 * The element animation library as live cards: every entry plays its own
 * animation on a loop, so the choice is made by eye instead of by name. The
 * panel scrolls as one region (the sheet owns the scroll), which is what keeps
 * the last row reachable on a phone.
 */
export default function AnimationPicker({
  onPick,
  src,
  activeId,
}: {
  onPick: (id: string) => void
  src?: string | null
  activeId?: string | null
}) {
  const t = useT()
  const photo = previewSrc(src)
  return (
    <div className="mb-1 w-full">
      {ANIM_GROUPS.map((group) => (
        <PreviewGroup key={group.key} title={t(group.key)}>
          {group.items.map((spec) => (
            <AnimCard
              key={spec.id}
              spec={spec}
              photo={photo}
              label={t(spec.id as StringKey)}
              active={activeId === spec.id}
              onClick={() => onPick(spec.id)}
            />
          ))}
        </PreviewGroup>
      ))}
    </div>
  )
}
