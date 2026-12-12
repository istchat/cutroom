import React from 'react'
import { useEditor } from '../../store'
import { useT } from '../../i18n'
import { Slider, Toggle } from '../ui'
import { Field } from './panels'
import { FONT_OPTIONS, TEXT_PRESETS } from '../../lib/textStyle'
import type { Clip } from '../../types'

/**
 * Text on the phone: the content and every style control the desktop inspector has,
 * on the same fields, so a caption styled here opens the same way on the desktop.
 */
export function TextPanel({ clip }: { clip: Clip }) {
  const t = useT()
  const updateText = useEditor((s) => s.updateText)
  const text = clip.text
  if (!text) return <div className="px-3 py-6 text-[12px] text-neutral-400">{t('mt.pickText')}</div>

  return (
    <div className="pb-4">
      <div className="px-3 pt-3">
        <textarea
          dir="auto"
          value={text.content}
          onChange={(e) => updateText(clip.id, { content: e.target.value })}
          rows={2}
          className="w-full resize-none rounded-lg border border-ink-700 bg-ink-800 px-3 py-2 text-[13px] text-neutral-100 outline-none focus:border-accent"
        />
      </div>

      <div className="flex gap-1.5 overflow-x-auto px-3 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TEXT_PRESETS.map((p) => (
          <button
            key={p.name}
            data-text-preset={p.name}
            onClick={() => updateText(clip.id, p.patch)}
            className="shrink-0 rounded-full bg-ink-800 px-3 py-1.5 text-[12px] text-neutral-200 active:bg-ink-700"
          >
            {t(p.name)}
          </button>
        ))}
      </div>

      <div className="px-3 pb-1 text-[11px] text-neutral-400">{t('insp.font')}</div>
      <div className="flex gap-1.5 overflow-x-auto px-3 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {FONT_OPTIONS.map((f) => (
          <button
            key={f.value}
            data-font={f.label}
            onClick={() => updateText(clip.id, { fontFamily: f.value })}
            className={`shrink-0 rounded-full px-3 py-1.5 text-[12px] ${
              text.fontFamily === f.value ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <Field label={t('insp.size')} value={`${text.fontSize}`}>
        <Slider min={8} max={320} step={1} value={text.fontSize} onChange={(v) => updateText(clip.id, { fontSize: v })} />
      </Field>

      <div className="px-3 pb-1 text-[11px] text-neutral-400">{t('insp.weight')}</div>
      <div className="flex gap-1.5 overflow-x-auto px-3 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {[300, 400, 500, 600, 700, 800, 900].map((w) => (
          <button
            key={w}
            data-weight={w}
            onClick={() => updateText(clip.id, { fontWeight: w })}
            dir="ltr"
            className={`shrink-0 rounded-full px-3 py-1.5 text-[12px] ${
              text.fontWeight === w ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300'
            }`}
          >
            {w}
          </button>
        ))}
      </div>

      <Field label={t('insp.colour')} value={text.color}>
        <input
          type="color"
          aria-label={t('insp.colour')}
          value={text.color}
          onChange={(e) => updateText(clip.id, { color: e.target.value })}
          className="h-10 w-full rounded-lg border border-ink-700 bg-transparent"
        />
      </Field>

      <div className="px-3 pb-1 text-[11px] text-neutral-400">{t('insp.align')}</div>
      <div className="flex gap-1.5 px-3 pb-2">
        {(['left', 'center', 'right'] as const).map((a) => (
          <button
            key={a}
            data-align={a}
            onClick={() => updateText(clip.id, { align: a })}
            className={`flex-1 rounded-full py-1.5 text-[12px] ${
              text.align === a ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300'
            }`}
          >
            {t(('insp.' + a) as any)}
          </button>
        ))}
      </div>

      <Field label={t('insp.line')} value={text.lineHeight.toFixed(2)}>
        <Slider min={0.7} max={2.5} step={0.05} value={text.lineHeight} onChange={(v) => updateText(clip.id, { lineHeight: v })} />
      </Field>
      <Field label={t('insp.spacing')} value={`${text.letterSpacing}`}>
        <Slider min={-5} max={30} step={0.5} value={text.letterSpacing} onChange={(v) => updateText(clip.id, { letterSpacing: v })} />
      </Field>
      <Field label={t('insp.stroke')} value={text.strokeColor}>
        <input
          type="color"
          aria-label={t('insp.stroke')}
          value={text.strokeColor}
          onChange={(e) => updateText(clip.id, { strokeColor: e.target.value })}
          className="h-10 w-full rounded-lg border border-ink-700 bg-transparent"
        />
      </Field>
      <Field label={t('insp.curve')} value={`${text.curve ?? 0}`}>
        <Slider min={-100} max={100} step={5} value={text.curve ?? 0} onChange={(v) => updateText(clip.id, { curve: v })} />
      </Field>
      <Field label={t('insp.strokeW')} value={`${text.strokeWidth}`}>
        <Slider min={0} max={30} step={1} value={text.strokeWidth} onChange={(v) => updateText(clip.id, { strokeWidth: v })} />
      </Field>

      <div className="grid grid-cols-2 gap-2 px-3 pt-1">
        <Toggle label={t('insp.shadow')} value={text.shadow} onChange={(v) => updateText(clip.id, { shadow: v })} />
        <Toggle label={t('insp.italic')} value={text.italic} onChange={(v) => updateText(clip.id, { italic: v })} />
        <Toggle label={t('insp.upper')} value={text.uppercase} onChange={(v) => updateText(clip.id, { uppercase: v })} />
        <Toggle label={t('insp.highlight')} value={text.highlight} onChange={(v) => updateText(clip.id, { highlight: v })} />
      </div>
    </div>
  )
}
