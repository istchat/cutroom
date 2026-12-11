import React from 'react'
import { Diamond, Trash2, Type, Music2, Film, Sticker as StickerIcon, Sparkles } from 'lucide-react'
import { useEditor, DEFAULT_FILTERS } from '../store'
import type { Clip, Filters, TransitionType } from '../types'
import { ANIM_PRESETS, animationKeyframes } from './inspectorAnimations'
import FilterTile from './FilterTile'
import { ASPECTS, type AspectKey } from '../types'
import { Btn, Color, Num, Row, Section, Select, Slider, Toggle } from './ui'
import { useT, type StringKey } from '../i18n'

const FONT_OPTIONS = [
  { value: 'Inter, system-ui, sans-serif', label: 'Inter' },
  { value: 'Arial, Helvetica, sans-serif', label: 'Arial' },
  { value: 'Georgia, serif', label: 'Georgia' },
  { value: '"Times New Roman", serif', label: 'Times' },
  { value: 'Impact, Charcoal, sans-serif', label: 'Impact' },
  { value: '"Courier New", monospace', label: 'Courier' },
  { value: 'Verdana, Geneva, sans-serif', label: 'Verdana' },
  { value: '"Trebuchet MS", sans-serif', label: 'Trebuchet' },
  { value: '"Comic Sans MS", cursive', label: 'Comic' },
  { value: '"Brush Script MT", cursive', label: 'Script' },
]

const FILTER_PRESETS: { name: StringKey; f: Partial<Filters> }[] = [
  { name: 'filter.original', f: { ...DEFAULT_FILTERS } },
  { name: 'filter.warm', f: { brightness: 1.06, contrast: 1.05, saturation: 1.15, sepia: 0.12 } },
  { name: 'filter.cool', f: { brightness: 1.0, contrast: 1.06, saturation: 1.05, tintAmount: 0.35, tintColor: '#cfe0ff', tintMode: 'multiply', tint2Amount: 0.12, tint2Color: '#2a4b8f', tint2Mode: 'screen' } },
  { name: 'filter.vivid', f: { brightness: 1.05, contrast: 1.18, saturation: 1.45 } },
  { name: 'filter.fade', f: { brightness: 1.1, contrast: 0.88, saturation: 0.82 } },
  { name: 'filter.mono', f: { grayscale: 1, contrast: 1.1 } },
  { name: 'filter.noir', f: { grayscale: 1, contrast: 1.35, brightness: 0.95, vignette: 0.55 } },
  { name: 'filter.cinema', f: { contrast: 1.5, saturation: 0.7, brightness: 0.92, split: 1, splitHue: 206, tintAmount: 0.16, tintColor: '#cfe6ff', tintMode: 'multiply', vignette: 0.32 } },
  { name: 'filter.vintage', f: { sepia: 0.35, contrast: 0.95, saturation: 0.85, vignette: 0.4 } },
  { name: 'filter.dream', f: { brightness: 1.05, contrast: 0.9, saturation: 1.1, bloom: 0.55, lift: 0.45 } },
  { name: 'filter.sunset', f: { brightness: 1.05, contrast: 1.1, saturation: 1.3, hue: -18, sepia: 0.18, vignette: 0.2 } },
  { name: 'filter.teal', f: { brightness: 1.02, contrast: 1.12, saturation: 1.05, hue: 14, sepia: 0.06 } },
  { name: 'filter.retro', f: { brightness: 1.04, contrast: 0.92, saturation: 0.78, sepia: 0.22, vignette: 0.3 } },
  { name: 'filter.pop', f: { brightness: 1.08, contrast: 1.28, saturation: 1.6 } },
  { name: 'filter.night', f: { brightness: 0.74, contrast: 1.26, saturation: 0.86, tintAmount: 0.18, tintColor: '#a9c4ff', tintMode: 'multiply', vignette: 0.4 } },
]

const TEXT_PRESETS: { name: StringKey; patch: Partial<NonNullable<Clip['text']>> }[] = [
  { name: 'tp.boldWhite', patch: { color: '#ffffff', fontWeight: 900, strokeWidth: 0, backgroundColor: 'transparent', shadow: true } },
  { name: 'tp.captionBar', patch: { color: '#ffffff', fontWeight: 700, backgroundColor: '#000000', strokeWidth: 0, shadow: false } },
  { name: 'tp.accentPop', patch: { color: '#ff6b1a', fontWeight: 900, strokeWidth: 0, backgroundColor: 'transparent', shadow: true } },
  { name: 'tp.outline', patch: { color: '#ffffff', strokeColor: '#000000', strokeWidth: 8, backgroundColor: 'transparent', shadow: false } },
  { name: 'tp.neon', patch: { color: '#7cf9ff', strokeColor: '#003b47', strokeWidth: 4, shadow: true, backgroundColor: 'transparent' } },
]

const TRANSITIONS: { value: TransitionType; label: StringKey }[] = [
  { value: 'none', label: 'tr.none' },
  { value: 'fade', label: 'tr.fade' },
  { value: 'dissolve', label: 'tr.dissolve' },
  { value: 'slideLeft', label: 'tr.slideLeft' },
  { value: 'slideRight', label: 'tr.slideRight' },
  { value: 'slideUp', label: 'tr.slideUp' },
  { value: 'slideDown', label: 'tr.slideDown' },
  { value: 'wipeLeft', label: 'tr.wipeLeft' },
  { value: 'wipeRight', label: 'tr.wipeRight' },
  { value: 'zoomIn', label: 'tr.zoomIn' },
  { value: 'blur', label: 'tr.blur' },
]


const MOTION_PRESETS: { key: StringKey; frames: (d: number) => { time: number; x: number; y: number; scale: number; rotation: number; opacity: number }[] }[] = [
  { key: 'motion.kenBurns', frames: (d) => [{ time: 0, x: 0, y: 0, scale: 1.02, rotation: 0, opacity: 1 }, { time: d, x: 0, y: 0, scale: 1.18, rotation: 0, opacity: 1 }] },
  { key: 'motion.zoomIn', frames: (d) => [{ time: 0, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, { time: d, x: 0, y: 0, scale: 1.4, rotation: 0, opacity: 1 }] },
  { key: 'motion.zoomOut', frames: (d) => [{ time: 0, x: 0, y: 0, scale: 1.4, rotation: 0, opacity: 1 }, { time: d, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }] },
  { key: 'motion.panLeft', frames: (d) => [{ time: 0, x: 0, y: 0, scale: 1.15, rotation: 0, opacity: 1 }, { time: d, x: -160, y: 0, scale: 1.15, rotation: 0, opacity: 1 }] },
  { key: 'motion.panRight', frames: (d) => [{ time: 0, x: 0, y: 0, scale: 1.15, rotation: 0, opacity: 1 }, { time: d, x: 160, y: 0, scale: 1.15, rotation: 0, opacity: 1 }] },
  {
    key: 'motion.shake',
    frames: (d) => [0, 0.25, 0.5, 0.75, 1].map((p, i) => ({ time: d * p, x: i % 2 === 0 ? 0 : 14, y: i % 2 === 0 ? 0 : -10, scale: 1.06, rotation: 0, opacity: 1 })),
  },
  {
    key: 'motion.pulse',
    frames: (d) => [0, 0.5, 1].map((p, i) => ({ time: d * p, x: 0, y: 0, scale: i === 1 ? 1.1 : 1, rotation: 0, opacity: 1 })),
  },
  { key: 'motion.fadeIn', frames: (d) => [{ time: 0, x: 0, y: 0, scale: 1, rotation: 0, opacity: 0 }, { time: Math.min(1, d / 2), x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }] },
]

export default function Inspector({ forceProject = false }: { forceProject?: boolean }) {
  const t = useT()
  const project = useEditor((s) => s.project)
  const assets = useEditor((s) => s.assets)
  const selectedId = useEditor((s) => s.selectedId)
  const time = useEditor((s) => s.time)
  const updateClip = useEditor((s) => s.updateClip)
  const updateText = useEditor((s) => s.updateText)
  const updateFilters = useEditor((s) => s.updateFilters)
  const updateTransform = useEditor((s) => s.updateTransform)
  const setTransition = useEditor((s) => s.setTransition)
  const addKeyframe = useEditor((s) => s.addKeyframe)
  const removeKeyframe = useEditor((s) => s.removeKeyframe)
  const clearKeyframes = useEditor((s) => s.clearKeyframes)
  const detachAudio = useEditor((s) => s.detachAudio)
  const setAspect = useEditor((s) => s.setAspect)
  const setBackground = useEditor((s) => s.setBackground)
  const setFps = useEditor((s) => s.setFps)

  const clip = forceProject ? null : project.clips.find((c) => c.id === selectedId) || null
  const asset = clip?.assetId ? assets[clip.assetId] : undefined
  const localTime = clip ? Math.max(0, Math.min(clip.duration, time - clip.start)) : 0

  const applyMotion = (c: Clip, frames: { time: number; x: number; y: number; scale: number; rotation: number; opacity: number }[]) => {
    updateClip(c.id, {
      keyframes: frames.map((f) => ({ ...f, time: Math.max(0, Math.min(c.duration, f.time)) })).sort((a, b) => a.time - b.time),
    })
  }

  if (!clip) {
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
              {ASPECTS[project.aspect].w}×{ASPECTS[project.aspect].h}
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
        <div className="p-3 text-[11px] leading-relaxed text-neutral-500">
          {t('insp.hint')}
        </div>
      </div>
    )
  }

  const isVisual = clip.type !== 'audio'
  const Icon = clip.type === 'text' ? Type : clip.type === 'audio' ? Music2 : clip.type === 'sticker' ? StickerIcon : Film

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-ink-900">
      <div className="flex items-center gap-2 border-b border-ink-800 px-3 py-2">
        <Icon size={13} className="text-accent" />
        <span className="truncate text-[11px] font-semibold text-neutral-200">{clip.name}</span>
        <span className="ml-auto rounded bg-ink-800 px-1.5 py-0.5 text-[9px] uppercase text-neutral-400">{clip.type}</span>
      </div>

      {clip.type === 'text' && clip.text && (
        <Section title={t('insp.text')}>
          <textarea
            value={clip.text.content}
            onChange={(e) => updateText(clip.id, { content: e.target.value })}
            rows={3}
            className="mb-2 w-full resize-y rounded bg-ink-800 px-2 py-1.5 text-[12px] text-neutral-100 outline-none border border-ink-700 focus:border-accent"
          />
          <div className="mb-2 flex flex-wrap gap-1">
            {TEXT_PRESETS.map((p) => (
              <Btn key={p.name} size="sm" onClick={() => updateText(clip.id, p.patch)}>
                {t(p.name)}
              </Btn>
            ))}
          </div>
          <Select label={t('insp.font')} value={clip.text.fontFamily} onChange={(v) => updateText(clip.id, { fontFamily: v })} options={FONT_OPTIONS} />
          <Slider label={t('insp.size')} min={8} max={320} step={1} value={clip.text.fontSize} onChange={(v) => updateText(clip.id, { fontSize: v })} />
          <Select
            label={t('insp.weight')}
            value={String(clip.text.fontWeight)}
            onChange={(v) => updateText(clip.id, { fontWeight: parseInt(v) })}
            options={[300, 400, 500, 600, 700, 800, 900].map((w) => ({ value: String(w), label: String(w) }))}
          />
          <Color label="Colour" value={clip.text.color} onChange={(v) => updateText(clip.id, { color: v })} />
          <Row label={t('insp.align')}>
            {(['left', 'center', 'right'] as const).map((a) => (
              <Btn key={a} size="sm" active={clip.text!.align === a} onClick={() => updateText(clip.id, { align: a })}>
                {t(('insp.' + a) as StringKey)}
              </Btn>
            ))}
          </Row>
          <Slider label={t('insp.line')} min={0.7} max={2.5} step={0.05} value={clip.text.lineHeight} onChange={(v) => updateText(clip.id, { lineHeight: v })} />
          <Slider label={t('insp.spacing')} min={-5} max={30} step={0.5} value={clip.text.letterSpacing} onChange={(v) => updateText(clip.id, { letterSpacing: v })} />
          <Color label={t('insp.stroke')} value={clip.text.strokeColor} onChange={(v) => updateText(clip.id, { strokeColor: v })} />
          <Slider label={t('insp.strokeW')} min={0} max={30} step={1} value={clip.text.strokeWidth} onChange={(v) => updateText(clip.id, { strokeWidth: v })} />
          <Color label={t('insp.box')} value={clip.text.backgroundColor} onChange={(v) => updateText(clip.id, { backgroundColor: v })} />
          <Slider label={t('insp.padding')} min={0} max={80} step={1} value={clip.text.padding} onChange={(v) => updateText(clip.id, { padding: v })} />
          <div className="mt-2 grid grid-cols-2 gap-1">
            <Toggle label={t('insp.shadow')} value={clip.text.shadow} onChange={(v) => updateText(clip.id, { shadow: v })} />
            <Toggle label={t('insp.italic')} value={clip.text.italic} onChange={(v) => updateText(clip.id, { italic: v })} />
            <Toggle label={t('insp.upper')} value={clip.text.uppercase} onChange={(v) => updateText(clip.id, { uppercase: v })} />
            <Toggle label={t('insp.highlight')} value={clip.text.highlight} onChange={(v) => updateText(clip.id, { highlight: v })} />
          </div>
        </Section>
      )}

      {clip.type === 'sticker' && (
        <Section title={t('insp.sticker')}>
          <Row label={t('insp.emoji')}>
            <input
              className="w-20 rounded bg-ink-800 px-2 py-1 text-center text-lg"
              value={clip.sticker?.emoji || ''}
              onChange={(e) => updateClip(clip.id, { sticker: { emoji: e.target.value.slice(0, 4) } })}
            />
          </Row>
        </Section>
      )}

      {isVisual && (
        <Section title={t('insp.transform')}>
          <Slider label="X" min={-1200} max={1200} step={1} value={clip.transform.x} onChange={(v) => updateTransform(clip.id, { x: v })} />
          <Slider label="Y" min={-1200} max={1200} step={1} value={clip.transform.y} onChange={(v) => updateTransform(clip.id, { y: v })} />
          <Slider label="Scale" min={0.05} max={4} step={0.01} value={clip.transform.scale} onChange={(v) => updateTransform(clip.id, { scale: v })} />
          <Slider label="Rotate" min={-180} max={180} step={1} value={clip.transform.rotation} onChange={(v) => updateTransform(clip.id, { rotation: v })} />
          <Slider label="Opacity" min={0} max={1} step={0.01} value={clip.transform.opacity} onChange={(v) => updateTransform(clip.id, { opacity: v })} />
          <div className="py-[5px]">
            <div className="mb-1 text-[11px] text-neutral-400">{t('insp.motion')}</div>
            <div className="flex flex-wrap gap-1">
              {MOTION_PRESETS.map((m) => (
                <Btn key={m.key} size="sm" onClick={() => applyMotion(clip, m.frames(clip.duration))}>
                  {t(m.key)}
                </Btn>
              ))}
            </div>
          </div>
          <div className="py-[5px]">
            <div className="mb-1 text-[11px] text-neutral-400">{t('insp.animation')}</div>
            {(['in', 'out'] as const).map((side) => (
              <div key={side} className="mb-1.5">
                <div className="mb-1 text-[10px] text-neutral-500">{t(side === 'in' ? 'anim.in' : 'anim.out')}</div>
                <div className="flex flex-wrap gap-1">
                  {ANIM_PRESETS.map((preset) => (
                    <Btn
                      key={side + preset.key}
                      size="sm"
                      onClick={() => updateClip(clip.id, { keyframes: animationKeyframes(clip, preset, side) })}
                    >
                      {t(preset.key)}
                    </Btn>
                  ))}
                  <Btn size="sm" onClick={() => clearKeyframes(clip.id)} disabled={!clip.keyframes.length}>
                    {t('anim.clear')}
                  </Btn>
                </div>
              </div>
            ))}
          </div>
          <Row label={t('insp.keyframe')}>
            <Btn size="sm" onClick={() => addKeyframe(clip.id, localTime)}>
              <Diamond size={11} /> {t('insp.addKeyframe', { t: localTime.toFixed(2) })}
            </Btn>
            <Btn size="sm" onClick={() => clearKeyframes(clip.id)} disabled={!clip.keyframes.length}>
              {t('insp.clear')}
            </Btn>
          </Row>
          {clip.keyframes.length > 0 && (
            <div className="mt-1 space-y-1">
              {clip.keyframes.map((k, i) => (
                <div key={i} className="flex items-center gap-2 rounded bg-ink-800 px-2 py-1 text-[10px] text-neutral-300">
                  <Diamond size={9} className="text-accent" />
                  <span className="font-mono">{k.time.toFixed(2)}s</span>
                  <span className="text-neutral-500">
                    {k.x.toFixed(0)},{k.y.toFixed(0)} · {k.scale.toFixed(2)}× · {k.opacity.toFixed(2)}
                  </span>
                  <button className="ml-auto text-neutral-500 hover:text-red-400" onClick={() => removeKeyframe(clip.id, i)}>
                    <Trash2 size={10} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Section>
      )}

      {isVisual && (
        <Section title={t('insp.filters')} defaultOpen={false}>
          <div className="mb-2 grid w-full grid-cols-3 gap-1.5 overflow-hidden">
            {FILTER_PRESETS.map((p) => {
              const preset = { ...DEFAULT_FILTERS, ...p.f }
              const active = (Object.keys(preset) as (keyof Filters)[]).every((k) => Math.abs(Number(clip.filters[k]) - Number(preset[k])) < 0.011)
              return (
                <FilterTile
                  key={p.name}
                  src={asset?.thumbnail}
                  filters={preset}
                  active={active}
                  label={t(p.name)}
                  onClick={() => updateFilters(clip.id, preset)}
                />
              )
            })}
          </div>
          <Slider label={t('insp.bright')} min={0.2} max={2} step={0.01} value={clip.filters.brightness} onChange={(v) => updateFilters(clip.id, { brightness: v })} />
          <Slider label={t('insp.contrast')} min={0.2} max={2.5} step={0.01} value={clip.filters.contrast} onChange={(v) => updateFilters(clip.id, { contrast: v })} />
          <Slider label={t('insp.saturate')} min={0} max={2.5} step={0.01} value={clip.filters.saturation} onChange={(v) => updateFilters(clip.id, { saturation: v })} />
          <Slider label={t('insp.hue')} min={-180} max={180} step={1} value={clip.filters.hue} onChange={(v) => updateFilters(clip.id, { hue: v })} />
          <Slider label="Blur" min={0} max={20} step={0.1} value={clip.filters.blur} onChange={(v) => updateFilters(clip.id, { blur: v })} />
          <Slider label={t('insp.gray')} min={0} max={1} step={0.01} value={clip.filters.grayscale} onChange={(v) => updateFilters(clip.id, { grayscale: v })} />
          <Slider label={t('insp.sepia')} min={0} max={1} step={0.01} value={clip.filters.sepia} onChange={(v) => updateFilters(clip.id, { sepia: v })} />
          <Slider label={t('insp.vignette')} min={0} max={1} step={0.01} value={clip.filters.vignette} onChange={(v) => updateFilters(clip.id, { vignette: v })} />
        </Section>
      )}

      {isVisual && clip.type !== 'text' && clip.type !== 'sticker' && (
        <Section title={t('insp.cropBlend')} defaultOpen={false}>
          <Slider label={t('insp.left')} min={0} max={49} step={1} value={clip.crop.left} onChange={(v) => updateClip(clip.id, { crop: { ...clip.crop, left: v } })} />
          <Slider label={t('insp.right')} min={0} max={49} step={1} value={clip.crop.right} onChange={(v) => updateClip(clip.id, { crop: { ...clip.crop, right: v } })} />
          <Slider label={t('insp.top')} min={0} max={49} step={1} value={clip.crop.top} onChange={(v) => updateClip(clip.id, { crop: { ...clip.crop, top: v } })} />
          <Slider label={t('insp.bottom')} min={0} max={49} step={1} value={clip.crop.bottom} onChange={(v) => updateClip(clip.id, { crop: { ...clip.crop, bottom: v } })} />
          <div className="mt-1 grid grid-cols-2 gap-1">
            <Toggle label={t('insp.flipH')} value={clip.flipH} onChange={(v) => updateClip(clip.id, { flipH: v })} />
            <Toggle label={t('insp.flipV')} value={clip.flipV} onChange={(v) => updateClip(clip.id, { flipV: v })} />
          </div>
          <Select
            label={t('insp.blend')}
            value={clip.blendMode}
            onChange={(v) => updateClip(clip.id, { blendMode: v as GlobalCompositeOperation })}
            options={[
              'source-over',
              'lighten',
              'screen',
              'overlay',
              'darken',
              'multiply',
              'color-dodge',
              'hard-light',
              'soft-light',
              'difference',
              'exclusion',
            ].map((m) => ({ value: m, label: m }))}
          />
        </Section>
      )}

      {clip.type === 'video' && (
        <Section title={t('insp.chroma')} defaultOpen={false}>
          <Toggle label={t('insp.removeColour')} value={clip.chroma.enabled} onChange={(v) => updateClip(clip.id, { chroma: { ...clip.chroma, enabled: v } })} />
          {clip.chroma.enabled && (
            <>
              <Color label="Colour" value={clip.chroma.color} onChange={(v) => updateClip(clip.id, { chroma: { ...clip.chroma, color: v } })} />
              <Slider label={t('insp.similar')} min={1} max={100} step={1} value={clip.chroma.similarity} onChange={(v) => updateClip(clip.id, { chroma: { ...clip.chroma, similarity: v } })} />
              <Slider label={t('insp.smooth')} min={0} max={100} step={1} value={clip.chroma.smoothness} onChange={(v) => updateClip(clip.id, { chroma: { ...clip.chroma, smoothness: v } })} />
            </>
          )}
        </Section>
      )}

      {clip.type !== 'text' && clip.type !== 'sticker' && clip.type !== 'image' && (
        <Section title={t('insp.speed')}>
          <Slider label={t('insp.speed')} min={0.1} max={10} step={0.05} value={clip.speed} onChange={(v) => updateClip(clip.id, { speed: v })} />
          <div className="mb-1 mt-1 text-[11px] text-neutral-400">{t('insp.speedCurve')}</div>
          <div className="mb-2 flex flex-wrap gap-1">
            {(['none', 'rampUp', 'rampDown', 'slowMiddle', 'fastMiddle'] as const).map((c) => (
              <Btn
                key={c}
                size="sm"
                active={(clip.speedCurve || 'none') === c}
                onClick={() => updateClip(clip.id, { speedCurve: c })}
              >
                {t(`curve.${c}` as any)}
              </Btn>
            ))}
          </div>
          {clip.speedCurve && clip.speedCurve !== 'none' && (
            <Slider
              label={t('insp.curveAmount')}
              min={0.1}
              max={0.9}
              step={0.05}
              value={clip.curveAmount ?? 0.5}
              onChange={(v) => updateClip(clip.id, { curveAmount: v })}
            />
          )}
          <Row label={t('insp.presets')}>
            {[0.25, 0.5, 1, 1.5, 2, 4].map((s) => (
              <Btn key={s} size="sm" active={Math.abs(clip.speed - s) < 0.01} onClick={() => updateClip(clip.id, { speed: s })}>
                {s}×
              </Btn>
            ))}
          </Row>
          <Toggle label={t('insp.reverse')} value={clip.reverse} onChange={(v) => updateClip(clip.id, { reverse: v })} />
          {clip.speed !== 1 && (
            <p className="mt-1 text-[10px] text-neutral-500">
              {t('insp.speedNote', { d: clip.duration.toFixed(2) })}
            </p>
          )}
        </Section>
      )}

      {(clip.type === 'video' || clip.type === 'audio') && (
        <Section title={t('insp.audio')}>
          <Slider label={t('insp.volume')} min={0} max={2} step={0.01} value={clip.volume} onChange={(v) => updateClip(clip.id, { volume: v })} />
          <Slider label={t('insp.fadeIn')} min={0} max={5} step={0.1} value={clip.fadeIn} onChange={(v) => updateClip(clip.id, { fadeIn: v })} />
          <Slider label={t('insp.fadeOut')} min={0} max={5} step={0.1} value={clip.fadeOut} onChange={(v) => updateClip(clip.id, { fadeOut: v })} />
          <Toggle label={t('insp.muteClip')} value={clip.muted} onChange={(v) => updateClip(clip.id, { muted: v })} />
          {clip.type === 'video' && (
            <Btn size="sm" className="mt-2 w-full" onClick={() => detachAudio(clip.id)}>
              <Music2 size={11} /> {t('insp.detach')}
            </Btn>
          )}
        </Section>
      )}

      {isVisual && clip.type !== 'text' && clip.type !== 'sticker' && (
        <Section title={t('insp.transitions')} defaultOpen={false}>
          <div className="mb-1 text-[11px] text-neutral-400">{t('insp.in')}</div>
          <div className="mb-1 flex flex-wrap gap-1">
            {TRANSITIONS.map((o) => {
              const active = (clip.transitionIn?.type || 'none') === o.value
              return (
                <button
                  key={'in' + o.value}
                  onClick={() =>
                    setTransition(clip.id, 'in', o.value === 'none' ? null : { type: o.value, duration: clip.transitionIn?.duration || 0.5 })
                  }
                  className={`rounded border px-2 py-1 text-[10px] ${
                    active ? 'border-accent bg-accent/15 text-accent' : 'border-ink-700 bg-ink-800 text-neutral-300'
                  }`}
                >
                  {t(o.label)}
                </button>
              )
            })}
          </div>
          {clip.transitionIn && clip.transitionIn.type !== 'none' && (
            <Slider
              label={t('insp.inDur')}
              min={0.1}
              max={3}
              step={0.05}
              value={clip.transitionIn.duration}
              onChange={(v) => setTransition(clip.id, 'in', { type: clip.transitionIn!.type, duration: v })}
            />
          )}
          <div className="mb-1 mt-2 text-[11px] text-neutral-400">{t('insp.out')}</div>
          <div className="mb-1 flex flex-wrap gap-1">
            {TRANSITIONS.map((o) => {
              const active = (clip.transitionOut?.type || 'none') === o.value
              return (
                <button
                  key={'out' + o.value}
                  onClick={() =>
                    setTransition(clip.id, 'out', o.value === 'none' ? null : { type: o.value, duration: clip.transitionOut?.duration || 0.5 })
                  }
                  className={`rounded border px-2 py-1 text-[10px] ${
                    active ? 'border-accent bg-accent/15 text-accent' : 'border-ink-700 bg-ink-800 text-neutral-300'
                  }`}
                >
                  {t(o.label)}
                </button>
              )
            })}
          </div>
          <p className="mt-1 text-[10px] text-neutral-500">
            {t('insp.transitionNote')}
          </p>
        </Section>
      )}

      <div className="mt-auto border-t border-ink-800 p-3 text-[10px] text-neutral-500">
        {asset ? t('insp.source', { w: asset.width, h: asset.height, d: asset.duration.toFixed(2) }) : t('insp.generated')}
        <div className="mt-1 flex items-center gap-1">
          <Sparkles size={10} className="text-accent" /> {t('insp.range', { a: clip.start.toFixed(2), b: (clip.start + clip.duration).toFixed(2) })}
        </div>
      </div>
    </div>
  )
}
