import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Search, Loader2, Plus, Play, Square, Copy, Check, ExternalLink } from 'lucide-react'
import { useEditor } from '../../store'
import { useT } from '../../i18n'
import {
  audioStockUrl,
  importAudioStockItem,
  searchAudioStock,
  type AudioStockItem,
} from '../../lib/stockAudio'

type LoadState = 'idle' | 'loading' | 'ready' | 'empty' | 'error'

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

/**
 * Stock music. Every row shows its licence, because the filter is a promise and
 * the licence is the proof: the panel also hands him the attribution line to
 * paste, which CC BY requires and which a filter alone cannot satisfy.
 */
export default function MusicStockPanel() {
  const t = useT()
  const addAssets = useEditor((s) => s.addAssets)
  const addClipFromAsset = useEditor((s) => s.addClipFromAsset)
  const [q, setQ] = useState('')
  const [items, setItems] = useState<AudioStockItem[]>([])
  const [state, setState] = useState<LoadState>('idle')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [addedId, setAddedId] = useState<string | null>(null)
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const ctl = useRef<AbortController | null>(null)
  const player = useRef<HTMLAudioElement | null>(null)

  const stopPreview = useCallback(() => {
    if (player.current) {
      player.current.pause()
      player.current = null
    }
    setPlayingId(null)
  }, [])

  useEffect(() => {
    ctl.current?.abort()
    const controller = new AbortController()
    ctl.current = controller
    setState('loading')
    const timer = setTimeout(async () => {
      try {
        const res = await searchAudioStock({ q: q.trim(), kind: 'music', signal: controller.signal })
        if (controller.signal.aborted) return
        setItems(res.items)
        setState(res.items.length ? 'ready' : 'empty')
      } catch {
        if (!controller.signal.aborted) setState('error')
      }
    }, q.trim() ? 420 : 0)
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [q])

  useEffect(() => () => stopPreview(), [stopPreview])

  function preview(item: AudioStockItem) {
    if (playingId === item.id) {
      stopPreview()
      return
    }
    stopPreview()
    const el = new Audio(audioStockUrl(item.file))
    el.onended = () => setPlayingId(null)
    el.onerror = () => setPlayingId(null)
    void el.play().catch(() => setPlayingId(null))
    player.current = el
    setPlayingId(item.id)
  }

  async function add(item: AudioStockItem) {
    setBusyId(item.id)
    try {
      const asset = await importAudioStockItem(item)
      addAssets([asset])
      addClipFromAsset(asset.id)
      setAddedId(item.id)
    } catch {
      setState('error')
    } finally {
      setBusyId(null)
    }
  }

  async function copy(item: AudioStockItem) {
    try {
      await navigator.clipboard.writeText(item.attribution)
      setCopiedId(item.id)
      setTimeout(() => setCopiedId((cur) => (cur === item.id ? null : cur)), 1800)
    } catch {
      setCopiedId(null)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-2 pt-2">
        <div className="flex items-center gap-1 rounded border border-ink-700 bg-ink-850 px-2">
          <Search size={13} className="shrink-0 text-neutral-500" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('stock.musicSearch')}
            dir="auto"
            className="min-w-0 flex-1 bg-transparent py-2 text-[12px] text-neutral-100 placeholder:text-neutral-500 focus:outline-none"
          />
          {state === 'loading' && <Loader2 size={13} className="shrink-0 animate-spin text-neutral-500" />}
        </div>
        <div className="mt-1 text-[10px] leading-snug text-neutral-500">{t('stock.commercial')}</div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {state === 'error' && (
          <div className="rounded border border-ink-700 p-3 text-[11px] text-neutral-400">{t('stock.error')}</div>
        )}
        {state === 'empty' && (
          <div className="rounded border border-ink-700 p-3 text-[11px] text-neutral-400">{t('stock.audioEmpty')}</div>
        )}
        {state === 'loading' && !items.length && (
          <div className="space-y-1.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-16 animate-pulse rounded bg-ink-850" />
            ))}
          </div>
        )}
        <ul className="space-y-1.5">
          {items.map((item) => (
            <li key={item.id} className="rounded border border-ink-700 bg-ink-850 p-2">
              <div className="flex items-start gap-2">
                <button
                  onClick={() => preview(item)}
                  aria-label={playingId === item.id ? t('stock.pause') : t('stock.play')}
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-ink-700 text-neutral-300 hover:border-accent hover:text-accent"
                >
                  {playingId === item.id ? <Square size={11} /> : <Play size={12} />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11px] font-medium text-neutral-100" dir="auto">
                    {item.title}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-neutral-500">
                    <span dir="ltr" className="rounded bg-ink-800 px-1 py-0.5 text-accent">
                      {item.license}
                    </span>
                    {item.duration > 0 && <span dir="ltr">{mmss(item.duration)}</span>}
                    <span className="truncate" dir="auto">
                      {item.creator}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => void add(item)}
                  disabled={busyId === item.id}
                  className="flex h-7 shrink-0 items-center gap-1 rounded border border-ink-700 px-2 text-[10px] text-neutral-300 hover:border-accent hover:text-accent"
                >
                  {busyId === item.id ? (
                    <Loader2 size={11} className="animate-spin" />
                  ) : addedId === item.id ? (
                    t('stock.added')
                  ) : (
                    <>
                      <Plus size={11} /> {t('stock.addAudio')}
                    </>
                  )}
                </button>
              </div>
              <div className="mt-1.5 flex items-center gap-1">
                <button
                  onClick={() => void copy(item)}
                  className="flex items-center gap-1 rounded border border-ink-700 px-1.5 py-0.5 text-[10px] text-neutral-400 hover:border-accent hover:text-accent"
                >
                  {copiedId === item.id ? <Check size={10} /> : <Copy size={10} />}
                  {copiedId === item.id ? t('stock.copied') : t('stock.copyCredit')}
                </button>
                {item.page && (
                  <a
                    href={item.page}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="flex items-center gap-1 rounded border border-ink-700 px-1.5 py-0.5 text-[10px] text-neutral-400 hover:border-accent hover:text-accent"
                  >
                    <ExternalLink size={10} /> {t('stock.source')}
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <a
        href="https://ccmixter.org"
        target="_blank"
        rel="noreferrer noopener"
        className="shrink-0 border-t border-ink-800 px-2 py-1.5 text-[10px] text-neutral-500 hover:text-neutral-300"
      >
        {t('stock.audioCredit')}
      </a>
    </div>
  )
}
