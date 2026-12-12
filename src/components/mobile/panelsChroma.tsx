import React from 'react'
import { useEditor } from '../../store'
import { useT } from '../../i18n'
import { Slider, Toggle } from '../ui'
import { Field, ResetBtn } from './panels'
import type { Clip } from '../../types'

/**
 * Chroma key on the phone: the same key the desktop inspector offers (key colour,
 * similarity, smoothness, spill) so a green screen set up on the phone opens the
 * same way on the desktop.
 */
export function ChromaPanel({ clip }: { clip: Clip }) {
  const t = useT()
  const updateClip = useEditor((s) => s.updateClip)
  const c = clip.chroma
  const set = (patch: Partial<Clip['chroma']>) => updateClip(clip.id, { chroma: { ...c, ...patch } })

  return (
    <div>
      <div className="px-3 pb-1 pt-3 text-[11px] text-neutral-400">{t('mt.chromaHint')}</div>
      <div className="px-3 pb-2">
        <Toggle label={t('insp.removeColour')} value={c.enabled} onChange={(v) => set({ enabled: v })} />
      </div>
      {c.enabled && (
        <>
          <Field label={t('mt.keyColour')} value={c.color}>
            <input
              type="color"
              value={c.color}
              aria-label={t('mt.keyColour')}
              onChange={(e) => set({ color: e.target.value })}
              className="h-10 w-full rounded-lg border border-ink-700 bg-transparent"
            />
          </Field>
          <Field label={t('insp.similar')} value={`${c.similarity}%`}>
            <Slider min={1} max={100} step={1} value={c.similarity} onChange={(v) => set({ similarity: v })} />
          </Field>
          <Field label={t('insp.smooth')} value={`${c.smoothness}%`}>
            <Slider min={0} max={100} step={1} value={c.smoothness} onChange={(v) => set({ smoothness: v })} />
          </Field>
          <Field label={t('mt.spill')} value={`${Math.round((c.spill || 0) * 100)}%`}>
            <Slider min={0} max={1} step={0.05} value={c.spill || 0} onChange={(v) => set({ spill: v })} />
          </Field>
        </>
      )}
      <ResetBtn onClick={() => set({ enabled: false, color: '#00ff00', similarity: 40, smoothness: 10, spill: 0 })} />
    </div>
  )
}
