import { probeFile } from './media'
import type { MediaAsset } from '../types'

export interface StockItem {
  id: number
  type: 'photo' | 'video'
  width: number
  height: number
  duration?: number
  color: string
  credit: string
  creditUrl: string
  page: string
  thumb: string
  file: string
  fileWidth?: number
  fileHeight?: number
  mime: string
}

export interface StockResult {
  type: 'photos' | 'videos'
  page: number
  per: number
  total: number
  credit: string
  creditUrl: string
  items: StockItem[]
}

export type StockKind = 'photos' | 'videos'

/** Wrap a Pexels CDN url in our own origin so canvas drawing and export stay untainted. */
export function stockMediaUrl(u: string): string {
  return `/api/pexels/media?u=${encodeURIComponent(u)}`
}

export async function searchStock(opts: {
  q: string
  kind: StockKind
  page?: number
  per?: number
  orientation?: string
  signal?: AbortSignal
}): Promise<StockResult> {
  const p = new URLSearchParams()
  p.set('type', opts.kind)
  p.set('q', opts.q)
  p.set('page', String(opts.page || 1))
  p.set('per', String(opts.per || 24))
  if (opts.orientation) p.set('orientation', opts.orientation)
  const res = await fetch(`/api/pexels?${p.toString()}`, { signal: opts.signal })
  const body = await res.json().catch(() => ({ error: 'pexels_unreadable' }))
  if (!res.ok || body.error) throw new Error(body.error || `pexels_${res.status}`)
  return body as StockResult
}

/** Download a Pexels asset through the proxy and hand it to the normal import path. */
export async function importStockItem(item: StockItem): Promise<MediaAsset> {
  const res = await fetch(stockMediaUrl(item.file))
  if (!res.ok) throw new Error(`stock_download_${res.status}`)
  const blob = await res.blob()
  const ext = item.type === 'video' ? 'mp4' : 'jpg'
  const file = new File([blob], `pexels-${item.id}.${ext}`, { type: item.mime || blob.type })
  return probeFile(file)
}
