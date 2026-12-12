import React from 'react'
import { useEditor } from '../../store'
import { useT } from '../../i18n'
import { Slider } from '../ui'
import { VOICE_PRESETS } from '../../lib/voiceFx'
import type { Clip, VoicePreset } from '../../types'
import { Field } from './panels'

/** The phone's voice changer: presets over the clip's own audio, same nodes the exporter runs. */
export default function VoiceFxPanel({ clip }: { clip: Clip }) {
  const t = useT()
  const updateClip = useEditor((s) => s.updateClip)
  const active = clip.voiceFx?.preset || 'none'
  const amount = clip.voiceFx?.amount ?? 1
  return (
    <div className="pb-3">
      <Field label={t('mt.voiceFx')} value={t(VOICE_PRESETS.find((p) => p.id === active)?.labelKey as any)}>
        <div className="flex flex-wrap gap-1.5">
          {VOICE_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => updateClip(clip.id, { voiceFx: { preset: p.id as VoicePreset, amount } })}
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
        label={t('voice.amount')}
        min={0}
        max={100}
        step={5}
        value={Math.round(amount * 100)}
        onChange={(v) => updateClip(clip.id, { voiceFx: { preset: active as VoicePreset, amount: v / 100 } })}
      />
    </div>
  )
}
