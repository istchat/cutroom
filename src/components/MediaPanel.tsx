import React, { useRef, useState } from 'react'
import { Music, Film, Image as ImageIcon, Trash2, Plus, Upload, Sparkles } from 'lucide-react'
import { useEditor } from '../store'
import { probeFiles, formatTime, formatBytes } from '../lib/media'
import { Btn } from './ui'

const STICKERS = ['⭐', '🔥', '💥', '✨', '🎯', '❤️', '😂', '😮', '👍', '🎉', '🌈', '⚡', '💡', '📌', '🎬', '🎵', '✅', '❌', '➡️', '💯', '🍿', '👀', '🙌', '💬']

export default function MediaPanel() {
  const assets = useEditor((s) => s.assets)
  const addAssets = useEditor((s) => s.addAssets)
  const removeAsset = useEditor((s) => s.removeAsset)
  const addClipFromAsset = useEditor((s) => s.addClipFromAsset)
  const addSticker = useEditor((s) => s.addSticker)
  const fileRef = useRef<HTMLInputElement>(null)
  const [tab, setTab] = useState<'media' | 'stickers'>('media')
  const [busy, setBusy] = useState(false)

  const list = Object.values(assets)

  async function onFiles(files: FileList | null) {
    if (!files || !files.length) return
    setBusy(true)
    try {
      const probed = await probeFiles(Array.from(files))
      addAssets(probed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex h-full flex-col bg-ink-900">
      <div className="flex items-center gap-1 border-b border-ink-800 p-2">
        <button
          onClick={() => setTab('media')}
          className={`flex-1 rounded px-2 py-1.5 text-[11px] font-medium ${tab === 'media' ? 'bg-ink-750 text-white' : 'text-neutral-400 hover:text-neutral-200'}`}
        >
          Media
        </button>
        <button
          onClick={() => setTab('stickers')}
          className={`flex-1 rounded px-2 py-1.5 text-[11px] font-medium ${tab === 'stickers' ? 'bg-ink-750 text-white' : 'text-neutral-400 hover:text-neutral-200'}`}
        >
          Stickers
        </button>
      </div>

      {tab === 'media' ? (
        <>
          <div className="p-2">
            <input ref={fileRef} type="file" multiple accept="video/*,audio/*,image/*" className="hidden" onChange={(e) => onFiles(e.target.files)} />
            <Btn className="w-full" onClick={() => fileRef.current?.click()}>
              <Upload size={13} /> Import media
            </Btn>
          </div>
          <div className="flex-1 overflow-y-auto px-2 pb-2">
            {busy && <div className="pulse mb-2 rounded bg-accent/10 px-2 py-2 text-[11px] text-accent-300">Reading files…</div>}
            {!list.length && !busy && (
              <div className="mt-6 rounded-lg border border-dashed border-ink-700 p-4 text-center text-[11px] leading-relaxed text-neutral-500">
                Drop video, audio or images anywhere, or use Import.
                <div className="mt-1 text-neutral-600">MP4, MOV, WebM, MP3, WAV, PNG, JPG</div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              {list.map((a) => (
                <div key={a.id} className="group relative overflow-hidden rounded-md border border-ink-700 bg-ink-850">
                  <button className="block w-full" onClick={() => addClipFromAsset(a.id)} title="Add to timeline">
                    <div className="relative aspect-video w-full overflow-hidden bg-black">
                      {a.thumbnail ? (
                        <img src={a.thumbnail} alt={a.name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-neutral-600">
                          {a.kind === 'audio' ? <Music size={18} /> : <Film size={18} />}
                        </div>
                      )}
                      <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 text-[9px] text-neutral-200">
                        {a.kind === 'image' ? 'image' : formatTime(a.duration, false)}
                      </span>
                    </div>
                    <div className="truncate px-1.5 py-1 text-left text-[10px] text-neutral-300">{a.name}</div>
                    <div className="px-1.5 pb-1 text-left text-[9px] text-neutral-500">
                      {a.kind === 'image' ? `${a.width}×${a.height}` : formatBytes(a.size)}
                    </div>
                  </button>
                  <button
                    onClick={() => removeAsset(a.id)}
                    className="absolute right-1 top-1 hidden rounded bg-black/70 p-1 text-neutral-300 hover:text-red-400 group-hover:block"
                    title="Remove from project"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        <div className="flex-1 overflow-y-auto p-2">
          <div className="mb-2 text-[10px] uppercase tracking-wide text-neutral-500">Emoji stickers</div>
          <div className="grid grid-cols-6 gap-1">
            {STICKERS.map((s) => (
              <button
                key={s}
                onClick={() => addSticker(s)}
                className="flex aspect-square items-center justify-center rounded bg-ink-850 text-lg hover:bg-ink-750"
                title={`Add ${s}`}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="mt-3 rounded border border-ink-700 p-2 text-[10px] leading-relaxed text-neutral-500">
            <Sparkles size={11} className="mb-1 inline text-accent" /> Stickers live on their own track and can be moved, scaled and keyframed like any clip.
          </div>
        </div>
      )}
    </div>
  )
}
