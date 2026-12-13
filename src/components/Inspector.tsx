import React, { useRef, useState } from 'react'
import { VELOCITY_PRESETS } from '../lib/velocity'
import { fitGrade, sampleClipFrame, type ColourStats } from '../lib/colourMatch'
import CurveEditor from './inspector/CurveEditor'
import AnimatedSlider from './inspector/AnimatedSlider'
import AnimatedColor from './inspector/AnimatedColor'
import LutRow from './inspector/LutRow'
import { Diamond, Trash2, Type, Music2, Film, Sticker as StickerIcon, Sparkles } from 'lucide-react'
import ProjectPanel from './inspector/ProjectPanel'
import HslPanel from './inspector/HslPanel'
import { useEditor, DEFAULT_FILTERS } from '../store'
import type { Clip, Ease, Filters, TransitionType } from '../types'
import { ANIM_BY_ID } from '../lib/animations'
import { animationKeyframes } from '../lib/animationTypes'
import AnimationPicker from './inspector/AnimationPicker'
import EffectsSection from './inspector/EffectsSection'
import ColorWheels from './inspector/ColorWheels'
import AudioSection from './inspector/AudioSection'
import ReframeSection from './inspector/ReframeSection'
import StabilizeSection from './inspector/StabilizeSection'
import FilterGrid from './inspector/FilterGrid'
import TransitionPicker from './inspector/TransitionPicker'
import { ASPECTS, type AspectKey } from '../types'
import { Btn, Color, Num, Row, Section, Select, Slider, Toggle } from './ui'
import { useT, type StringKey } from '../i18n'
import { FONT_OPTIONS, TEXT_PRESETS } from '../lib/textStyle'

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
  const applyVelocity = useEditor((s) => s.applyVelocity)
  const copyGrade = useEditor((s) => s.copyGrade)
  const pasteGrade = useEditor((s) => s.pasteGrade)
  const hasGrade = useEditor((s) => !!s.gradeClipboard)
  const [colourNote, setColourNote] = useState<string | null>(null)
  const colourSample = useRef<ColourStats | null>(null)
  const addKeyframe = useEditor((s) => s.addKeyframe)
  const removeKeyframe = useEditor((s) => s.removeKeyframe)
  const clearKeyframes = useEditor((s) => s.clearKeyframes)
  const detachAudio = useEditor((s) => s.detachAudio)
  const setAspect = useEditor((s) => s.setAspect)
  const setBackground = useEditor((s) => s.setBackground)
  const setFps = useEditor((s) => s.setFps)

  // the desktop column shows one tool at a time, the way the phone sheet does,
  // instead of a stack of a dozen collapsed headers to scroll through
  const [openSection, setOpenSection] = useState<string>('transform')
  const clip = forceProject ? null : project.clips.find((c) => c.id === selectedId) || null
  const asset = clip?.assetId ? assets[clip.assetId] : undefined
  const localTime = clip ? Math.max(0, Math.min(clip.duration, time - clip.start)) : 0

  const applyMotion = (c: Clip, frames: { time: number; x: number; y: number; scale: number; rotation: number; opacity: number }[]) => {
    updateClip(c.id, {
      keyframes: frames.map((f) => ({ ...f, time: Math.max(0, Math.min(c.duration, f.time)) })).sort((a, b) => a.time - b.time),
    })
  }

  if (!clip) return <ProjectPanel />

  const inspectorTabs: { id: string; label: string }[] = [
    ...(clip.type === 'text' ? [{ id: 'text', label: t('insp.text') }] : []),
    ...(clip.type === 'sticker' ? [{ id: 'sticker', label: t('insp.sticker') }] : []),
    ...(clip.type !== 'audio' && clip.type !== 'adjustment' ? [{ id: 'transform', label: t('insp.transform') }] : []),
    ...(clip.type !== 'adjustment' ? [{ id: 'filters', label: t('insp.filters') }] : []),
    ...(clip.type !== 'text' && clip.type !== 'sticker' && clip.type !== 'audio'
      ? [
          { id: 'wheels', label: t('insp.wheels') },
          { id: 'mask', label: t('insp.mask') },
          { id: 'crop', label: t('insp.cropBlend') },
        ]
      : []),
    ...(clip.type === 'video' ? [{ id: 'chroma', label: t('insp.chroma') }] : []),
    ...(clip.type !== 'text' && clip.type !== 'sticker' && clip.type !== 'image' ? [{ id: 'speed', label: t('insp.speed') }] : []),
    ...(clip.type !== 'audio' && clip.type !== 'adjustment' && clip.type !== 'text' && clip.type !== 'sticker'
      ? [{ id: 'transitions', label: t('insp.transitions') }]
      : []),
  ]

  const isVisual = clip.type !== 'audio'
  const isLayer = clip.type === 'adjustment'
  const Icon = clip.type === 'text' ? Type : clip.type === 'audio' ? Music2 : clip.type === 'sticker' ? StickerIcon : Film

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-ink-900">
      <div className="flex items-center gap-2 border-b border-ink-800 px-3 py-2">
        <Icon size={13} className="text-accent" />
        <span className="truncate text-[11px] font-semibold text-neutral-200">{clip.name}</span>
        <span className="ml-auto rounded bg-ink-800 px-1.5 py-0.5 text-[9px] uppercase text-neutral-400">{clip.type}</span>
      </div>

      <div className="flex shrink-0 flex-wrap gap-1 border-b border-ink-800 px-2 py-1.5">
        {inspectorTabs.map((tb) => (
          <button
            key={tb.id}
            onClick={() => setOpenSection(tb.id)}
            className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] ${
              openSection === tb.id ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300 hover:bg-ink-700'
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {clip.type === 'text' && clip.text && (
        <Section title={t('insp.text')} open={openSection === 'text'} onToggle={() => setOpenSection('text')} hideWhenClosed>
          <textarea
            dir="auto"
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
          <AnimatedSlider clip={clip} path="text.fontSize" label={t('insp.size')} min={8} max={320} step={1} value={clip.text.fontSize} onChange={(v) => updateText(clip.id, { fontSize: v })} />
          <Select
            label={t('insp.weight')}
            value={String(clip.text.fontWeight)}
            onChange={(v) => updateText(clip.id, { fontWeight: parseInt(v) })}
            options={[300, 400, 500, 600, 700, 800, 900].map((w) => ({ value: String(w), label: String(w) }))}
          />
          <AnimatedColor clip={clip} path="text.color" label={t('insp.colour')} value={clip.text.color} onChange={(v) => updateText(clip.id, { color: v })} />
          <Row label={t('insp.align')}>
            {(['left', 'center', 'right'] as const).map((a) => (
              <Btn key={a} size="sm" active={clip.text!.align === a} onClick={() => updateText(clip.id, { align: a })}>
                {t(('insp.' + a) as StringKey)}
              </Btn>
            ))}
          </Row>
          <AnimatedSlider clip={clip} path="text.lineHeight" label={t('insp.line')} min={0.7} max={2.5} step={0.05} value={clip.text.lineHeight} onChange={(v) => updateText(clip.id, { lineHeight: v })} />
          <AnimatedSlider clip={clip} path="text.letterSpacing" label={t('insp.spacing')} min={-5} max={30} step={0.5} value={clip.text.letterSpacing} onChange={(v) => updateText(clip.id, { letterSpacing: v })} />
          <Color label={t('insp.stroke')} value={clip.text.strokeColor} onChange={(v) => updateText(clip.id, { strokeColor: v })} />
          <AnimatedSlider clip={clip} path="text.strokeWidth" label={t('insp.strokeW')} min={0} max={30} step={1} value={clip.text.strokeWidth} onChange={(v) => updateText(clip.id, { strokeWidth: v })} />
          <Color label={t('insp.box')} value={clip.text.backgroundColor} onChange={(v) => updateText(clip.id, { backgroundColor: v })} />
          <AnimatedSlider clip={clip} path="text.padding" label={t('insp.padding')} min={0} max={80} step={1} value={clip.text.padding} onChange={(v) => updateText(clip.id, { padding: v })} />
          <div className="mt-2 grid grid-cols-2 gap-1">
            <Toggle label={t('insp.shadow')} value={clip.text.shadow} onChange={(v) => updateText(clip.id, { shadow: v })} />
            <Toggle label={t('insp.italic')} value={clip.text.italic} onChange={(v) => updateText(clip.id, { italic: v })} />
            <Toggle label={t('insp.upper')} value={clip.text.uppercase} onChange={(v) => updateText(clip.id, { uppercase: v })} />
            <Toggle label={t('insp.highlight')} value={clip.text.highlight} onChange={(v) => updateText(clip.id, { highlight: v })} />
          </div>
        </Section>
      )}

      {clip.type === 'sticker' && (
        <Section title={t('insp.sticker')} open={openSection === 'sticker'} onToggle={() => setOpenSection('sticker')} hideWhenClosed>
          {clip.sticker?.shape ? (
            <Row label={t('insp.shapeColour')}>
              <input
                type="color"
                value={clip.sticker.color || '#ff6b1a'}
                onChange={(e) => updateClip(clip.id, { sticker: { ...clip.sticker, color: e.target.value } })}
                className="h-7 w-12 cursor-pointer rounded border border-ink-700 bg-transparent"
              />
            </Row>
          ) : (
            <Row label={t('insp.emoji')}>
              <input
                className="w-20 rounded bg-ink-800 px-2 py-1 text-center text-lg"
                value={clip.sticker?.emoji || ''}
                onChange={(e) => updateClip(clip.id, { sticker: { emoji: e.target.value.slice(0, 4) } })}
              />
            </Row>
          )}
        </Section>
      )}

      {isVisual && !isLayer && (
        <Section title={t('insp.transform')} open={openSection === 'transform'} onToggle={() => setOpenSection('transform')} hideWhenClosed>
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
                <AnimationPicker
                  onPick={(id) => {
                    const spec = ANIM_BY_ID.get(id)
                    if (spec) updateClip(clip.id, { keyframes: animationKeyframes(clip, spec, side) })
                  }}
                />
                <div className="flex flex-wrap gap-1">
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
                  <select
                    value={k.ease || 'inOut'}
                    onChange={(e) =>
                      updateClip(clip.id, {
                        keyframes: clip.keyframes.map((x, j) => (j === i ? { ...x, ease: e.target.value as Ease } : x)),
                      })
                    }
                    className="ml-auto rounded border border-ink-700 bg-ink-850 px-1 py-0.5 text-[10px] text-neutral-300"
                    title={t('insp.ease')}
                  >
                    {(['inOut', 'linear', 'in', 'out', 'hold'] as Ease[]).map((id) => (
                      <option key={id} value={id}>{t(('ease.' + id) as StringKey)}</option>
                    ))}
                  </select>
                  <button className="text-neutral-500 hover:text-red-400" onClick={() => removeKeyframe(clip.id, i)}>
                    <Trash2 size={10} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Section>
      )}

      {isVisual && (
        <>
        {!isLayer && <ReframeSection clip={clip} asset={asset} />}
        {!isLayer && clip.type === 'video' && <StabilizeSection clip={clip} asset={asset} />}
        {isLayer && <HslPanel clip={clip} />}
        <Section title={t('insp.filters')} defaultOpen={false} open={openSection === 'filters'} onToggle={() => setOpenSection('filters')} hideWhenClosed>
          <div className="mb-2 flex gap-1">
            <Btn size="sm" className="flex-1" onClick={() => copyGrade(clip.id)}>
              {t('mt.copyGrade')}
            </Btn>
            <Btn size="sm" className="flex-1" disabled={!hasGrade} onClick={() => pasteGrade(clip.id)}>
              {t('mt.pasteGrade')}
            </Btn>
          </div>
          <div className="mb-2 flex gap-1">
            <Btn
              size="sm"
              className="flex-1"
              onClick={async () => {
                const stats = await sampleClipFrame(project, assets, clip)
                if (!stats) return
                colourSample.current = stats
                setColourNote(
                  t('match.sampled', {
                    r: Math.round(stats.mean[0]),
                    g: Math.round(stats.mean[1]),
                    b: Math.round(stats.mean[2]),
                  }),
                )
              }}
            >
              {t('match.sample')}
            </Btn>
            <Btn
              size="sm"
              className="flex-1"
              disabled={!colourSample.current}
              onClick={async () => {
                const source = colourSample.current
                if (!source) return
                const here = await sampleClipFrame(project, assets, clip)
                if (!here) return
                const fit = fitGrade(source, here)
                updateClip(clip.id, { filters: { ...clip.filters, ...fit } })
                setColourNote(
                  t('match.applied', {
                    b: (fit.brightness ?? 1).toFixed(2),
                    c: (fit.contrast ?? 1).toFixed(2),
                    s: (fit.saturation ?? 1).toFixed(2),
                  }),
                )
              }}
            >
              {t('match.apply')}
            </Btn>
          </div>
          {colourNote && <div className="mb-2 px-1 text-[10px] text-neutral-500">{colourNote}</div>}
          <div className="mb-1 mt-1 text-[11px] text-neutral-400">{t('curve.title')}</div>
          <CurveEditor clip={clip} />
          <LutRow clip={clip} />
          {isLayer && <p className="mb-2 text-[10px] leading-relaxed text-neutral-500">{t('insp.adjustNote')}</p>}
          <FilterGrid src={asset?.thumbnail} current={clip.filters} onPick={(f) => updateFilters(clip.id, f)} />
          <AnimatedSlider clip={clip} path="filters.brightness" value={clip.filters.brightness} onChange={(v) => updateFilters(clip.id, { brightness: v })} label={t('insp.bright')} min={0.2} max={2} step={0.01} />
          <AnimatedSlider clip={clip} path="filters.contrast" value={clip.filters.contrast} onChange={(v) => updateFilters(clip.id, { contrast: v })} label={t('insp.contrast')} min={0.2} max={2.5} step={0.01} />
          <AnimatedSlider clip={clip} path="filters.saturation" value={clip.filters.saturation} onChange={(v) => updateFilters(clip.id, { saturation: v })} label={t('insp.saturate')} min={0} max={2.5} step={0.01} />
          <AnimatedSlider clip={clip} path="filters.hue" value={clip.filters.hue} onChange={(v) => updateFilters(clip.id, { hue: v })} label={t('insp.hue')} min={-180} max={180} step={1} />
          <AnimatedSlider clip={clip} path="filters.blur" value={clip.filters.blur} onChange={(v) => updateFilters(clip.id, { blur: v })} label="Blur" min={0} max={20} step={0.1} />
          <AnimatedSlider clip={clip} path="filters.grayscale" value={clip.filters.grayscale} onChange={(v) => updateFilters(clip.id, { grayscale: v })} label={t('insp.gray')} min={0} max={1} step={0.01} />
          <AnimatedSlider clip={clip} path="filters.sepia" value={clip.filters.sepia} onChange={(v) => updateFilters(clip.id, { sepia: v })} label={t('insp.sepia')} min={0} max={1} step={0.01} />
          <AnimatedSlider clip={clip} path="filters.vignette" value={clip.filters.vignette} onChange={(v) => updateFilters(clip.id, { vignette: v })} label={t('insp.vignette')} min={0} max={1} step={0.01} />
        </Section>
        </>
      )}

      {isVisual && clip.type !== 'text' && clip.type !== 'sticker' && (
        <>
        <EffectsSection clip={clip} src={asset?.thumbnail} onChange={(effect) => updateClip(clip.id, { effect })} />
        <Section title={t('insp.wheels')} defaultOpen={false} open={openSection === 'wheels'} onToggle={() => setOpenSection('wheels')} hideWhenClosed>
          <ColorWheels clip={clip} value={clip.wheels} onChange={(wheels) => updateClip(clip.id, { wheels })} />
        </Section>
        {!isLayer && <Section title={t('insp.mask')} defaultOpen={false} open={openSection === 'mask'} onToggle={() => setOpenSection('mask')} hideWhenClosed>
          <div className="mb-1 flex flex-wrap gap-1">
            {(['none', 'linear', 'rect', 'circle', 'band'] as const).map((shape) => (
              <button
                key={shape}
                onClick={() => updateClip(clip.id, { mask: { ...clip.mask, shape } })}
                className={`rounded border px-2 py-1 text-[10px] ${
                  clip.mask.shape === shape ? 'border-accent bg-accent/15 text-accent' : 'border-ink-700 bg-ink-800 text-neutral-300'
                }`}
              >
                {t(`mask.${shape}` as StringKey)}
              </button>
            ))}
          </div>
          {clip.mask.shape !== 'none' && (
            <>
              <AnimatedSlider clip={clip} path="mask.x" label={t('mask.x')} min={-1} max={1} step={0.01} value={clip.mask.x} onChange={(v) => updateClip(clip.id, { mask: { ...clip.mask, x: v } })} />
              <AnimatedSlider clip={clip} path="mask.y" label={t('mask.y')} min={-1} max={1} step={0.01} value={clip.mask.y} onChange={(v) => updateClip(clip.id, { mask: { ...clip.mask, y: v } })} />
              <AnimatedSlider clip={clip} path="mask.width" label={t('mask.w')} min={0.02} max={2} step={0.01} value={clip.mask.width} onChange={(v) => updateClip(clip.id, { mask: { ...clip.mask, width: v } })} />
              <AnimatedSlider clip={clip} path="mask.height" label={t('mask.h')} min={0.02} max={2} step={0.01} value={clip.mask.height} onChange={(v) => updateClip(clip.id, { mask: { ...clip.mask, height: v } })} />
              <AnimatedSlider clip={clip} path="mask.rotation" label={t('mask.rot')} min={-180} max={180} step={1} value={clip.mask.rotation} onChange={(v) => updateClip(clip.id, { mask: { ...clip.mask, rotation: v } })} />
              <AnimatedSlider clip={clip} path="mask.feather" label={t('mask.feather')} min={0} max={0.25} step={0.01} value={clip.mask.feather ?? 0} onChange={(v) => updateClip(clip.id, { mask: { ...clip.mask, feather: v } })} />
              <Toggle label={t('mask.invert')} value={clip.mask.invert} onChange={(v) => updateClip(clip.id, { mask: { ...clip.mask, invert: v } })} />
            </>
          )}
        </Section>}

        {!isLayer && <Section title={t('insp.cropBlend')} defaultOpen={false} open={openSection === 'crop'} onToggle={() => setOpenSection('crop')} hideWhenClosed>
          <AnimatedSlider clip={clip} path="crop.left" label={t('insp.left')} min={0} max={49} step={1} value={clip.crop.left} onChange={(v) => updateClip(clip.id, { crop: { ...clip.crop, left: v } })} />
          <AnimatedSlider clip={clip} path="crop.right" label={t('insp.right')} min={0} max={49} step={1} value={clip.crop.right} onChange={(v) => updateClip(clip.id, { crop: { ...clip.crop, right: v } })} />
          <AnimatedSlider clip={clip} path="crop.top" label={t('insp.top')} min={0} max={49} step={1} value={clip.crop.top} onChange={(v) => updateClip(clip.id, { crop: { ...clip.crop, top: v } })} />
          <AnimatedSlider clip={clip} path="crop.bottom" label={t('insp.bottom')} min={0} max={49} step={1} value={clip.crop.bottom} onChange={(v) => updateClip(clip.id, { crop: { ...clip.crop, bottom: v } })} />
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
        </Section>}
        </>
      )}

      {clip.type === 'video' && (
        <Section title={t('insp.chroma')} defaultOpen={false} open={openSection === 'chroma'} onToggle={() => setOpenSection('chroma')} hideWhenClosed>
          <Toggle label={t('insp.removeColour')} value={clip.chroma.enabled} onChange={(v) => updateClip(clip.id, { chroma: { ...clip.chroma, enabled: v } })} />
          {clip.chroma.enabled && (
            <>
              <Color label="Colour" value={clip.chroma.color} onChange={(v) => updateClip(clip.id, { chroma: { ...clip.chroma, color: v } })} />
              <AnimatedSlider clip={clip} path="chroma.similarity" label={t('insp.similar')} min={1} max={100} step={1} value={clip.chroma.similarity} onChange={(v) => updateClip(clip.id, { chroma: { ...clip.chroma, similarity: v } })} />
              <AnimatedSlider clip={clip} path="chroma.smoothness" label={t('insp.smooth')} min={0} max={100} step={1} value={clip.chroma.smoothness} onChange={(v) => updateClip(clip.id, { chroma: { ...clip.chroma, smoothness: v } })} />
              <Slider
                label={t('insp.spill', { p: Math.round((clip.chroma.spill || 0) * 100) })}
                min={0}
                max={1}
                step={0.05}
                value={clip.chroma.spill || 0}
                onChange={(v) => updateClip(clip.id, { chroma: { ...clip.chroma, spill: v } })}
              />
            </>
          )}
        </Section>
      )}

      {!isLayer && clip.type !== 'text' && clip.type !== 'sticker' && clip.type !== 'image' && (
        <Section title={t('insp.speed')} open={openSection === 'speed'} onToggle={() => setOpenSection('speed')} hideWhenClosed>
          <AnimatedSlider clip={clip} path="speed" label={t('insp.speed')} min={0.1} max={10} step={0.05} value={clip.speed} onChange={(v) => updateClip(clip.id, { speed: v })} />
          <div className="mb-1 mt-1 text-[11px] text-neutral-400">{t('mt.velocity')}</div>
          <div className="mb-2 flex flex-wrap gap-1">
            {VELOCITY_PRESETS.map((p) => (
              <Btn key={p.id} size="sm" onClick={() => applyVelocity(clip.id, p.id)}>
                {t(p.labelKey as any)}
              </Btn>
            ))}
          </div>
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

      {(clip.type === 'video' || clip.type === 'audio') && <AudioSection clip={clip} asset={asset} />}

      {isVisual && !isLayer && clip.type !== 'text' && clip.type !== 'sticker' && (
        <Section title={t('insp.transitions')} defaultOpen={false} open={openSection === 'transitions'} onToggle={() => setOpenSection('transitions')} hideWhenClosed>
          <div className="mb-1 text-[11px] text-neutral-400">{t('insp.in')}</div>
          <TransitionPicker
            value={clip.transitionIn?.type || 'none'}
            onPick={(id) => setTransition(clip.id, 'in', id ? { type: id, duration: clip.transitionIn?.duration || 0.5 } : null)}
          />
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
          <TransitionPicker
            value={clip.transitionOut?.type || 'none'}
            onPick={(id) => setTransition(clip.id, 'out', id ? { type: id, duration: clip.transitionOut?.duration || 0.5 } : null)}
          />
          {clip.transitionOut && clip.transitionOut.type !== 'none' && (
            <Slider
              label={t('insp.inDur')}
              min={0.1}
              max={3}
              step={0.05}
              value={clip.transitionOut.duration}
              onChange={(v) => setTransition(clip.id, 'out', { type: clip.transitionOut!.type, duration: v })}
            />
          )}
          <p className="mt-1 text-[10px] text-neutral-500">{t('insp.transitionNote')}</p>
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
