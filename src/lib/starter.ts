import { useEditor } from '../store'
import { listProjects } from './db'
import { importStockItem, searchStock } from './pexels'

const SEEN = 'cutroom.starter.v1'

/**
 * A first visit should not open on an empty canvas, and it should never open on
 * a colour-bar test pattern. On a truly fresh install we drop one real photo on
 * the timeline, then never touch the project again.
 */
export async function seedStarterPhoto(): Promise<void> {
  try {
    if (localStorage.getItem(SEEN)) return
    const saved = await listProjects()
    if (saved.length) return
  } catch {
    /* storage blocked: fall through and seed once for this session */
  }
  // claim the flag before the network calls, so a slow response cannot drop a
  // second clip into a project the user has already started
  try {
    localStorage.setItem(SEEN, String(Date.now()))
  } catch {
    /* ignore */
  }
  const st = useEditor.getState()
  if (st.project.clips.length || Object.keys(st.assets).length) return
  try {
    const res = await searchStock({ q: 'city sunset', kind: 'photos', per: 4, orientation: 'landscape' })
    const pick = res.items[0]
    if (!pick) return
    const asset = await importStockItem(pick)
    const now = useEditor.getState()
    if (now.project.clips.length || Object.keys(now.assets).length) return
    now.addAssets([asset])
    useEditor.getState().addClipFromAsset(asset.id)
  } catch {
    return
  }
  try {
    localStorage.setItem(SEEN, String(Date.now()))
  } catch {
    /* ignore */
  }
}
