import React, { useRef, useState } from 'react'
import { Music, Film, Image as ImageIcon, Trash2, Plus, Upload, Sparkles, Captions, Mic, Wand2 } from 'lucide-react'
import { useEditor } from '../store'
import type { MediaAsset } from '../types'
import { probeFilesDetailed, formatTime, formatBytes } from '../lib/media'
import { Btn } from './ui'
import { RIGS, type Rig } from '../lib/rigs'
import { useT, type StringKey } from '../i18n'
import { TEMPLATES } from './templates'
import { SHAPES, shapePreviewPath } from '../lib/shapes'
import StockPanel from './stock/StockPanel'
import CaptionsDialog from './CaptionsDialog'
import VoiceOverDialog from './VoiceOverDialog'
import AutoCaptionsDialog from './AutoCaptionsDialog'

const STICKER_GROUPS: { key: StringKey; items: string[] }[] = [
  {
    key: 'sticker.reactions',
    items: ['🔥', '💥', '✨', '❤️', '😂', '😮', '😍', '😭', '👍', '👎', '🎉', '🙌', '👀', '💯', '🤯', '🥳', '😴', '🤔', '😎', '🙏'],
  },
  {
    key: 'sticker.symbols',
    items: ['⭐', '🌟', '⚡', '💡', '✅', '❌', '❓', '❗', '💬', '🎵', '🎬', '📌', '🔔', '💎', '🏆', '🎯', '📈', '🛒', '💰', '🔒'],
  },
  {
    key: 'sticker.shapes',
    items: ['🔴', '🟠', '🟡', '🟢', '🔵', '🟣', '⚫', '⚪', '🔺', '🔻', '🔶', '🔷', '🟥', '🟦', '🟩', '🟨', '⬛', '⬜', '🟤', '🔘'],
  },
  {
    key: 'sticker.arrows',
    items: ['➡️', '⬅️', '⬆️', '⬇️', '↗️', '↘️', '↙️', '↖️', '🔄', '🔁', '▶️', '⏸️', '⏩', '⏪', '🔜', '🔙', '☝️', '👇', '👈', '👉'],
  },
]

type PanelTab = 'media' | 'stickers' | 'templates' | 'stock' | 'rigs'

export default function MediaPanel({ initialTab = 'media' }: { initialTab?: PanelTab }) {
  const t = useT()
  const assets = useEditor((s) => s.assets)
  const addAssets = useEditor((s) => s.addAssets)
  const updateAsset = useEditor((s) => s.updateAsset)
  const removeAsset = useEditor((s) => s.removeAsset)
  const addClipFromAsset = useEditor((s) => s.addClipFromAsset)
  const addSticker = useEditor((s) => s.addSticker)
  const addShape = useEditor((s) => s.addShape)
  const addRig = useEditor((s) => s.addRig)
  const applyTemplate = useEditor((s) => s.applyTemplate)
  const fileRef = useRef<HTMLInputElement>(null)
  const [tab, setTab] = useState<PanelTab>(initialTab)
  const [busy, setBusy] = useState(false)
  const [showCaptions, setShowCaptions] = useState(false)
  const [showVoice, setShowVoice] = useState(false)
  const [showAuto, setShowAuto] = useState(false)
  const [voAt, setVoAt] = useState<number | null>(null)
  const [failed, setFailed] = useState<MediaAsset[]>([])

  const list = Object.values(assets)

  async function onFiles(files: FileList | null) {
    if (!files || !files.length) return
    setBusy(true)
    try {
      const res = await probeFilesDetailed(Array.from(files), updateAsset)
      setFailed(res.failed)
      if (res.assets.length) addAssets(res.assets)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex h-full flex-col bg-ink-900">
      <div className="flex flex-wrap items-center gap-1 border-b border-ink-800 p-2">
        <button
          onClick={() => setTab('media')}
          className={`min-w-0 flex-1 basis-[calc(50%-0.25rem)] truncate rounded px-2 py-1.5 text-[11px] font-medium ${tab === 'media' ? 'bg-ink-750 text-white' : 'text-neutral-400 hover:text-neutral-200'}`}
        >
          {t('media.media')}
        </button>
        <button
          onClick={() => setTab('stickers')}
          className={`min-w-0 flex-1 basis-[calc(50%-0.25rem)] truncate rounded px-2 py-1.5 text-[11px] font-medium ${tab === 'stickers' ? 'bg-ink-750 text-white' : 'text-neutral-400 hover:text-neutral-200'}`}
        >
          {t('media.stickers')}
        </button>
        <button
          onClick={() => setTab('stock')}
          className={`min-w-0 flex-1 basis-[calc(50%-0.25rem)] truncate rounded px-2 py-1.5 text-[11px] font-medium ${tab === 'stock' ? 'bg-ink-750 text-white' : 'text-neutral-400 hover:text-neutral-200'}`}
        >
          {t('stock.title')}
        </button>
        <button
          onClick={() => setTab('templates')}
          className={`min-w-0 flex-1 basis-[calc(50%-0.25rem)] truncate rounded px-2 py-1.5 text-[11px] font-medium ${tab === 'templates' ? 'bg-ink-750 text-white' : 'text-neutral-400 hover:text-neutral-200'}`}
        >
          {t('tpl.title')}
        </button>
        <button
          onClick={() => setTab('rigs')}
          className={`min-w-0 flex-1 basis-[calc(50%-0.25rem)] truncate rounded px-2 py-1.5 text-[11px] font-medium ${tab === 'rigs' ? 'bg-ink-750 text-white' : 'text-neutral-400 hover:text-neutral-200'}`}
          data-testid="tab-rigs"
        >
          {t('rigs.title')}
        </button>
      </div>

      {tab === 'stock' && (
        <div className="min-h-0 flex-1 overflow-hidden">
          <StockPanel />
        </div>
      )}

      {tab === 'media' ? (
        <>
          <div className="p-2">
            <input
              ref={fileRef}
              type="file"
              multiple
              accept="video/*,audio/*,image/*"
              aria-label={t('media.import')}
              className="sr-only"
              onChange={(e) => onFiles(e.target.files)}
            />
            {failed.length > 0 && (
              <div className="mb-2 rounded border border-orange-700/70 bg-ink-850 p-2 text-[11px] leading-snug text-orange-200">
                {failed.map((f) => (
                  <div key={f.name} className="mt-0.5 first:mt-0">
                    {t(f.kind === 'image' ? 'media.cantReadImage' : 'media.cantReadVideo', { name: f.name })}
                  </div>
                ))}
                <button onClick={() => setFailed([])} className="mt-1.5 text-[10px] text-neutral-400 underline">
                  {t('media.dismiss')}
                </button>
              </div>
            )}
            <div className="flex gap-1">
              <Btn className="flex-1" onClick={() => fileRef.current?.click()}>
                <Upload size={13} /> {t('media.import')}
              </Btn>
              <Btn className="flex-1" onClick={() => setShowCaptions(true)}>
                <Captions size={13} /> {t('cap.title')}
              </Btn>
            </div>
            <div className="mt-1 flex gap-1">
              <Btn className="flex-1" onClick={() => setShowVoice(true)} title={t('vo.hint')}>
                <Mic size={13} /> {t('vo.title')}
              </Btn>
              <Btn className="flex-1" onClick={() => setShowAuto(true)} title={t('auto.hint')}>
                <Wand2 size={13} /> {t('auto.title')}
              </Btn>
            </div>
            {voAt !== null && (
              <div className="mt-1 rounded border border-accent/40 bg-accent/10 px-2 py-1 text-[10px] text-accent-300" dir="auto">
                {t('vo.added', { t: formatTime(voAt) })}
              </div>
            )}
          </div>
          <div className="flex-1 overflow-y-auto px-2 pb-2">
            {busy && <div className="pulse mb-2 rounded bg-accent/10 px-2 py-2 text-[11px] text-accent-300">{t('media.reading')}</div>}
            {!list.length && !busy && (
              <div className="mt-6 rounded-lg border border-dashed border-ink-700 p-4 text-center text-[11px] leading-relaxed text-neutral-500">
                {t('media.dropHint')}
                <div className="mt-1 text-neutral-600">{t('media.formats')}</div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              {list.map((a) => (
                <div key={a.id} className="group relative overflow-hidden rounded-md border border-ink-700 bg-ink-850">
                  <button className="block w-full" onClick={() => addClipFromAsset(a.id)} title={t('media.addToTimeline')}>
                    <div className="relative aspect-video w-full overflow-hidden bg-black">
                      {a.thumbnail ? (
                        <img loading="lazy" decoding="async" src={a.thumbnail} alt={a.name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-neutral-600">
                          {a.kind === 'audio' ? <Music size={18} /> : <Film size={18} />}
                        </div>
                      )}
                      <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 text-[9px] text-neutral-200">
                        {a.kind === 'image' ? t('media.image') : formatTime(a.duration, false)}
                      </span>
                    </div>
                    <div className="truncate px-1.5 py-1 text-left text-[10px] text-neutral-300">
                      {a.name}
                      {a.proxy && <span className="ms-1 rounded bg-accent/20 px-1 text-[8px] font-semibold text-accent">{t('media.proxy')}</span>}
                    </div>
                    <div className="px-1.5 pb-1 text-left text-[9px] text-neutral-500">
                      {a.kind === 'image' ? <span dir="ltr">{`${a.width}×${a.height}`}</span> : formatBytes(a.size)}
                    </div>
                  </button>
                  <button
                    onClick={() => removeAsset(a.id)}
                    className="absolute right-1 top-1 rounded bg-black/70 p-1 text-neutral-300 hover:text-red-400 md:opacity-0 md:group-hover:opacity-100"
                    title={t('media.remove')}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : tab === 'stickers' ? (
        <div className="flex-1 overflow-y-auto p-2">
          <div className="mb-3">
            <div className="mb-1 text-[10px] uppercase tracking-wide text-neutral-500">{t('sticker.shapes')}</div>
            <div className="grid grid-cols-4 gap-1.5">
              {SHAPES.map((shape) => (
                <button
                  key={shape.id}
                  onClick={() => addShape(shape.id)}
                  title={t(shape.label as StringKey)}
                  className="flex h-14 items-center justify-center rounded border border-ink-700 bg-ink-850 hover:border-accent/60"
                >
                  <svg viewBox="-24 -24 48 48" className="h-8 w-8" aria-hidden="true">
                    <path d={shapePreviewPath(shape.id)} fill="#ff6b1a" />
                  </svg>
                </button>
              ))}
            </div>
          </div>
          {STICKER_GROUPS.map((g) => (
            <div key={g.key} className="mb-3">
              <div className="mb-1 text-[10px] uppercase tracking-wide text-neutral-500">{t(g.key)}</div>
              <div className="grid grid-cols-6 gap-1">
                {g.items.map((s) => (
                  <button
                    key={s}
                    onClick={() => addSticker(s)}
                    className="flex aspect-square items-center justify-center rounded bg-ink-850 text-lg hover:bg-ink-750 active:bg-ink-700"
                    title={`${t('media.add')} ${s}`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="mt-1 rounded border border-ink-700 p-2 text-[10px] leading-relaxed text-neutral-500">
            <Sparkles size={11} className="mb-1 inline text-accent" /> {t('media.stickerNote')}
          </div>
        </div>
      ) : null}

      {tab === 'rigs' && (
        <div className="flex-1 overflow-y-auto p-2" data-testid="rigs-panel">
          <div className="mb-2 text-[10px] leading-relaxed text-neutral-500">{t('rigs.hint')}</div>
          {(['figure', 'scene'] as const).map((kind) => (
            <div key={kind} className="mb-3">
              <div className="mb-1 text-[10px] uppercase tracking-wide text-neutral-500">
                {t(kind === 'figure' ? 'rigs.figures' : 'rigs.scenes')}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {RIGS.filter((r) => r.kind === kind).map((rig) => (
                  <button
                    key={rig.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/rig-id', rig.id)
                      e.dataTransfer.effectAllowed = 'copy'
                    }}
                    onClick={() => addRig(rig.id)}
                    title={rig.name}
                    data-testid={`rig-${rig.id}`}
                    className="flex h-20 flex-col items-center justify-center gap-1 rounded border border-ink-700 bg-ink-850 px-1 hover:border-accent/60"
                  >
                    <RigThumb rig={rig} />
                    <span className="truncate text-[10px] text-neutral-300">{rig.name}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'templates' && (
        <div className="flex-1 overflow-y-auto p-2">
          <div className="mb-2 grid grid-cols-2 gap-2">
            {TEMPLATES.map((tpl) => (
              <button
                key={tpl.key}
                onClick={() => applyTemplate(tpl, (k) => t(k))}
                className="overflow-hidden rounded border border-ink-700 bg-ink-850 text-left active:border-accent"
              >
                <div className="flex h-20 items-center justify-center bg-ink-900 p-1.5">
                  <div
                    className="relative flex h-full max-h-full max-w-full items-center justify-center overflow-hidden rounded-sm border border-ink-700"
                    style={{ aspectRatio: tpl.aspect.replace(':', ' / '), backgroundColor: tpl.bg }}
                  >
                    {tpl.photo && <img loading="lazy" decoding="async" src={tpl.photo} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                    {tpl.layers[0] && (
                      <span
                        className="relative z-10 max-w-full px-1 text-center text-[8px] leading-tight"
                        style={{
                          color: tpl.layers[0].patch.color || '#ffffff',
                          fontWeight: tpl.layers[0].patch.fontWeight,
                          textShadow: '0 1px 3px rgba(0,0,0,.75)',
                        }}
                      >
                        {t(tpl.layers[0].content).slice(0, 16)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="truncate px-1.5 py-1 text-[10px] text-neutral-300">{t(tpl.key)}</div>
              </button>
            ))}
          </div>
          <div className="rounded border border-ink-700 p-2 text-[10px] leading-relaxed text-neutral-500">{t('tpl.note')}</div>
        </div>
      )}

      {showCaptions && <CaptionsDialog onClose={() => setShowCaptions(false)} />}
      {showAuto && <AutoCaptionsDialog onClose={() => setShowAuto(false)} />}
      {showVoice && (
        <VoiceOverDialog
          onClose={() => setShowVoice(false)}
          onAdded={(start) => setVoAt(start)}
        />
      )}
    </div>
  )
}

/** a small still of the rig, drawn from the same parts the canvas uses */
function RigThumb({ rig }: { rig: Rig }) {
  const height = 52
  return (
    <svg viewBox="-40 -60 80 80" className="h-12 w-12" aria-hidden="true">
      {rig.parts.map((p) => {
        const w = p.w * height
        const h = p.h * height
        const cx = p.x * height
        const cy = p.y * height
        return p.shape === 'ellipse' ? (
          <ellipse key={p.id} cx={cx} cy={cy} rx={w / 2} ry={h / 2} fill={p.color} />
        ) : (
          <rect key={p.id} x={cx - w * p.pivot[0]} y={cy - h * p.pivot[1]} width={w} height={h} rx={2} fill={p.color} />
        )
      })}
    </svg>
  )
}
