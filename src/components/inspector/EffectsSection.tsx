import React from 'react'
import type { Clip, EffectKind } from '../../types'
import { Section, Slider } from '../ui'
import { useT, type StringKey } from '../../i18n'

const KINDS: EffectKind[] = ['none', 'grain', 'scanlines', 'vhs', 'glitch', 'lightleak', 'halation', 'flicker']

/** Structural clip effects, separate from the colour grade. */
export default function EffectsSection({ clip, onChange, alwaysOpen = false }: { clip: Clip; onChange: (effect: Clip['effect']) => void; alwaysOpen?: boolean }) {
  const t = useT()
  const current = clip.effect?.kind || 'none'
  return (
    <Section title={t('insp.effects')} defaultOpen={false} alwaysOpen={alwaysOpen}>
      <div className="mb-1 flex flex-wrap gap-1">
        {KINDS.map((kind) => (
          <button
            key={kind}
            onClick={() => onChange({ kind, amount: clip.effect?.amount ?? 0.5 })}
            className={`rounded border px-2 py-1 text-[10px] ${
              current === kind ? 'border-accent bg-accent/15 text-accent' : 'border-ink-700 bg-ink-800 text-neutral-300'
            }`}
          >
            {t(`fx.${kind}` as StringKey)}
          </button>
        ))}
      </div>
      {current !== 'none' && (
        <Slider
          label={t('fx.amount')}
          min={0}
          max={1}
          step={0.01}
          value={clip.effect?.amount ?? 0.5}
          onChange={(v) => onChange({ kind: current, amount: v })}
        />
      )}
    </Section>
  )
}
