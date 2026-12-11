import React from 'react'
import { useEditor } from '../../store'
import { useT } from '../../i18n'
import { Section, Row, Slider, Toggle, Select, Color } from '../ui'
import { watermarkOf } from '../../lib/watermark'

const SPOTS: { x: number; y: number; key: string }[] = [
  { x: 0.1, y: 0.1, key: 'tl' },
  { x: 0.5, y: 0.1, key: 'tc' },
  { x: 0.9, y: 0.1, key: 'tr' },
  { x: 0.1, y: 0.5, key: 'ml' },
  { x: 0.5, y: 0.5, key: 'mc' },
  { x: 0.9, y: 0.5, key: 'mr' },
  { x: 0.1, y: 0.9, key: 'bl' },
  { x: 0.5, y: 0.9, key: 'bc' },
  { x: 0.9, y: 0.9, key: 'br' },
]

export default function WatermarkPanel() {
  const t = useT()
  const project = useEditor((s) => s.project)
  const assets = useEditor((s) => s.assets)
  const setWatermark = useEditor((s) => s.setWatermark)
  const wm = watermarkOf(project)
  const images = Object.values(assets).filter((a) => a.kind === 'image')

  return (
    <Section title={t('wm.title')}>
      <Toggle label={t('wm.enable')} value={wm.enabled} onChange={(v) => setWatermark({ enabled: v })} />
      {wm.enabled && (
        <>
          <Select
            label={t('wm.image')}
            value={wm.assetId || ''}
            onChange={(v) => setWatermark({ assetId: v || undefined })}
            options={[{ value: '', label: t('wm.none') }, ...images.map((a) => ({ value: a.id, label: a.name }))]}
          />
          {!wm.assetId && (
            <Row label={t('wm.text')}>
              <input
                value={wm.text}
                onChange={(e) => setWatermark({ text: e.target.value })}
                dir="auto"
                placeholder="@channel"
                className="w-full rounded border border-ink-700 bg-ink-850 px-2 py-1 text-[11px] text-neutral-200 outline-none focus:border-accent"
              />
            </Row>
          )}
          <Row label={t('wm.position')}>
            <div className="grid w-full min-w-0 grid-cols-3 gap-1">
              {SPOTS.map((s) => {
                const active = Math.abs(wm.x - s.x) < 0.02 && Math.abs(wm.y - s.y) < 0.02
                return (
                  <button
                    key={s.key}
                    onClick={() => setWatermark({ x: s.x, y: s.y })}
                    aria-label={s.key}
                    className={`h-5 w-full rounded border ${active ? 'border-accent bg-accent/30' : 'border-ink-700 bg-ink-850 hover:border-neutral-500'}`}
                  />
                )
              })}
            </div>
          </Row>
          <Slider label={t('wm.size')} min={30} max={300} step={5} value={Math.round(wm.scale * 100)} onChange={(v) => setWatermark({ scale: v / 100 })} format={(v) => `${v}%`} />
          <Slider label={t('wm.opacity')} min={10} max={100} step={5} value={Math.round(wm.opacity * 100)} onChange={(v) => setWatermark({ opacity: v / 100 })} format={(v) => `${v}%`} />
          <Slider label={t('wm.rotation')} min={-45} max={45} step={1} value={wm.rotation} onChange={(v) => setWatermark({ rotation: v })} format={(v) => `${v}°`} />
          {!wm.assetId && (
            <>
              <Color label={t('wm.color')} value={wm.color} onChange={(v) => setWatermark({ color: v })} />
              <Toggle label={t('wm.bold')} value={wm.bold} onChange={(v) => setWatermark({ bold: v })} />
            </>
          )}
        </>
      )}
    </Section>
  )
}
