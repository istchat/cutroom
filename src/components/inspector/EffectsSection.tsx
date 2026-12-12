import React from 'react'
import type { Clip, EffectKind } from '../../types'
import { Section, Slider } from '../ui'
import { useT, type StringKey } from '../../i18n'
import EffectCard from '../EffectCard'
import { previewSrc } from '../PreviewCard'

const KINDS: EffectKind[] = ['none', 'grain', 'scanlines', 'vhs', 'glitch', 'lightleak', 'halation', 'flicker']

/** Structural clip effects, separate from the colour grade: one moving card each. */
export default function EffectsSection({
  clip,
  onChange,
  alwaysOpen = false,
  src,
}: {
  clip: Clip
  onChange: (effect: Clip['effect']) => void
  alwaysOpen?: boolean
  src?: string | null
}) {
  const t = useT()
  const current = clip.effect?.kind || 'none'
  const amount = clip.effect?.amount ?? 0.5
  const photo = previewSrc(src)
  return (
    <Section title={t('insp.effects')} defaultOpen={false} alwaysOpen={alwaysOpen}>
      <div className="mb-1 grid grid-cols-3 gap-1.5">
        {KINDS.map((kind) => (
          <EffectCard
            key={kind}
            kind={kind}
            amount={amount}
            photo={photo}
            label={t(`fx.${kind}` as StringKey)}
            active={current === kind}
            onClick={() => onChange({ kind, amount })}
          />
        ))}
      </div>
      {current !== 'none' && (
        <Slider
          label={t('fx.amount')}
          min={0}
          max={1}
          step={0.01}
          value={amount}
          onChange={(v) => onChange({ kind: current, amount: v })}
        />
      )}
    </Section>
  )
}
