import { uid } from './media'
import type { MediaAsset, Project } from '../types'

const DB_NAME = 'cutroom'
const DB_VERSION = 1
const PROJECTS = 'projects'
const ASSETS = 'assets'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(PROJECTS)) db.createObjectStore(PROJECTS, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(ASSETS)) db.createObjectStore(ASSETS, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function tx<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode)
        const req = run(t.objectStore(store))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
        t.oncomplete = () => db.close()
      }),
  )
}

export interface StoredProject {
  id: string
  name: string
  updatedAt: number
  project: Project
  assetIds: string[]
  thumbnail: string | null
}

interface StoredAsset {
  id: string
  name: string
  kind: MediaAsset['kind']
  mime: string
  duration: number
  width: number
  height: number
  thumbnail: string | null
  peaks: number[]
  size: number
  blob: Blob
  previewBlob?: Blob
  previewWidth?: number
  previewHeight?: number
  proxyBlob?: Blob
  proxyWidth?: number
  proxyHeight?: number
}

export async function saveProject(project: Project, assets: Record<string, MediaAsset>, thumbnail: string | null): Promise<void> {
  await writeProject(project.id, project, assets, thumbnail)
}

async function writeProject(key: string, project: Project, assets: Record<string, MediaAsset>, thumbnail: string | null): Promise<void> {
  const ids = Array.from(new Set(project.clips.map((c) => c.assetId).filter(Boolean) as string[]))
  const rec: StoredProject = {
    id: key,
    name: project.name,
    updatedAt: Date.now(),
    project,
    assetIds: ids,
    thumbnail,
  }
  await tx(PROJECTS, 'readwrite', (s) => s.put(rec))
  for (const id of ids) {
    const a = assets[id]
    if (!a) continue
    const existing = await tx<StoredAsset | undefined>(ASSETS, 'readonly', (s) => s.get(id))
    if (existing) continue
    const stored: StoredAsset = {
      id: a.id,
      name: a.name,
      kind: a.kind,
      mime: a.mime,
      duration: a.duration,
      width: a.width,
      height: a.height,
      thumbnail: a.thumbnail,
      peaks: a.peaks,
      size: a.size,
      blob: a.blob,
      previewBlob: a.previewBlob,
      previewWidth: a.previewWidth,
      previewHeight: a.previewHeight,
      proxyBlob: a.proxyBlob,
      proxyWidth: a.proxyWidth,
      proxyHeight: a.proxyHeight,
    }
    await tx(ASSETS, 'readwrite', (s) => s.put(stored))
  }
}

/** Removes every project with nothing on the timeline. Returns how many went. */
export async function deleteEmptyProjects(keepId?: string): Promise<number> {
  const all = await tx<StoredProject[]>(PROJECTS, 'readonly', (s) => s.getAll())
  const empty = all.filter((p) => p.project.clips.length === 0 && p.id !== keepId)
  for (const p of empty) await tx(PROJECTS, 'readwrite', (s) => s.delete(p.id))
  return empty.length
}

export async function renameProject(id: string, name: string): Promise<void> {
  const rec = await tx<StoredProject | undefined>(PROJECTS, 'readonly', (s) => s.get(id))
  if (!rec) return
  rec.name = name
  rec.project = { ...rec.project, name }
  rec.updatedAt = Date.now()
  await tx(PROJECTS, 'readwrite', (s) => s.put(rec))
}

/** Copies a project, its settings and the clips' asset links, under a new id. */
export async function duplicateProject(id: string): Promise<StoredProject | null> {
  const rec = await tx<StoredProject | undefined>(PROJECTS, 'readonly', (s) => s.get(id))
  if (!rec) return null
  const nid = uid('proj')
  const copy: StoredProject = {
    ...rec,
    id: nid,
    name: `${rec.name} copy`,
    updatedAt: Date.now(),
    project: { ...rec.project, id: nid, name: `${rec.name} copy` },
  }
  await tx(PROJECTS, 'readwrite', (s) => s.put(copy))
  return copy
}

const DRAFT = 'draft:'

/** A crash draft for a project: written before the project itself, removed once it lands. */
export async function saveDraft(project: Project, assets: Record<string, MediaAsset>): Promise<void> {
  await writeProject(DRAFT + project.id, project, assets, null)
}

export async function loadDraft(id: string): Promise<{ project: Project; assets: Record<string, MediaAsset> } | null> {
  return loadProject(DRAFT + id)
}

export async function dropDraft(id: string): Promise<void> {
  await tx(PROJECTS, 'readwrite', (s) => s.delete(DRAFT + id))
}

export async function listProjects(): Promise<StoredProject[]> {
  const all = await tx<StoredProject[]>(PROJECTS, 'readonly', (s) => s.getAll())
  return all.filter((p) => !p.id.startsWith(DRAFT)).sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function loadProject(id: string): Promise<{ project: Project; assets: Record<string, MediaAsset> } | null> {
  const rec = await tx<StoredProject | undefined>(PROJECTS, 'readonly', (s) => s.get(id))
  if (!rec) return null
  const assets: Record<string, MediaAsset> = {}
  for (const aid of rec.assetIds) {
    const a = await tx<StoredAsset | undefined>(ASSETS, 'readonly', (s) => s.get(aid))
    if (!a) continue
    // an object URL from the session that saved it is dead in this one, so a
    // stored blob: thumbnail becomes a fresh one (or nothing) instead of an
    // <img> that is broken the moment the panel paints it
    const url = URL.createObjectURL(a.blob)
    const previewUrl = a.previewBlob ? URL.createObjectURL(a.previewBlob) : undefined
    const thumb = a.thumbnail && a.thumbnail.startsWith('blob:') ? (a.kind === 'image' ? url : null) : a.thumbnail
    const proxyUrl = a.proxyBlob ? URL.createObjectURL(a.proxyBlob) : undefined
    assets[a.id] = { ...a, thumbnail: thumb, url, previewUrl, proxyUrl }
  }
  return { project: rec.project, assets }
}

/** Deletes a project and hands the record back, so an undo can put it back. */
export async function deleteProject(id: string): Promise<StoredProject | null> {
  const rec = await tx<StoredProject | undefined>(PROJECTS, 'readonly', (s) => s.get(id))
  await tx(PROJECTS, 'readwrite', (s) => s.delete(id))
  return rec || null
}

/** Puts a deleted project back exactly as it was. */
export async function restoreProject(rec: StoredProject): Promise<void> {
  await tx(PROJECTS, 'readwrite', (s) => s.put(rec))
}
