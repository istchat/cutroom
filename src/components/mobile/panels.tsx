import React, { useState } from 'react'
import { RotateCcw, Sun, Contrast, Droplet, Palette, Wind, Circle, Thermometer, Aperture, Activity } from 'lucide-react'
import { useEditor } from '../../store'
import { fitGrade, sampleClipFrame, type ColourStats } from '../../lib/colourMatch'
import { useT } from '../../i18n'
import { useScopes } from '../preview/Scopes'
import { previewCanvas } from '../../lib/previewCanvas'
import FilterGrid from '../inspector/FilterGrid'
import AnimationPicker from '../inspector/AnimationPicker'
import TransitionPicker from '../inspector/TransitionPicker'
import EffectsSection from '../inspector/EffectsSection'
import ReframeSection from '../inspector/ReframeSection'
import StabilizeSection from '../inspector/StabilizeSection'
import { Slider, Toggle } from '../ui'
import type { Clip, MediaAsset } from '../../types'
import { hslActive } from '../../lib/hsl'
import { detectBeats } from '../../lib/beats'
import { decodeAudio } from '../../lib/media'
import { ANIM_BY_ID } from '../../lib/animations'
import { animationKeyframes } from '../../lib/animationTypes'

/** Shared shell for a phone tool panel: a label above, the control under it, nothing else. */
export function Field({ label, value, children }: { label: string; value?: string; children: React.ReactNode }) {
  return (
    <div className="px-3 py-2">
      <div className="mb-1 flex items-center justify-between text-[11px] text-neutral-400">
        <span>{label}</span>
        {value && <span dir="ltr" className="tabular-nums text-neutral-300">{value}</span>}
      </div>
      {children}
    </div>
  )
}

export function ResetBtn({ onClick }: { onClick: () => void }) {
  const t = useT()
  return (
    <button onClick={onClick} className="mx-3 my-3 flex items-center gap-1.5 rounded-lg border border-ink-700 px-3 py-2 text-[11px] text-neutral-300 active:bg-ink-800">
      <RotateCcw size={13} /> {t('mt.reset')}
    </button>
  )
}

/** Waveform, parade and vectorscope for the frame on screen, laid out to fit a phone sheet. */
export function ScopesPanel() {
  const t = useT()
  const refs = useScopes(previewCanvas, true)
  return (
    <div className="px-2 py-2">
      <div className="mb-1 flex justify-between text-[10px] text-neutral-400">
        <span>{t('scopes.wave')}</span>
        <span>{t('scopes.parade')}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <canvas ref={refs.waveRef as React.Ref<HTMLCanvasElement>} className="block w-full rounded bg-black" style={{ imageRendering: 'pixelated' }} />
        <canvas ref={refs.parRef as React.Ref<HTMLCanvasElement>} className="block w-full rounded bg-black" style={{ imageRendering: 'pixelated' }} />
      </div>
      <div className="mt-2 flex flex-col items-center">
        <canvas ref={refs.vecRef as React.Ref<HTMLCanvasElement>} className="block w-[108px] rounded-full bg-black" style={{ imageRendering: 'pixelated' }} />
        <div className="mt-1 text-[10px] text-neutral-400">{t('scopes.vector')}</div>
      </div>
    </div>
  )
}

export function VolumePanel({ clip }: { clip: Clip }) {
  const t = useT()
  const updateClip = useEditor((s) => s.updateClip)
  return (
    <div>
      <Field label={t('mt.volume')} value={`${Math.round((clip.volume ?? 1) * 100)}%`}>
        <Slider min={0} max={2} step={0.01} value={clip.volume ?? 1} onChange={(v) => updateClip(clip.id, { volume: v })} />
      </Field>
      <div className="px-3 pb-2">
        <Toggle label={t('mt.mute')} value={!!clip.muted} onChange={(v) => updateClip(clip.id, { muted: v })} />
      </div>
      <Field label={t('mt.fadeIn')} value={`${(clip.fadeIn ?? 0).toFixed(1)}s`}>
        <Slider min={0} max={Math.max(1, clip.duration)} step={0.1} value={clip.fadeIn ?? 0} onChange={(v) => updateClip(clip.id, { fadeIn: v })} />
      </Field>
      <Field label={t('mt.fadeOut')} value={`${(clip.fadeOut ?? 0).toFixed(1)}s`}>
        <Slider min={0} max={Math.max(1, clip.duration)} step={0.1} value={clip.fadeOut ?? 0} onChange={(v) => updateClip(clip.id, { fadeOut: v })} />
      </Field>
      <ResetBtn onClick={() => updateClip(clip.id, { volume: 1, muted: false, fadeIn: 0, fadeOut: 0 })} />
    </div>
  )
}


/** Beat detection on the phone: the same detector the desktop runs, with the
    count and tempo said plainly and the lines visible on the timeline ruler. */
export function BeatsPanel({ clip, asset }: { clip: Clip; asset?: MediaAsset }) {
  const t = useT()
  const beats = useEditor((s) => s.project.beats)
  const setBeats = useEditor((s) => s.setBeats)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <div className="px-3 py-2">
      <button
        disabled={!asset || busy}
        onClick={async () => {
          if (!asset) return
          setBusy(true)
          setNote(null)
          const buf = await decodeAudio(asset.blob)
          setBusy(false)
          if (!buf) {
            setNote(t('insp.beatsNone'))
            return
          }
          const found = detectBeats(buf)
          setBeats(found.times.map((x) => clip.start + x))
          setNote(found.bpm ? t('insp.beatsFound', { n: found.times.length, bpm: found.bpm }) : t('insp.beatsNone'))
        }}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-accent/60 bg-accent/10 px-3 py-2 text-[12px] font-semibold text-accent active:bg-accent/20 disabled:opacity-40"
      >
        <Activity size={13} /> {busy ? t('mt.working') : t('insp.detectBeats')}
      </button>
      {note && <p className="mt-2 text-[11px] leading-snug text-neutral-400">{note}</p>}
      <div className="mt-3 flex items-center justify-between text-[11px] text-neutral-400">
        <span>{t('mt.beatCount', { n: beats?.length || 0 })}</span>
        {!!beats?.length && (
          <button onClick={() => { setBeats([]); setNote(null) }} className="rounded-full border border-ink-700 px-2.5 py-1 text-[10px] text-neutral-300 active:bg-ink-800">
            {t('mt.clearBeats')}
          </button>
        )}
      </div>
    </div>
  )
}

export function SpeedPanel({ clip }: { clip: Clip }) {
  const t = useT()
  const updateClip = useEditor((s) => s.updateClip)
  const presets = [0.25, 0.5, 1, 1.5, 2, 4]
  return (
    <div>
      <div className="flex gap-1.5 overflow-x-auto px-3 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {presets.map((p) => (
          <button
            key={p}
            onClick={() => updateClip(clip.id, { speed: p })}
            dir="ltr"
            className={`shrink-0 rounded-full px-3 py-1.5 text-[12px] ${
              Math.abs((clip.speed ?? 1) - p) < 0.001 ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300'
            }`}
          >
            {p}×
          </button>
        ))}
      </div>
      <Field label={t('mt.speed')} value={`${(clip.speed ?? 1).toFixed(2)}×`}>
        <Slider min={0.25} max={4} step={0.05} value={clip.speed ?? 1} onChange={(v) => updateClip(clip.id, { speed: v })} />
      </Field>
      <div className="px-3 pb-2">
        <Toggle label={t('mt.keepPitch')} value={!!clip.preservePitch} onChange={(v) => updateClip(clip.id, { preservePitch: v })} />
      </div>
      {/* the speed curve used to live only in the desktop inspector */}
      <div className="px-3 pb-1 text-[11px] text-neutral-400">{t('insp.speedCurve')}</div>
      <div className="flex gap-1.5 overflow-x-auto px-3 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {(['none', 'rampUp', 'rampDown', 'slowMiddle', 'fastMiddle'] as const).map((c) => (
          <button
            key={c}
            data-curve={c}
            onClick={() => updateClip(clip.id, { speedCurve: c })}
            className={`shrink-0 rounded-full px-3 py-1.5 text-[12px] ${
              (clip.speedCurve || 'none') === c ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300'
            }`}
          >
            {t(`curve.${c}` as any)}
          </button>
        ))}
      </div>
      {clip.speedCurve && clip.speedCurve !== 'none' && (
        <Field label={t('insp.curveAmount')} value={`${(clip.curveAmount ?? 0.5).toFixed(2)}`}>
          <Slider min={0.1} max={0.9} step={0.05} value={clip.curveAmount ?? 0.5} onChange={(v) => updateClip(clip.id, { curveAmount: v })} />
        </Field>
      )}
      <ResetBtn onClick={() => updateClip(clip.id, { speed: 1, preservePitch: false, speedCurve: 'none' })} />
    </div>
  )
}

export function OpacityPanel({ clip }: { clip: Clip }) {
  const t = useT()
  const updateTransform = useEditor((s) => s.updateTransform)
  return (
    <div>
      <Field label={t('mt.opacity')} value={`${Math.round((clip.transform.opacity ?? 1) * 100)}%`}>
        <Slider min={0} max={1} step={0.01} value={clip.transform.opacity ?? 1} onChange={(v) => updateTransform(clip.id, { opacity: v })} />
      </Field>
      <ResetBtn onClick={() => updateTransform(clip.id, { opacity: 1 })} />
    </div>
  )
}

export function TransformPanel({ clip }: { clip: Clip }) {
  const t = useT()
  const updateTransform = useEditor((s) => s.updateTransform)
  const tr = clip.transform
  return (
    <div>
      <Field label="X" value={`${Math.round(tr.x)}`}>
        <Slider min={-960} max={960} step={1} value={tr.x} onChange={(v) => updateTransform(clip.id, { x: v })} />
      </Field>
      <Field label="Y" value={`${Math.round(tr.y)}`}>
        <Slider min={-540} max={540} step={1} value={tr.y} onChange={(v) => updateTransform(clip.id, { y: v })} />
      </Field>
      <Field label={t('mt.scale')} value={`${Math.round(tr.scale * 100)}%`}>
        <Slider min={0.1} max={4} step={0.01} value={tr.scale} onChange={(v) => updateTransform(clip.id, { scale: v })} />
      </Field>
      <Field label={t('mt.rotate')} value={`${Math.round(tr.rotation)}°`}>
        <Slider min={-180} max={180} step={1} value={tr.rotation} onChange={(v) => updateTransform(clip.id, { rotation: v })} />
      </Field>
      <ResetBtn onClick={() => updateTransform(clip.id, { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 })} />
    </div>
  )
}

const ADJUST_KEYS = [
  { key: 'brightness', min: 0.2, max: 2, label: 'mt.brightness', icon: Sun },
  { key: 'contrast', min: 0.2, max: 2.5, label: 'mt.contrast', icon: Contrast },
  { key: 'saturation', min: 0, max: 2.5, label: 'mt.saturation', icon: Droplet },
  { key: 'hue', min: -180, max: 180, label: 'mt.hue', icon: Palette },
  { key: 'blur', min: 0, max: 20, label: 'mt.blur', icon: Wind },
  { key: 'grayscale', min: 0, max: 1, label: 'mt.gray', icon: Circle },
  { key: 'sepia', min: 0, max: 1, label: 'mt.sepia', icon: Thermometer },
  { key: 'vignette', min: 0, max: 1, label: 'mt.vignette', icon: Aperture },
] as const

/** Adjust the way the phone app does it: a row of round icons, one slider, one reset. */
export function AdjustPanel({ clip }: { clip: Clip }) {
  const t = useT()
  const updateFilters = useEditor((s) => s.updateFilters)
  const updateClip = useEditor((s) => s.updateClip)
  const [active, setActive] = useState<(typeof ADJUST_KEYS)[number]['key']>('brightness')
  const item = ADJUST_KEYS.find((k) => k.key === active) || ADJUST_KEYS[0]
  const value = Number(clip.filters[item.key] ?? 1)
  const copyGrade = useEditor((s) => s.copyGrade)
  const pasteGrade = useEditor((s) => s.pasteGrade)
  const hasGrade = useEditor((s) => !!s.gradeClipboard)
  const project = useEditor((s) => s.project)
  const assets = useEditor((s) => s.assets)
  const [matchNote, setMatchNote] = useState<string | null>(null)
  const colourSample = React.useRef<ColourStats | null>(null)
  return (
    <div className="pb-2">
      <div className="flex gap-2 px-3 pt-3">
        <button
          onClick={() => copyGrade(clip.id)}
          className="flex-1 rounded-lg border border-ink-700 py-2 text-[12px] text-neutral-200 active:bg-ink-800"
        >
          {t('mt.copyGrade')}
        </button>
        <button
          onClick={() => pasteGrade(clip.id)}
          disabled={!hasGrade}
          className="flex-1 rounded-lg border border-ink-700 py-2 text-[12px] text-neutral-200 active:bg-ink-800 disabled:opacity-40"
        >
          {t('mt.pasteGrade')}
        </button>
      </div>
      <div className="flex gap-2 px-3 pt-2">
        <button
          onClick={async () => {
            const stats = await sampleClipFrame(project, assets, clip)
            if (!stats) return
            colourSample.current = stats
            setMatchNote(
              t('match.sampled', {
                r: Math.round(stats.mean[0]),
                g: Math.round(stats.mean[1]),
                b: Math.round(stats.mean[2]),
              }),
            )
          }}
          className="flex-1 rounded-lg border border-ink-700 py-2 text-[12px] text-neutral-200 active:bg-ink-800"
        >
          {t('match.sample')}
        </button>
        <button
          onClick={async () => {
            const source = colourSample.current
            if (!source) return
            const here = await sampleClipFrame(project, assets, clip)
            if (!here) return
            const fit = fitGrade(source, here)
            updateClip(clip.id, { filters: { ...clip.filters, ...fit } })
            setMatchNote(
              t('match.applied', {
                b: (fit.brightness ?? 1).toFixed(2),
                c: (fit.contrast ?? 1).toFixed(2),
                s: (fit.saturation ?? 1).toFixed(2),
              }),
            )
          }}
          disabled={!colourSample.current}
          className="flex-1 rounded-lg border border-ink-700 py-2 text-[12px] text-neutral-200 active:bg-ink-800 disabled:opacity-40"
        >
          {t('match.apply')}
        </button>
      </div>
      {matchNote && <div className="px-3 pt-1 text-[10px] text-neutral-500">{matchNote}</div>}
      <div className="flex gap-2 overflow-x-auto px-3 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {ADJUST_KEYS.map((k) => {
          const on = k.key === active
          const Icon = k.icon
          return (
            <button
              key={k.key}
              onClick={() => setActive(k.key)}
              className="flex w-[64px] shrink-0 flex-col items-center gap-1"
            >
              <span className={`flex h-11 w-11 items-center justify-center rounded-full ${on ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300'}`}>
                <Icon size={18} />
              </span>
              <span className={`w-full truncate text-center text-[9.5px] ${on ? 'text-accent' : 'text-neutral-400'}`}>{t(k.label as any)}</span>
            </button>
          )
        })}
      </div>
      <Field label={t(item.label as any)} value={String(Math.round(value * 100) / 100)}>
        <Slider
          min={item.min}
          max={item.max}
          step={0.01}
          value={value}
          onChange={(v) => updateFilters(clip.id, { [item.key]: v } as any)}
        />
      </Field>
      <ResetBtn onClick={() => updateFilters(clip.id, { brightness: 1, contrast: 1, saturation: 1, hue: 0, blur: 0, grayscale: 0, sepia: 0, vignette: 0 })} />
    </div>
  )
}

export function FiltersPanel({ clip, asset }: { clip: Clip; asset?: MediaAsset }) {
  const t = useT()
  const updateFilters = useEditor((s) => s.updateFilters)
  const [tab, setTab] = useState<'filters' | 'adjust'>('filters')
  return (
    <div>
      <div className="flex gap-2 border-b border-ink-800 px-3 py-2">
        {(['filters', 'adjust'] as const).map((k) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`rounded-full px-3 py-1 text-[11px] ${tab === k ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300'}`}
          >
            {t(k === 'filters' ? 'mt.filters' : 'mt.adjust')}
          </button>
        ))}
      </div>
      {tab === 'filters' ? (
        <div className="px-3 py-2">
          <FilterGrid src={asset?.thumbnail} current={clip.filters} onPick={(f) => updateFilters(clip.id, f)} />
        </div>
      ) : (
        <AdjustPanel clip={clip} />
      )}
    </div>
  )
}

export function AnimationsPanel({ clip, asset }: { clip: Clip; asset?: MediaAsset }) {
  const t = useT()
  const updateClip = useEditor((s) => s.updateClip)
  // the pick writes real keyframes on the clip, the same ones the desktop
  // inspector writes, so the card that was tapped is the move the clip performs
  const [picked, setPicked] = useState<string | null>(null)
  return (
    <div className="px-3 py-2">
      <div className="mb-1 text-[11px] text-neutral-400">{t('mt.animations')}</div>
      <AnimationPicker
        activeId={picked}
        onPick={(id) => {
          const spec = ANIM_BY_ID.get(id)
          if (!spec) return
          updateClip(clip.id, { keyframes: animationKeyframes(clip, spec, 'in') })
          setPicked(id)
        }}
      />
    </div>
  )
}

export function TransitionsPanel({ clip, asset }: { clip: Clip; asset?: MediaAsset }) {
  const t = useT()
  const setTransition = useEditor((s) => s.setTransition)
  const applyToAll = useEditor((s) => s.applyTransitionToAll)
  const current = clip.transitionIn?.type || 'none'
  const [done, setDone] = React.useState(0)
  return (
    <div className="px-3 py-2">
      <div className="mb-1 text-[11px] text-neutral-400">{t('mt.transitions')}</div>
      <TransitionPicker
        value={current}
        onPick={(id) => {
          setTransition(clip.id, 'in', id ? { type: id, duration: clip.transitionIn?.duration || 0.5 } : null)
          setDone(0)
        }}
      />
      <button
        onClick={() => setDone(applyToAll(clip.id))}
        className="mt-2 w-full rounded-lg border border-ink-700 py-2 text-[12px] text-neutral-200 active:bg-ink-800"
      >
        {done > 0 ? t('mt.appliedToAll', { n: done }) : t('mt.applyAll')}
      </button>
    </div>
  )
}

export function EffectsPanel({ clip, asset }: { clip: Clip; asset?: MediaAsset }) {
  const updateClip = useEditor((s) => s.updateClip)
  return (
    <div className="px-3 py-2">
      <EffectsSection clip={clip} src={asset?.thumbnail} onChange={(effect) => updateClip(clip.id, { effect })} alwaysOpen />
    </div>
  )
}

export function ReframeToolPanel({ clip, asset }: { clip: Clip; asset?: MediaAsset }) {
  return (
    <div className="px-3 py-2">
      <ReframeSection clip={clip} asset={asset} />
    </div>
  )
}

export function StabilizeToolPanel({ clip, asset }: { clip: Clip; asset?: MediaAsset }) {
  return (
    <div className="px-3 py-2">
      <StabilizeSection clip={clip} asset={asset} />
    </div>
  )
}

export function HslHint() {
  const t = useT()
  return <div className="px-3 py-4 text-[11px] text-neutral-500">{t('mt.hslHint')}</div>
}

export { hslActive }
