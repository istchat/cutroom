import type { MediaAsset, Project } from '../types'
import { makeProxy } from './proxy'

/**
 * Project sync without an account.
 *
 * A 16 character code is the only secret. The browser derives an AES-GCM key
 * from it and encrypts the project (plus any media that fits) before it leaves
 * the device, so the server stores ciphertext and never learns the code.
 */

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const SALT = 'cutroom-sync-v1'
const ITERATIONS = 200_000
/** base64 grows by a third and the slot cap is 24 MB, so media stops here. */
const MAX_MEDIA_BYTES = 14 * 1024 * 1024

/** ?syncBudget=<bytes> shrinks the slot budget so the proxy path can be tested with small files. */
function mediaBudget(): number {
  try {
    const raw = new URLSearchParams(location.search).get('syncBudget')
    const n = raw ? Number(raw) : 0
    if (Number.isFinite(n) && n > 0) return n
  } catch {
    /* no location: use the real budget */
  }
  return MAX_MEDIA_BYTES
}
const CODE_KEY = 'cutroom.sync.code'
const AT_KEY = 'cutroom.sync.at'

export function newSyncCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('')
}

export function normalizeCode(input: string): string | null {
  const raw = (input || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  return raw.length === 16 && [...raw].every((c) => ALPHABET.includes(c)) ? raw : null
}

/** ABCD-EFGH-IJKL-MNOP, the shape he types on the other device. */
export function formatCode(code: string): string {
  const raw = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  return raw.replace(/(.{4})(?=.)/g, '$1-')
}

export function bytesToBase64(bytes: Uint8Array): string {
  let out = ''
  const step = 0x8000
  for (let i = 0; i < bytes.length; i += step) {
    out += String.fromCharCode(...bytes.subarray(i, i + step))
  }
  return btoa(out)
}

export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const raw = atob(b64)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

async function deriveKey(code: string, salt = SALT): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: ITERATIONS, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export interface SyncMedia {
  id: string
  name: string
  kind: MediaAsset['kind']
  mime: string
  duration: number
  width: number
  height: number
  size: number
  thumbnail: string | null
  peaks: number[]
  b64: string
  /** arrived as a smaller preview, not the master */
  proxy?: boolean
}

export interface SyncMeta {
  name: string
  updatedAt: number
  clipCount: number
  mediaIncluded: number
  mediaBytes: number
  mediaSkipped: string[]
}

export interface SyncEnvelope {
  v: 1
  iv: string
  data: string
}

interface SyncPayload {
  project: Project
  media: SyncMedia[]
  meta: SyncMeta
}

export async function buildEnvelope(
  code: string,
  project: Project,
  assets: Record<string, MediaAsset>,
  opts: { proxies?: boolean; onProgress?: (done: number, total: number) => void } = {},
): Promise<{ envelope: SyncEnvelope; meta: SyncMeta }> {
  const used = Array.from(new Set(project.clips.map((c) => c.assetId).filter(Boolean) as string[]))
  const media: SyncMedia[] = []
  const skipped: string[] = []
  let bytes = 0
  let done = 0
  for (const id of used) {
    const a = assets[id]
    if (!a) continue
    let blob: Blob = a.blob
    let proxy = false
    if (opts.proxies && a.kind === 'video' && bytes + a.size > mediaBudget()) {
      const made = await makeProxy(a).catch(() => null)
      if (made && made.blob.size < a.size) {
        blob = made.blob
        proxy = true
      }
    }
    if (bytes + blob.size > mediaBudget()) {
      skipped.push(a.name)
      done++
      opts.onProgress?.(done, used.length)
      continue
    }
    bytes += blob.size
    opts.onProgress?.(done++, used.length)
    media.push({
      id: a.id,
      name: a.name,
      kind: a.kind,
      mime: a.mime,
      duration: a.duration,
      width: a.width,
      height: a.height,
      size: proxy ? blob.size : a.size,
      thumbnail: a.thumbnail,
      peaks: a.peaks,
      b64: bytesToBase64(new Uint8Array(await blob.arrayBuffer())),
      ...(proxy ? { proxy: true } : {}),
    })
  }
  const meta: SyncMeta = {
    name: project.name,
    updatedAt: Date.now(),
    clipCount: project.clips.length,
    mediaIncluded: media.length,
    mediaBytes: bytes,
    mediaSkipped: skipped,
  }
  // the meta rides inside the ciphertext too: file names and the project name
  // are part of what he would not want a server to read
  const payload: SyncPayload = { project, media, meta }
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(code)
  const plain = new TextEncoder().encode(JSON.stringify(payload))
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain)
  return { envelope: { v: 1, iv: bytesToBase64(iv), data: bytesToBase64(new Uint8Array(sealed)) }, meta }
}

export async function pushSlot(code: string, envelope: SyncEnvelope): Promise<number> {
  const res = await fetch(`/api/sync?code=${encodeURIComponent(code)}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(envelope),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.error || `sync failed (${res.status})`)
  return body.bytes ?? 0
}


/** Reads a big response in chunks so a slow pull can show how far along it is. */
async function readWithProgress(
  res: Response,
  onProgress?: (loaded: number, total: number) => void,
  expectedBytes?: number,
): Promise<unknown> {
  // the worker streams the slot, so there is usually no content-length: the
  // size the index recorded at save time is the honest total to measure against
  const total = Number(res.headers.get('content-length') || 0) || expectedBytes || 0
  if (!onProgress || !res.body) return res.json()
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let loaded = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    loaded += value.length
    onProgress(loaded, total || loaded)
  }
  const all = new Uint8Array(loaded)
  let at = 0
  for (const c of chunks) {
    all.set(c, at)
    at += c.length
  }
  return JSON.parse(new TextDecoder().decode(all))
}

export async function pullSlot(
  code: string,
  onProgress?: (loaded: number, total: number) => void,
  expectedBytes?: number,
): Promise<{ project: Project; assets: Record<string, MediaAsset>; meta: SyncMeta }> {
  const res = await fetch(`/api/sync?code=${encodeURIComponent(code)}&t=${Date.now()}`, { cache: 'no-store' })
  if (res.status === 404) throw new Error('empty')
  if (!res.ok) throw new Error(`sync failed (${res.status})`)
  const envelope = (await readWithProgress(res, onProgress, expectedBytes)) as SyncEnvelope
  const key = await deriveKey(code)
  const opened = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(envelope.iv) },
    key,
    base64ToBytes(envelope.data),
  )
  const payload = JSON.parse(new TextDecoder().decode(opened)) as SyncPayload
  const assets: Record<string, MediaAsset> = {}
  for (const m of payload.media || []) {
    const bytes = base64ToBytes(m.b64)
    const buffer = new ArrayBuffer(bytes.byteLength)
    new Uint8Array(buffer).set(bytes)
    const blob = new Blob([buffer], { type: m.mime })
    assets[m.id] = {
      id: m.id,
      name: m.name,
      kind: m.kind,
      mime: m.mime,
      duration: m.duration,
      width: m.width,
      height: m.height,
      thumbnail: m.thumbnail,
      peaks: m.peaks,
      size: m.size,
      blob,
      url: URL.createObjectURL(blob),
      ...(m.proxy ? { proxy: true } : {}),
    }
  }
  return { project: payload.project, assets, meta: payload.meta }
}

export function savedCode(): string | null {
  try {
    return localStorage.getItem(CODE_KEY)
  } catch {
    return null
  }
}

export function rememberCode(code: string): void {
  try {
    localStorage.setItem(CODE_KEY, code)
  } catch {
    /* storage can be blocked; the code can be typed again */
  }
}

export function lastSyncAt(): number | null {
  try {
    const v = localStorage.getItem(AT_KEY)
    return v ? Number(v) : null
  } catch {
    return null
  }
}

export function markSynced(): void {
  try {
    localStorage.setItem(AT_KEY, String(Date.now()))
  } catch {
    /* ignore */
  }
}

/** the library uses its own salt so its key is not the project slot key */
export function deriveKeyFor(code: string, salt: string): Promise<CryptoKey> {
  return deriveKey(code, salt)
}

export const SYNC_LIMITS = { maxMediaBytes: MAX_MEDIA_BYTES }
