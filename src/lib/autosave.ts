import { useEditor } from '../store'
import { dropDraft, loadDraft, loadProject, saveDraft, saveProject } from './db'

const LAST = 'cutroom.lastProject.v1'
/** how long the editor waits for the typing to stop before writing */
const QUIET_MS = 1200

/** The project the browser should reopen on the next visit. */
export function lastProjectId(): string | null {
  try {
    return localStorage.getItem(LAST)
  } catch {
    return null
  }
}

function remember(id: string) {
  try {
    localStorage.setItem(LAST, id)
  } catch {
    /* private mode: the project still saves, it just will not reopen by itself */
  }
}

/**
 * Put the last project back on the canvas at startup. A phone drops a
 * background tab without warning, so this is what stands between him and an
 * empty editor after a phone call.
 */
export async function restoreLastProject(): Promise<boolean> {
  const id = lastProjectId()
  if (!id) return false
  try {
    const loaded = await loadProject(id)
    // a project he emptied on purpose is still his project; only a missing record is a miss
    if (!loaded) return false
    useEditor.getState().setProject(loaded.project, loaded.assets)
    useEditor.getState().markSaved()
    return true
  } catch {
    return false
  }
}

let timer: number | undefined
let writing = false
let queued = false

function thumbnailFor(): string | null {
  const st = useEditor.getState()
  const id = st.project.clips.find((c) => c.assetId && st.assets[c.assetId]?.thumbnail)?.assetId
  return id ? st.assets[id]?.thumbnail || null : null
}

/** Write now. One write at a time; a change that lands mid-write is written after it. */
async function flush(): Promise<void> {
  if (writing) {
    queued = true
    return
  }
  const st = useEditor.getState()
  if (st.project.clips.length === 0) return
  writing = true
  try {
    // the draft goes down first: if the tab dies before the project write lands,
    // the next visit finds a draft newer than the project and offers it back
    await saveDraft(st.project, st.assets)
    await saveProject(st.project, st.assets, thumbnailFor())
    await dropDraft(st.project.id)
    remember(st.project.id)
    useEditor.getState().markSaved()
  } catch {
    /* storage full or blocked: never interrupt the edit for a failed save */
  } finally {
    writing = false
    if (queued) {
      queued = false
      window.setTimeout(() => void flush(), 400)
    }
  }
}

/**
 * Save as he edits instead of only when the projects dialog is opened: a short
 * quiet gap after each change, plus an immediate write when the tab goes to the
 * background, which is the last moment a phone gives us before it may discard
 * the page.
 */
export function startAutosave(): () => void {
  // the measurement harnesses build throwaway projects; saving them would fill the
  // user's library with entries he never made
  if (typeof window !== 'undefined' && window.location.search.includes('measure=')) return () => {}
  const schedule = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => void flush(), QUIET_MS)
  }
  const unsubscribe = useEditor.subscribe((state, previous) => {
    if (state.project !== previous.project || state.assets !== previous.assets) schedule()
  })
  const onHide = () => {
    if (document.visibilityState === 'hidden') void flush()
  }
  document.addEventListener('visibilitychange', onHide)
  window.addEventListener('pagehide', onHide)
  return () => {
    unsubscribe()
    window.clearTimeout(timer)
    document.removeEventListener('visibilitychange', onHide)
    window.removeEventListener('pagehide', onHide)
  }
}

/** The draft a crashed or interrupted session left behind, if any. */
export async function leftoverDraft(): Promise<{ project: ReturnType<typeof useEditor.getState>['project']; assets: ReturnType<typeof useEditor.getState>['assets'] } | null> {
  const id = lastProjectId()
  if (!id) return null
  try {
    return await loadDraft(id)
  } catch {
    return null
  }
}

export async function discardDraft(): Promise<void> {
  const id = lastProjectId()
  if (id) await dropDraft(id)
}
