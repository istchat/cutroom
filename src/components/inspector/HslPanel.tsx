import React, { useState } from 'react'
import { useEditor } from '../../store'
import { useT } from '../../i18n'
import { Section, Row, Slider, Btn } from '../ui'
import AnimatedSlider from './AnimatedSlider'
import { HSL_DEFAULT, HSL_RANGES, hslOf, type HslRangeKey } from '../../lib/hsl'
import type { Clip } from '../../types'

/** Per colour range HSL, on an adjustment clip: the same shader the exporter runs. */
export default function HslPanel({ clip }: { clip: Clip }) {
  const t = useT()
  const updateClip = useEditor((s) => s.updateClip)
  const [range, setActiveRange] = useState<HslRangeKey>('red')
  const hsl = hslOf(clip)

  const setMaster = (patch: Partial<typeof hsl.master>) =>
    updateClip(clip.id, { hsl: { ...hsl, master: { ...hsl.master, ...patch } } })
  const setRangeValues = (patch: Partial<typeof hsl.master>) =>
    updateClip(clip.id, { hsl: { ...hsl, ranges: { ...hsl.ranges, [range]: { ...hsl.ranges[range], ...patch } } } })

  return (
    <Section title={t('hsl.title')}>
      <div className="mb-1 text-[10px] uppercase tracking-wide text-neutral-500">{t('hsl.master')}</div>
      <AnimatedSlider clip={clip} path={`hsl.master.h`} label={t('hsl.hue')} min={-100} max={100} step={1} value={hsl.master.h} onChange={(v) => setMaster({ h: v })} />
      <AnimatedSlider clip={clip} path={`hsl.master.s`} label={t('hsl.sat')} min={-100} max={100} step={1} value={hsl.master.s} onChange={(v) => setMaster({ s: v })} />
      <AnimatedSlider clip={clip} path={`hsl.master.l`} label={t('hsl.light')} min={-100} max={100} step={1} value={hsl.master.l} onChange={(v) => setMaster({ l: v })} />

      <div className="mb-1 mt-2 text-[10px] uppercase tracking-wide text-neutral-500">{t('hsl.ranges')}</div>
      <Row label=" ">
        <div className="flex w-full min-w-0 flex-wrap gap-1">
          {HSL_RANGES.map((r) => {
            const active = r.key === range
            const touched = hsl.ranges[r.key].h || hsl.ranges[r.key].s || hsl.ranges[r.key].l
            return (
              <button
                key={r.key}
                onClick={() => setActiveRange(r.key)}
                aria-label={r.key}
                title={t(r.label as any)}
                className={`h-6 w-6 rounded-full border-2 ${active ? 'border-white' : 'border-transparent'}`}
                style={{ backgroundColor: r.swatch, boxShadow: touched ? '0 0 0 2px rgba(249,115,22,.65)' : undefined }}
              />
            )
          })}
        </div>
      </Row>
      <AnimatedSlider clip={clip} path={`hsl.ranges.${range}.h`} label={t('hsl.hue')} min={-100} max={100} step={1} value={hsl.ranges[range].h} onChange={(v) => setRangeValues({ h: v })} />
      <AnimatedSlider clip={clip} path={`hsl.ranges.${range}.s`} label={t('hsl.sat')} min={-100} max={100} step={1} value={hsl.ranges[range].s} onChange={(v) => setRangeValues({ s: v })} />
      <AnimatedSlider clip={clip} path={`hsl.ranges.${range}.l`} label={t('hsl.light')} min={-100} max={100} step={1} value={hsl.ranges[range].l} onChange={(v) => setRangeValues({ l: v })} />
      <Btn size="sm" onClick={() => updateClip(clip.id, { hsl: HSL_DEFAULT })} className="mt-1">
        {t('hsl.reset')}
      </Btn>
    </Section>
  )
}
