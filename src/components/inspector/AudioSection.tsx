import React, { useState } from 'react'
import { Activity, Music2 } from 'lucide-react'
import type { Clip, MediaAsset } from '../../types'
import { useEditor } from '../../store'
import { VOICE_PRESETS } from '../../lib/voiceFx'
import { detectBeats } from '../../lib/beats'
import AnimatedSlider from './AnimatedSlider'
import { decodeAudio } from '../../lib/media'
import { Section, Slider, Toggle, Btn } from '../ui'
import { useT } from '../../i18n'

/** Volume, fades, ducking and beat detection for a clip that carries sound. */
export default function AudioSection({ clip, asset }: { clip: Clip; asset?: MediaAsset }) {
  const t = useT()
  const updateClip = useEditor((s) => s.updateClip)
  const setBeats = useEditor((s) => s.setBeats)
  const detachAudio = useEditor((s) => s.detachAudio)
  const [note, setNote] = useState<string | null>(null)

  return (
    <Section title={t('insp.audio')}>
      <AnimatedSlider clip={clip} path="volume" label={t('insp.volume')} min={0} max={2} step={0.01} value={clip.volume} onChange={(v) => updateClip(clip.id, { volume: v })} />
      <Slider label={t('insp.fadeIn')} min={0} max={5} step={0.1} value={clip.fadeIn} onChange={(v) => updateClip(clip.id, { fadeIn: v })} />
      <Slider label={t('insp.fadeOut')} min={0} max={5} step={0.1} value={clip.fadeOut} onChange={(v) => updateClip(clip.id, { fadeOut: v })} />
      <Slider
        label={t('insp.denoise', { p: Math.round((clip.denoise || 0) * 100) })}
        min={0}
        max={1}
        step={0.05}
        value={clip.denoise || 0}
        onChange={(v) => updateClip(clip.id, { denoise: v })}
      />
      <Slider
        label={t('insp.enhance', { p: Math.round((clip.enhance || 0) * 100) })}
        min={0}
        max={1}
        step={0.05}
        value={clip.enhance || 0}
        onChange={(v) => updateClip(clip.id, { enhance: v })}
      />
      <div className="mb-1 mt-2 text-[11px] text-neutral-400">{t('mt.voiceFx')}</div>
      <div className="mb-2 flex flex-wrap gap-1">
        {VOICE_PRESETS.map((p) => (
          <Btn
            key={p.id}
            size="sm"
            active={(clip.voiceFx?.preset || 'none') === p.id}
            onClick={() => updateClip(clip.id, { voiceFx: { preset: p.id, amount: clip.voiceFx?.amount ?? 1 } })}
          >
            {t(p.labelKey as any)}
          </Btn>
        ))}
      </div>
      {(clip.voiceFx?.preset || 'none') !== 'none' && (
        <Slider
          label={t('voice.amount')}
          min={0}
          max={1}
          step={0.05}
          value={clip.voiceFx?.amount ?? 1}
          onChange={(v) => updateClip(clip.id, { voiceFx: { preset: clip.voiceFx!.preset, amount: v } })}
        />
      )}
      <Toggle label={t('insp.muteClip')} value={clip.muted} onChange={(v) => updateClip(clip.id, { muted: v })} />
      <Toggle label={t('insp.voiceTrack')} value={!!clip.voice} onChange={(v) => updateClip(clip.id, { voice: v })} />
      {!clip.voice && (
        <Slider
          label={t('insp.ducking', { p: Math.round((clip.duck || 0) * 100) })}
          min={0}
          max={1}
          step={0.05}
          value={clip.duck || 0}
          onChange={(v) => updateClip(clip.id, { duck: v })}
        />
      )}
      {asset && (
        <Btn
          size="sm"
          className="mt-2 w-full"
          onClick={async () => {
            const buf = await decodeAudio(asset.blob)
            if (!buf) {
              setNote(t('insp.beatsNone'))
              return
            }
            const found = detectBeats(buf)
            setBeats(found.times.map((x) => clip.start + x))
            setNote(found.bpm ? t('insp.beatsFound', { n: found.times.length, bpm: found.bpm }) : t('insp.beatsNone'))
          }}
        >
          <Activity size={12} /> {t('insp.detectBeats')}
        </Btn>
      )}
      {note && <p className="mt-1 text-[10px] text-neutral-500">{note}</p>}
      {clip.type === 'video' && (
        <Btn size="sm" className="mt-2 w-full" onClick={() => detachAudio(clip.id)}>
          <Music2 size={11} /> {t('insp.detach')}
        </Btn>
      )}
    </Section>
  )
}
