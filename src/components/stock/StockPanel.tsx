import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Search, Image as ImageIcon, Film, Loader2, Plus, Music2 } from 'lucide-react'
import { useEditor } from '../../store'
import { importStockItem, searchStock, type StockItem, type StockKind } from '../../lib/pexels'
import { useT } from '../../i18n'
import MusicStockPanel from './MusicStockPanel'

type LoadState = 'idle' | 'loading' | 'ready' | 'empty' | 'error'

/** Stock media browser: Pexels photos and videos, proxied through our own origin. */
export default function StockPanel() {
  const t = useT()
  const addAssets = useEditor((s) => s.addAssets)
  const addClipFromAsset = useEditor((s) => s.addClipFromAsset)
  const [kind, setKind] = useState<StockKind | 'music'>('photos')
  const [q, setQ] = useState('')
  const [items, setItems] = useState<StockItem[]>([])
  const [state, setState] = useState<LoadState>('idle')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [addedId, setAddedId] = useState<number | null>(null)
  const ctl = useRef<AbortController | null>(null)

  const run = useCallback(async (term: string, k: StockKind) => {
    ctl.current?.abort()
    const controller = new AbortController()
    ctl.current = controller
    setState('loading')
    try {
      const res = await searchStock({ q: term, kind: k, per: 24, signal: controller.signal })
      if (controller.signal.aborted) return
      setItems(res.items)
      setState(res.items.length ? 'ready' : 'empty')
    } catch {
      if (!controller.signal.aborted) setState('error')
    }
  }, [])

  useEffect(() => {
    if (kind === 'music') return
    const id = setTimeout(() => void run(q.trim(), kind), q.trim() ? 420 : 0)
    return () => clearTimeout(id)
  }, [q, kind, run])

  async function add(item: StockItem) {
    setBusyId(item.id)
    try {
      const asset = await importStockItem(item)
      addAssets([asset])
      addClipFromAsset(asset.id)
      setAddedId(item.id)
    } catch {
      setState('error')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-ink-800 p-2">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setKind('photos')}
            className={`flex flex-1 items-center justify-center gap-1 rounded px-2 py-1.5 text-[11px] font-medium ${kind === 'photos' ? 'bg-ink-750 text-white' : 'text-neutral-400'}`}
          >
            <ImageIcon size={12} /> {t('stock.photos')}
          </button>
          <button
            onClick={() => setKind('videos')}
            className={`flex flex-1 items-center justify-center gap-1 rounded px-2 py-1.5 text-[11px] font-medium ${kind === 'videos' ? 'bg-ink-750 text-white' : 'text-neutral-400'}`}
          >
            <Film size={12} /> {t('stock.videos')}
          </button>
          <button
            onClick={() => setKind('music')}
            className={`flex flex-1 items-center justify-center gap-1 rounded px-2 py-1.5 text-[11px] font-medium ${kind === 'music' ? 'bg-ink-750 text-white' : 'text-neutral-400'}`}
          >
            <Music2 size={12} /> {t('stock.music')}
          </button>
        </div>
        {kind !== 'music' && (
        <div className="mt-2 flex items-center gap-1 rounded border border-ink-700 bg-ink-850 px-2">
          <Search size={13} className="shrink-0 text-neutral-500" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('stock.search')}
            className="min-w-0 flex-1 bg-transparent py-2 text-[12px] text-neutral-100 placeholder:text-neutral-500 focus:outline-none"
          />
          {state === 'loading' && <Loader2 size={13} className="shrink-0 animate-spin text-neutral-500" />}
        </div>
        )}
      </div>

      {kind === 'music' ? <MusicStockPanel /> : (<>

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {state === 'error' && <div className="rounded border border-ink-700 p-3 text-[11px] text-neutral-400">{t('stock.error')}</div>}
        {state === 'empty' && <div className="rounded border border-ink-700 p-3 text-[11px] text-neutral-400">{t('stock.empty')}</div>}
        {state === 'loading' && !items.length && (
          <div className="grid grid-cols-2 gap-1.5 md:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="aspect-square animate-pulse rounded bg-ink-850" />
            ))}
          </div>
        )}
        {!!items.length && (
          <div className="grid grid-cols-2 gap-1.5 md:grid-cols-3">
            {items.map((item) => (
              <button
                key={`${item.type}-${item.id}`}
                onClick={() => void add(item)}
                className="group relative aspect-square overflow-hidden rounded border border-ink-700 bg-ink-850 active:border-accent"
                title={item.credit}
              >
                <img src={item.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
                {item.type === 'video' && item.duration ? (
                  <span dir="ltr" className="absolute bottom-1 end-1 rounded bg-black/70 px-1 text-[9px] text-neutral-200">
                    {Math.floor(item.duration / 60)}:{String(Math.round(item.duration % 60)).padStart(2, '0')}
                  </span>
                ) : null}
                <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100 group-active:opacity-100">
                  {busyId === item.id ? (
                    <Loader2 size={18} className="animate-spin text-white" />
                  ) : addedId === item.id ? (
                    <span className="text-[10px] text-accent">{t('stock.added')}</span>
                  ) : (
                    <Plus size={18} className="text-white" />
                  )}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <a
        href="https://www.pexels.com"
        target="_blank"
        rel="noreferrer noopener"
        className="shrink-0 border-t border-ink-800 px-2 py-1.5 text-[10px] text-neutral-500 hover:text-neutral-300"
      >
        {t('stock.credit')}
      </a>
      </>)}
    </div>
  )
}
