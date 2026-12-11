import { probeFile } from './media'
import type { MediaAsset } from '../types'

/**
 * Stock music through the edge worker: ccMixter, filtered to the licences that
 * allow commercial use. The licence stays on every item and travels with the
 * credit line, because his channels earn and CC BY needs an attribution line.
 */

export type AudioStockKind = 'music' | 'sfx'

export interface AudioStockItem {
  id: string
  title: string
  creator: string
  license: string
  licenseUrl: string
  page: string
  provider: string
  /** seconds, 0 when the provider did not say */
  duration: number
  file: string
  /** ready to paste under the video */
  attribution: string
}

export interface AudioStockResult {
  kind: AudioStockKind
  page: number
  items: AudioStockItem[]
  credit: string
}

/** Same origin proxy: the editor never touches the provider's host directly. */
export function audioStockUrl(u: string): string {
  return `/api/stock/audio/file?u=${encodeURIComponent(u)}`
}

export async function searchAudioStock(opts: {
  q: string
  kind: AudioStockKind
  page?: number
  signal?: AbortSignal
}): Promise<AudioStockResult> {
  const url = new URL('/api/stock/audio', window.location.origin)
  url.searchParams.set('kind', opts.kind)
  url.searchParams.set('q', opts.q)
  url.searchParams.set('page', String(opts.page || 1))
  const res = await fetch(url.toString(), { signal: opts.signal })
  if (!res.ok) throw new Error(`stock_audio_${res.status}`)
  return (await res.json()) as AudioStockResult
}

export async function importAudioStockItem(item: AudioStockItem): Promise<MediaAsset> {
  const res = await fetch(audioStockUrl(item.file))
  if (!res.ok) throw new Error(`stock_audio_download_${res.status}`)
  const blob = await res.blob()
  const name = (item.title || 'stock').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 60) || 'stock'
  const file = new File([blob], `${name}.mp3`, { type: blob.type || 'audio/mpeg' })
  return probeFile(file)
}
