import React from 'react'
import WatermarkPanel from './WatermarkPanel'
import LookSection from './LookSection'
import { useEditor } from '../../store'
import { useT } from '../../i18n'
import { Color, Row, Section, Select, Slider } from '../ui'
import { ASPECTS, type AspectKey } from '../../types'

/**
 * What the inspector shows when no clip is selected: the project itself, its
 * frame shape, its background and the channel mark. Split out of Inspector so
 * the per-clip panels stay in one readable file.
 */
export default function ProjectPanel() {
  const t = useT()
  const project = useEditor((s) => s.project)
  const setAspect = useEditor((s) => s.setAspect)
  const setBackground = useEditor((s) => s.setBackground)
  const setFps = useEditor((s) => s.setFps)

  return (
      <div className="flex h-full flex-col overflow-y-auto bg-ink-900">
        <div className="border-b border-ink-800 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-neutral-400">{t('insp.project')}</div>
        <Section title={t('insp.canvas')}>
          <Select
            dir="ltr"
            label={t('insp.aspect')}
            value={project.aspect}
            onChange={(v) => setAspect(v as AspectKey)}
            options={Object.entries(ASPECTS).map(([k, v]) => ({ value: k, label: v.label }))}
          />
          <Row label=" ">
            <span dir="ltr" className="text-[10px] text-neutral-500">
              <span dir="ltr">{ASPECTS[project.aspect].w}×{ASPECTS[project.aspect].h}</span>
            </span>
          </Row>
          <Select
            dir="ltr"
            label={t('insp.frameRate')}
            value={String(project.fps)}
            onChange={(v) => setFps(parseInt(v))}
            options={[24, 25, 30, 50, 60].map((f) => ({ value: String(f), label: `${f} fps` }))}
          />
        </Section>
        <Section title={t('insp.background')}>
          <Select
            label={t('insp.type')}
            value={project.background.type}
            onChange={(v) => setBackground({ type: v as 'color' | 'blur' })}
            options={[
              { value: 'color', label: 'Solid colour' },
              { value: 'blur', label: 'Blurred video' },
            ]}
          />
          <Color label={t('insp.colour')} value={project.background.color} onChange={(v) => setBackground({ color: v })} />
          {project.background.type === 'blur' && (
            <Slider label={t('insp.blur')} min={0} max={80} step={1} value={project.background.blur} onChange={(v) => setBackground({ blur: v })} />
          )}
        </Section>
        <LookSection />
        <WatermarkPanel />
        <div className="p-3 text-[11px] leading-relaxed text-neutral-500">
          {t('insp.hint')}
        </div>
      </div>
  )
}
