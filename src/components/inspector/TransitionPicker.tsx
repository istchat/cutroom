import React from 'react'
import { TRANSITION_GROUPS } from '../../lib/transitions'
import { useT, type StringKey } from '../../i18n'
import TransitionCard from '../TransitionCard'
import { PreviewGroup, previewSrc } from '../PreviewCard'

const PHOTO_B = '/preview-card-b.jpg'

/**
 * The transition library as live cards: each one performs the transition
 * between two stills on a loop, so the difference between a soft zoom and a
 * hard one is visible instead of read.
 */
export default function TransitionPicker({
  value,
  onPick,
  src,
}: {
  value: string
  onPick: (id: string | null) => void
  src?: string | null
}) {
  const t = useT()
  const photo = previewSrc(src)
  return (
    <div className="mb-1 w-full">
      <PreviewGroup title={t('trans.none')}>
        <TransitionCard
          spec={null}
          photo={photo}
          photo2={PHOTO_B}
          label={t('trans.none')}
          active={value === 'none' || !value}
          onClick={() => onPick(null)}
        />
      </PreviewGroup>
      {TRANSITION_GROUPS.map((group) => (
        <PreviewGroup key={group.key} title={t(group.key)}>
          {group.items.map((spec) => (
            <TransitionCard
              key={spec.id}
              spec={spec}
              photo={photo}
              photo2={PHOTO_B}
              label={t(spec.id as StringKey)}
              active={value === spec.id}
              onClick={() => onPick(spec.id)}
            />
          ))}
        </PreviewGroup>
      ))}
    </div>
  )
}
