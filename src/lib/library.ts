import type { MediaAsset, Project } from '../types'
import {
  base64ToBytes,
  buildEnvelope,
  bytesToBase64,
  deriveKeyFor,
  newSyncCode,
  pullSlot,
  pushSlot,
  type SyncEnvelope,
  type SyncMeta,
} from './sync'

/**
 * Cloud library: every project on every device, behind one code.
 *
 * The index is one small document holding, per project, its name, its size and
 * the sync code that opens its slot. It is sealed with a key derived from the
 * library code before it leaves the device, so the server keeps ciphertext and
 * the project bytes stay in the slots the sync screen already uses.
 *
 * Off by default: nothing is sent until the switch is on and a code exists.
 */

const SALT = 'cutroom-library-v1'
const CODE_KEY = 'cutroom.library.code'
const ON_KEY = 'cutroom.library.on'
const AT_KEY = 'cutroom.library.at'

export interface LibraryEntry {
  id: string
  name: string
  updatedAt: number
  clipCount: number
  /** envelope size in bytes, for the size line in the list */
  bytes: number
  /** the sync code that opens this project's slot */
  code: string
}

export interface LibraryDoc {
  v: 1
  updatedAt: number
  entries: LibraryEntry[]
}

export function libraryOn(): boolean {
  try {
    return localStorage.getItem(ON_KEY) === '1'
  } catch {
    return false
  }
}

export function setLibraryOn(on: boolean): void {
  try {
    if (on) localStorage.setItem(ON_KEY, '1')
    else localStorage.removeItem(ON_KEY)
  } catch {
    /* storage blocked; the switch still holds for this session */
  }
}

export function libraryCode(): string | null {
  try {
    return localStorage.getItem(CODE_KEY)
  } catch {
    return null
  }
}

export function rememberLibraryCode(code: string): void {
  try {
    localStorage.setItem(CODE_KEY, code)
  } catch {
    /* storage blocked; the code can be typed again */
  }
}

export function lastLibraryAt(): number | null {
  try {
    const v = localStorage.getItem(AT_KEY)
    return v ? Number(v) : null
  } catch {
    return null
  }
}

function markLibraryAt(): void {
  try {
    localStorage.setItem(AT_KEY, String(Date.now()))
  } catch {
    /* ignore */
  }
}

async function seal(code: string, doc: LibraryDoc): Promise<SyncEnvelope> {
  const key = await deriveKeyFor(code, SALT)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plain = new TextEncoder().encode(JSON.stringify(doc))
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain)
  return { v: 1, iv: bytesToBase64(iv), data: bytesToBase64(new Uint8Array(sealed)) }
}

async function open(code: string, envelope: SyncEnvelope): Promise<LibraryDoc> {
  const key = await deriveKeyFor(code, SALT)
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(envelope.iv) },
    key,
    base64ToBytes(envelope.data),
  )
  const doc = JSON.parse(new TextDecoder().decode(plain)) as LibraryDoc
  return { v: 1, updatedAt: doc.updatedAt || 0, entries: Array.isArray(doc.entries) ? doc.entries : [] }
}

/** null when the code has no index yet, which is how a fresh code looks. */
export async function fetchLibrary(code: string): Promise<LibraryDoc | null> {
  // the edge caches KV reads, so a fresh URL is what makes a just-written index visible
  const res = await fetch(`/api/library?code=${encodeURIComponent(code)}&t=${Date.now()}`, { cache: 'no-store' })
  if (res.status === 404) return null
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.error || `library failed (${res.status})`)
  return open(code, body as SyncEnvelope)
}

async function putLibrary(code: string, doc: LibraryDoc): Promise<void> {
  const envelope = await seal(code, doc)
  const res = await fetch(`/api/library?code=${encodeURIComponent(code)}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(envelope),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.error || `library failed (${res.status})`)
  markLibraryAt()
}

export interface LibrarySaveResult {
  entry: LibraryEntry
  meta: SyncMeta
  /** the index as written, so the caller can list it without a read that may still be stale */
  doc: LibraryDoc
  /** the cloud copy was newer than the one open here */
  overwroteNewer: boolean
}

/**
 * Push the open project to its slot and list it in the index.
 * The slot code is created once per project and reused, so a second save
 * overwrites the same slot instead of leaving orphans behind.
 */
export async function saveToLibrary(
  libCode: string,
  project: Project,
  assets: Record<string, MediaAsset>,
  onProgress?: (done: number, total: number) => void,
): Promise<LibrarySaveResult> {
  const doc = (await fetchLibrary(libCode)) || { v: 1 as const, updatedAt: 0, entries: [] }
  const existing = doc.entries.find((e) => e.id === project.id)
  const slotCode = existing?.code || newSyncCode()
  const { envelope, meta } = await buildEnvelope(slotCode, project, assets, { proxies: true, onProgress })
  const bytes = await pushSlot(slotCode, envelope)
  const entry: LibraryEntry = {
    id: project.id,
    name: project.name,
    updatedAt: meta.updatedAt,
    clipCount: meta.clipCount,
    bytes,
    code: slotCode,
  }
  const entries = [entry, ...doc.entries.filter((e) => e.id !== project.id)].sort((a, b) => b.updatedAt - a.updatedAt)
  const next: LibraryDoc = { v: 1, updatedAt: Date.now(), entries }
  await putLibrary(libCode, next)
  return { entry, meta, doc: next, overwroteNewer: !!existing && existing.updatedAt > project.updatedAt }
}

export async function openFromLibrary(
  entry: LibraryEntry,
  onProgress?: (loaded: number, total: number) => void,
): Promise<{ project: Project; assets: Record<string, MediaAsset>; meta: SyncMeta }> {
  return pullSlot(entry.code, onProgress, entry.bytes)
}

/** Drops the list entry. The stored slot is left to expire on its own. */
export async function removeFromLibrary(libCode: string, id: string): Promise<LibraryDoc> {
  const doc = (await fetchLibrary(libCode)) || { v: 1 as const, updatedAt: 0, entries: [] }
  const next: LibraryDoc = { v: 1, updatedAt: Date.now(), entries: doc.entries.filter((e) => e.id !== id) }
  await putLibrary(libCode, next)
  return next
}

export const LIBRARY_LIMITS = { indexBytes: 256 * 1024, ttlDays: 365 }
