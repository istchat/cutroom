import React, { useEffect, useRef, useState } from 'react'
import { Loader2, Play, Square } from 'lucide-react'
import { useEditor } from '../../store'
import { useT } from '../../i18n'
import { Field } from './panels'
import { Slider } from '../ui'
import { probeFile } from '../../lib/media'
import { makeSfx, SFX_LIST, type SfxId } from '../../lib/sfx'
import TranslateCaptions from '../TranslateCaptions'
import type { Clip, Keyframe, MediaAsset } from '../../types'
import { PreviewCard, previewSrc } from '../PreviewCard'

/** Replace: swap the picture under a clip and keep its place, length and looks. */
export function ReplacePanel({ clip }: { clip: Clip }) {
  const t = useT()
  const assets = useEditor((s) => s.assets)
  const updateClip = useEditor((s) => s.updateClip)
  const list = Object.values(assets).filter((a) => a.kind !== 'audio' && a.id !== clip.assetId)
  if (!list.length) return <div className="px-3 py-6 text-[12px] text-neutral-400">{t('mt.replaceEmpty')}</div>
  return (
    <div className="grid grid-cols-3 gap-2 p-3">
      {list.map((a) => (
        <button
          key={a.id}
          onClick={() => {
            const dur = a.duration > 0 ? Math.min(clip.duration, a.duration) : clip.duration
            updateClip(clip.id, { assetId: a.id, name: a.name, inPoint: 0, duration: dur })
          }}
          className="overflow-hidden rounded-lg border border-ink-700 bg-ink-800 active:border-accent"
        >
          <div className="relative aspect-video bg-black">
            {a.thumbnail ? (
              <img src={a.thumbnail} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-[10px] text-neutral-500">{t('media.image')}</div>
            )}
          </div>
          <div className="truncate px-1 py-1 text-[10px] text-neutral-300">{a.name}</div>
        </button>
      ))}
    </div>
  )
}

/** Sound FX: synthesised in the browser, dropped at the playhead on an audio track. */
export function SoundFxPanel() {
  const t = useT()
  const addAssets = useEditor((s) => s.addAssets)
  const addTrack = useEditor((s) => s.addTrack)
  const addClipFromAsset = useEditor((s) => s.addClipFromAsset)
  const [busy, setBusy] = useState<SfxId | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [playing, setPlaying] = useState<SfxId | null>(null)
  const player = useRef<HTMLAudioElement | null>(null)
  const urls = useRef<Map<SfxId, string>>(new Map())

  // one sound at a time, and every blob released when the panel goes away
  useEffect(() => {
    return () => {
      player.current?.pause()
      player.current = null
      for (const url of urls.current.values()) URL.revokeObjectURL(url)
      urls.current.clear()
    }
  }, [])

  function preview(id: SfxId) {
    if (player.current) {
      player.current.pause()
      player.current = null
    }
    if (playing === id) {
      setPlaying(null)
      return
    }
    let url = urls.current.get(id)
    if (!url) {
      url = URL.createObjectURL(makeSfx(id))
      urls.current.set(id, url)
    }
    const el = new Audio(url)
    el.onended = () => setPlaying((cur) => (cur === id ? null : cur))
    el.onerror = () => setPlaying((cur) => (cur === id ? null : cur))
    void el.play().then(() => setPlaying(id)).catch(() => setPlaying(null))
    player.current = el
  }

  async function add(id: SfxId) {
    if (busy) return
    setBusy(id)
    setDone(null)
    try {
      const asset = await probeFile(makeSfx(id))
      addAssets([asset])
      const st = useEditor.getState()
      const trackId = st.project.tracks.find((tr) => tr.kind === 'audio')?.id ?? addTrack('audio')
      addClipFromAsset(asset.id, trackId, st.time)
      setDone(t('mt.sfxAdded'))
    } catch (e) {
      setDone(String((e as Error)?.message || e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <div className="grid grid-cols-2 gap-2 p-3">
        {SFX_LIST.map((s) => (
          <div key={s.id} className="flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-800 p-1.5">
            <button
              onClick={() => preview(s.id)}
              aria-label={playing === s.id ? t('stock.pause') : t('stock.play')}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                playing === s.id ? 'bg-accent text-black' : 'bg-ink-700 text-neutral-200'
              }`}
            >
              {playing === s.id ? <Square size={11} /> : <Play size={12} />}
            </button>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[11px] text-neutral-200">{t(s.labelKey as any)}</div>
              <button
                onClick={() => add(s.id)}
                disabled={!!busy}
                className="mt-0.5 flex items-center gap-1 text-[10px] text-accent disabled:opacity-50"
              >
                {busy === s.id && <Loader2 size={10} className="animate-spin" />}
                {t('mt.sfxAdd')}
              </button>
            </div>
          </div>
        ))}
      </div>
      {done && <div className="px-3 pb-3 text-[10px] text-emerald-400">{done}</div>}
      <div className="px-3 pb-3 text-[10px] leading-relaxed text-neutral-500">{t('mt.sfxNote')}</div>
    </div>
  )
}

/** A camera move on a real frame: the picture travels the way the keyframes send it. */
function MotionCard({ label, photo, frames, active, onClick }: {
  label: string
  photo: string
  frames: Keyframe[]
  active?: boolean
  onClick: () => void
}) {
  const img = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const el = img.current
    if (!el || typeof el.animate !== 'function') return
    const first = frames[0]
    const last = frames[frames.length - 1]
    const at = (f: Keyframe) => `translate3d(${((f.x ?? 0) / 10.8).toFixed(2)}%, ${((f.y ?? 0) / 10.8).toFixed(2)}%, 0) scale(${f.scale ?? 1})`
    const a = el.animate([{ transform: at(first) }, { transform: at(last) }], {
      duration: 2400,
      iterations: Infinity,
      direction: 'alternate',
      easing: 'ease-in-out',
    })
    return () => a.cancel()
  }, [frames])
  return (
    <PreviewCard label={label} active={active} onClick={onClick}>
      <img ref={img} src={photo} alt="" draggable={false} className="h-full w-full object-cover" />
    </PreviewCard>
  )
}

/**
 * Camera move: the keyframed pan and zoom CapCut's camera tool produces, without
 * subject tracking. Each preset writes two keyframes, so one undo takes it back.
 */
export function CameraMovePanel({ clip, asset }: { clip: Clip; asset?: MediaAsset }) {
  const t = useT()
  const photo = previewSrc(asset?.thumbnail)
  const updateClip = useEditor((s) => s.updateClip)
  const kf = (time: number, patch: Partial<Keyframe>): Keyframe => ({
    time,
    ease: 'inOut',
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
    opacity: 1,
    ...patch,
  })
  const end = Math.max(0.1, clip.duration)
  const presets: { key: string; label: string; frames: Keyframe[] }[] = [
    { key: 'in', label: t('mt.camIn'), frames: [kf(0, { scale: 1 }), kf(end, { scale: 1.22 })] },
    { key: 'out', label: t('mt.camOut'), frames: [kf(0, { scale: 1.22 }), kf(end, { scale: 1 })] },
    { key: 'right', label: t('mt.camRight'), frames: [kf(0, { x: -90, scale: 1.12 }), kf(end, { x: 90, scale: 1.12 })] },
    { key: 'left', label: t('mt.camLeft'), frames: [kf(0, { x: 90, scale: 1.12 }), kf(end, { x: -90, scale: 1.12 })] },
    { key: 'up', label: t('mt.camUp'), frames: [kf(0, { y: 60, scale: 1.12 }), kf(end, { y: -60, scale: 1.12 })] },
  ]
  const has = clip.keyframes.length > 0
  return (
    <div>
      <div className="grid grid-cols-3 gap-1.5 p-3">
        {presets.map((p) => (
          <MotionCard
            key={p.key}
            label={p.label}
            photo={photo}
            frames={p.frames}
            active={false}
            onClick={() => updateClip(clip.id, { keyframes: p.frames })}
          />
        ))}
      </div>
      {has && (
        <button
          onClick={() => updateClip(clip.id, { keyframes: [] })}
          className="mx-3 mb-3 rounded-lg border border-ink-700 px-3 py-2 text-[11px] text-neutral-300 active:bg-ink-800"
        >
          {t('mt.camClear')} ({clip.keyframes.length})
        </button>
      )}
      <div className="px-3 pb-3 text-[10px] leading-relaxed text-neutral-500">{t('mt.cameraNote')}</div>
    </div>
  )
}

/** Video translator: the caption translator, inside the tool sheet. */
export function TranslatorPanel() {
  return (
    <div className="p-3">
      <TranslateCaptions />
    </div>
  )
}

export { Field, Slider }
