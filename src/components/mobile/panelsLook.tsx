import React, { useState } from 'react'
import { useEditor } from '../../store'
import { useT } from '../../i18n'
import { maskToPixels, trackBox, toMaskKeyframes } from '../../lib/tracker'
import { Field, ResetBtn } from './panels'
import { Slider, Toggle } from '../ui'
import type { Clip, Crop, MediaAsset } from '../../types'
import { PreviewCard, previewSrc } from '../PreviewCard'
import type { CSSProperties } from 'react'

/** Crop: the frame the source is cut to, as percentages of the picture. */
export function CropPanel({ clip, asset }: { clip: Clip; asset?: MediaAsset }) {
  const t = useT()
  const updateClip = useEditor((s) => s.updateClip)
  const c = clip.crop
  const set = (patch: Partial<Crop>) => updateClip(clip.id, { crop: { ...c, ...patch } })

  const ratios: { label: string; ratio: number | null }[] = [
    { label: t('mt.free'), ratio: null },
    { label: '1:1', ratio: 1 },
    { label: '4:5', ratio: 4 / 5 },
    { label: '16:9', ratio: 16 / 9 },
    { label: '9:16', ratio: 9 / 16 },
  ]

  function applyRatio(r: number | null) {
    if (r === null) {
      set({ top: 0, right: 0, bottom: 0, left: 0 })
      return
    }
    const w = asset?.width || 1920
    const h = asset?.height || 1080
    const src = w / h
    if (src > r) {
      const side = ((1 - r / src) / 2) * 100
      set({ left: side, right: side, top: 0, bottom: 0 })
    } else {
      const vert = ((1 - src / r) / 2) * 100
      set({ top: vert, bottom: vert, left: 0, right: 0 })
    }
  }

  const edges: { key: keyof Crop; label: string }[] = [
    { key: 'top', label: t('mt.cropTop') },
    { key: 'bottom', label: t('mt.cropBottom') },
    { key: 'left', label: t('mt.cropLeft') },
    { key: 'right', label: t('mt.cropRight') },
  ]

  return (
    <div>
      <div className="flex gap-1.5 overflow-x-auto px-3 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {ratios.map((r) => {
          const active =
            r.ratio === null
              ? c.top + c.right + c.bottom + c.left < 0.01
              : Math.abs(c.left - c.right) < 0.2 && Math.abs(c.top - c.bottom) < 0.2 && Math.abs(c.left + c.right + c.top + c.bottom) > 0.2
          return (
            <button
              key={r.label}
              onClick={() => applyRatio(r.ratio)}
              dir="ltr"
              className={`shrink-0 rounded-full px-3 py-1.5 text-[12px] ${active ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300'}`}
            >
              {r.label}
            </button>
          )
        })}
      </div>
      {edges.map((e) => (
        <Field key={e.key} label={e.label} value={`${c[e.key].toFixed(1)}%`}>
          <Slider min={0} max={45} step={0.5} value={c[e.key]} onChange={(v) => set({ [e.key]: v } as Partial<Crop>)} />
        </Field>
      ))}
      <div className="flex gap-2 px-3 pb-2">
        <div className="flex-1">
          <Toggle label={t('insp.flipH')} value={clip.flipH} onChange={(v) => updateClip(clip.id, { flipH: v })} />
        </div>
        <div className="flex-1">
          <Toggle label={t('insp.flipV')} value={clip.flipV} onChange={(v) => updateClip(clip.id, { flipV: v })} />
        </div>
      </div>
      <div className="px-3 pb-1 pt-1 text-[11px] text-neutral-400">{t('insp.blend')}</div>
      <div className="flex gap-1.5 overflow-x-auto px-3 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {['source-over', 'lighten', 'screen', 'overlay', 'darken', 'multiply', 'soft-light', 'difference'].map((m) => (
          <button
            key={m}
            data-blend={m}
            onClick={() => updateClip(clip.id, { blendMode: m as GlobalCompositeOperation })}
            dir="ltr"
            className={`shrink-0 rounded-full px-3 py-1.5 text-[12px] ${
              clip.blendMode === m ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300'
            }`}
          >
            {m === 'source-over' ? t('mt.normal') : m}
          </button>
        ))}
      </div>
      <ResetBtn onClick={() => set({ top: 0, right: 0, bottom: 0, left: 0 })} />
    </div>
  )
}

/**
 * Light: the exposure group, on the same filters the desktop inspector uses.
 * Each slider is named for what it actually does to the frame.
 */
export function LightPanel({ clip }: { clip: Clip }) {
  const t = useT()
  const updateFilters = useEditor((s) => s.updateFilters)
  const f = clip.filters
  return (
    <div>
      <Field label={t('mt.exposure')} value={`${Math.round(f.brightness * 100)}%`}>
        <Slider min={0.2} max={2} step={0.01} value={f.brightness} onChange={(v) => updateFilters(clip.id, { brightness: v })} />
      </Field>
      <Field label={t('mt.contrast')} value={`${Math.round(f.contrast * 100)}%`}>
        <Slider min={0.2} max={2.5} step={0.01} value={f.contrast} onChange={(v) => updateFilters(clip.id, { contrast: v })} />
      </Field>
      <Field label={t('mt.shadows')} value={`${Math.round(f.lift * 100)}%`}>
        <Slider min={0} max={1} step={0.01} value={f.lift} onChange={(v) => updateFilters(clip.id, { lift: v })} />
      </Field>
      <Field label={t('mt.glow')} value={`${Math.round(f.bloom * 100)}%`}>
        <Slider min={0} max={1} step={0.01} value={f.bloom} onChange={(v) => updateFilters(clip.id, { bloom: v })} />
      </Field>
      <Field label={t('mt.vignette')} value={`${Math.round(f.vignette * 100)}%`}>
        <Slider min={0} max={1} step={0.01} value={f.vignette} onChange={(v) => updateFilters(clip.id, { vignette: v })} />
      </Field>
      <div className="px-3 pb-1 text-[10px] leading-relaxed text-neutral-500">{t('mt.lightNote')}</div>
      <ResetBtn onClick={() => updateFilters(clip.id, { brightness: 1, contrast: 1, lift: 0, bloom: 0, vignette: 0 })} />
    </div>
  )
}

/** Motion blur: a directional smear, drawn as a trail of offset copies. */
export function MotionBlurPanel({ clip }: { clip: Clip }) {
  const t = useT()
  const updateClip = useEditor((s) => s.updateClip)
  const mb = clip.motionBlur || { amount: 0, angle: 0 }
  const set = (patch: Partial<{ amount: number; angle: number }>) => updateClip(clip.id, { motionBlur: { ...mb, ...patch } })
  const dirs: { label: string; angle: number }[] = [
    { label: t('mt.dirH'), angle: 0 },
    { label: t('mt.dirV'), angle: 90 },
    { label: t('mt.dirD'), angle: 45 },
  ]
  return (
    <div>
      <div className="flex gap-1.5 px-3 pt-3">
        {dirs.map((d) => (
          <button
            key={d.label}
            onClick={() => set({ angle: d.angle })}
            className={`rounded-full px-3 py-1.5 text-[12px] ${Math.abs(mb.angle - d.angle) < 1 ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300'}`}
          >
            {d.label}
          </button>
        ))}
      </div>
      <Field label={t('mt.amount')} value={`${Math.round(mb.amount * 100)}%`}>
        <Slider min={0} max={1} step={0.01} value={mb.amount} onChange={(v) => set({ amount: v })} />
      </Field>
      <Field label={t('mt.angle')} value={`${Math.round(mb.angle)}°`}>
        <Slider min={-180} max={180} step={1} value={mb.angle} onChange={(v) => set({ angle: v })} />
      </Field>
      <div className="px-3 pb-1 text-[10px] leading-relaxed text-neutral-500">{t('mt.motionBlurNote')}</div>
      <ResetBtn onClick={() => set({ amount: 0, angle: 0 })} />
    </div>
  )
}

/**
 * Retouch: the smoothing half of CapCut's retouch, done without a face model.
 * It softens and lifts the whole frame, so the panel says so.
 */
export function RetouchPanel({ clip }: { clip: Clip }) {
  const t = useT()
  const updateFilters = useEditor((s) => s.updateFilters)
  const f = clip.filters
  return (
    <div>
      <Field label={t('mt.smooth')} value={`${f.blur.toFixed(1)}px`}>
        <Slider min={0} max={6} step={0.1} value={f.blur} onChange={(v) => updateFilters(clip.id, { blur: v })} />
      </Field>
      <Field label={t('mt.glow')} value={`${Math.round(f.bloom * 100)}%`}>
        <Slider min={0} max={1} step={0.01} value={f.bloom} onChange={(v) => updateFilters(clip.id, { bloom: v })} />
      </Field>
      <Field label={t('mt.warmth')} value={`${Math.round(f.sepia * 100)}%`}>
        <Slider min={0} max={0.6} step={0.01} value={f.sepia} onChange={(v) => updateFilters(clip.id, { sepia: v })} />
      </Field>
      <div className="px-3 pb-1 text-[10px] leading-relaxed text-neutral-500">{t('mt.retouchNote')}</div>
      <ResetBtn onClick={() => updateFilters(clip.id, { blur: 0, bloom: 0, sepia: 0 })} />
    </div>
  )
}

/**
 * Video quality: the export settings for the whole project, kept on the project
 * so the export dialog opens with them instead of asking again.
 */
export function QualityPanel() {
  const t = useT()
  const project = useEditor((s) => s.project)
  const setExportQuality = useEditor((s) => s.setExportQuality)
  const q = project.exportQuality || { quality: '1080' as const, fps: project.fps, bitrate: 12 }
  const options: { value: '2160' | '1080' | '720' | '480'; label: string }[] = [
    { value: '2160', label: '4K' },
    { value: '1080', label: '1080p' },
    { value: '720', label: '720p' },
    { value: '480', label: '480p' },
  ]
  return (
    <div>
      <div className="px-3 pt-3 text-[11px] text-neutral-400">{t('mt.resolution')}</div>
      <div className="flex gap-1.5 px-3 pt-2">
        {options.map((o) => (
          <button
            key={o.value}
            onClick={() => setExportQuality({ quality: o.value })}
            dir="ltr"
            className={`flex-1 rounded-lg py-2 text-[12px] ${q.quality === o.value ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-300'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <Field label={t('mt.bitrate')} value={`${q.bitrate} Mbps`}>
        <Slider min={2} max={80} step={1} value={q.bitrate} onChange={(v) => setExportQuality({ bitrate: v })} />
      </Field>
      <Field label={t('mt.frameRate')} value={`${q.fps} fps`}>
        <Slider min={24} max={60} step={1} value={q.fps} onChange={(v) => setExportQuality({ fps: v })} />
      </Field>
      <div className="px-3 pb-3 text-[10px] leading-relaxed text-neutral-500">{t('mt.qualityNote')}</div>
    </div>
  )
}

/** Mask: the same shapes the desktop inspector offers, as one phone panel. */
/** Each mask shape shown the way it cuts the picture. */
const MASK_PREVIEW: Record<string, CSSProperties> = {
  none: {},
  linear: { maskImage: 'linear-gradient(to bottom, #000 0%, #000 42%, transparent 92%)', WebkitMaskImage: 'linear-gradient(to bottom, #000 0%, #000 42%, transparent 92%)' },
  rect: { clipPath: 'inset(14% 10% 14% 10%)' },
  circle: { clipPath: 'circle(36% at 50% 50%)' },
  band: {
    maskImage: 'linear-gradient(to bottom, transparent 0%, transparent 22%, #000 22%, #000 78%, transparent 78%)',
    WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, transparent 22%, #000 22%, #000 78%, transparent 78%)',
  },
}

export function MaskPanel({ clip, asset }: { clip: Clip; asset?: MediaAsset }) {
  const t = useT()
  const photo = previewSrc(asset?.thumbnail)
  const updateClip = useEditor((s) => s.updateClip)
  const m = clip.mask
  const set = (patch: Partial<Clip['mask']>) => updateClip(clip.id, { mask: { ...m, ...patch } })
  const shapes: Clip['mask']['shape'][] = ['none', 'linear', 'rect', 'circle', 'band']
  const [tracking, setTracking] = useState(false)
  const [trackNote, setTrackNote] = useState<string | null>(null)

  /**
   * Follow whatever the mask is sitting on: the tracker starts from the mask's
   * own centre on the first frame and writes the path back as mask keyframes.
   */
  async function trackSubject() {
    if (!asset || asset.kind !== 'video') return
    setTracking(true)
    setTrackNote(null)
    const v = document.createElement('video')
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    v.src = asset.url
    await new Promise<void>((res) => {
      v.onloadeddata = () => res()
      setTimeout(res, 6000)
    })
    const vw = v.videoWidth || 1280
    const vh = v.videoHeight || 720
    const centre = maskToPixels(m.x, m.y, vw, vh)
    const box = { x: centre.x, y: centre.y, w: Math.max(24, m.width * vw), h: Math.max(24, m.height * vh) }
    const points = await trackBox(v, box, clip.duration, { step: 0.1 })
    if (points.length < 2) {
      setTracking(false)
      setTrackNote(t('mask.trackFailed'))
      return
    }
    const kfs = toMaskKeyframes(points, vw, vh)
    const anim = { ...(clip.anim || {}) }
    anim['mask.x'] = kfs.map((k) => ({ time: k.t, value: k.x, ease: 'linear' as const }))
    anim['mask.y'] = kfs.map((k) => ({ time: k.t, value: k.y, ease: 'linear' as const }))
    updateClip(clip.id, { anim })
    setTracking(false)
    setTrackNote(t('mask.tracked', { n: points.length }))
  }
  return (
    <div>
      <div className="grid grid-cols-3 gap-1.5 px-3 pt-3">
        {shapes.map((shape) => (
          <PreviewCard
            key={shape}
            label={t(`mask.${shape}` as any)}
            active={m.shape === shape}
            onClick={() => set({ shape })}
            photo={photo}
          >
            <img src={photo} alt="" draggable={false} className="h-full w-full object-cover" style={MASK_PREVIEW[shape]} />
          </PreviewCard>
        ))}
      </div>
      {m.shape !== 'none' && (
        <>
          <div className="px-3 pt-2">
            <button
              onClick={() => void trackSubject()}
              disabled={tracking || asset?.kind !== 'video'}
              className="w-full rounded-lg border border-ink-700 px-3 py-2 text-[11px] text-neutral-200 active:bg-ink-800 disabled:opacity-40"
            >
              {tracking ? t('mask.tracking') : t('mask.track')}
            </button>
            {trackNote && <div className="mt-1 text-[10px] text-neutral-400">{trackNote}</div>}
          </div>
          <Field label={t('mask.x')} value={m.x.toFixed(2)}>
            <Slider min={-1} max={1} step={0.01} value={m.x} onChange={(v) => set({ x: v })} />
          </Field>
          <Field label={t('mask.y')} value={m.y.toFixed(2)}>
            <Slider min={-1} max={1} step={0.01} value={m.y} onChange={(v) => set({ y: v })} />
          </Field>
          <Field label={t('mask.w')} value={m.width.toFixed(2)}>
            <Slider min={0.02} max={2} step={0.01} value={m.width} onChange={(v) => set({ width: v })} />
          </Field>
          <Field label={t('mask.h')} value={m.height.toFixed(2)}>
            <Slider min={0.02} max={2} step={0.01} value={m.height} onChange={(v) => set({ height: v })} />
          </Field>
          <Field label={t('mask.rot')} value={`${Math.round(m.rotation)}°`}>
            <Slider min={-180} max={180} step={1} value={m.rotation} onChange={(v) => set({ rotation: v })} />
          </Field>
          <div className="px-3 pb-2">
            <Field label={t('mask.feather')} value={`${Math.round((m.feather ?? 0) * 100)}%`}>
              <Slider min={0} max={0.25} step={0.01} value={m.feather ?? 0} onChange={(v) => set({ feather: v })} />
            </Field>
            <Toggle label={t('mask.invert')} value={m.invert} onChange={(v) => set({ invert: v })} />
          </div>
        </>
      )}
      <ResetBtn onClick={() => updateClip(clip.id, { mask: { shape: 'none', x: 0, y: 0, width: 0.7, height: 0.7, rotation: 0, invert: false, feather: 0 } })} />
    </div>
  )
}

/** Small helper the source panels use for a busy row. */
export function PanelNote({ children, kind = 'info' }: { children: React.ReactNode; kind?: 'info' | 'ok' | 'error' }) {
  const colour = kind === 'ok' ? 'text-emerald-400' : kind === 'error' ? 'text-red-400' : 'text-neutral-500'
  return <div className={`px-3 pb-3 pt-1 text-[10px] leading-relaxed ${colour}`}>{children}</div>
}

export { Toggle }
