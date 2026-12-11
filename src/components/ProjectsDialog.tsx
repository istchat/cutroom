import React, { useEffect, useState } from 'react'
import { X, FolderOpen, Trash2, Save } from 'lucide-react'
import { useEditor } from '../store'
import { deleteProject, listProjects, loadProject, saveProject, type StoredProject } from '../lib/db'
import { Btn, Modal } from './ui'

export default function ProjectsDialog({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)
  const assets = useEditor((s) => s.assets)
  const setProject = useEditor((s) => s.setProject)
  const markSaved = useEditor((s) => s.markSaved)
  const [items, setItems] = useState<StoredProject[]>([])
  const [busy, setBusy] = useState(false)

  const refresh = async () => setItems(await listProjects())
  useEffect(() => {
    refresh()
  }, [])

  async function open(id: string) {
    setBusy(true)
    try {
      const loaded = await loadProject(id)
      if (loaded) setProject(loaded.project, loaded.assets)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  async function saveCurrent() {
    setBusy(true)
    try {
      await saveProject(project, assets, null)
      markSaved()
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal onClose={onClose} width="max-w-2xl">
      <div className="flex items-center justify-between border-b border-ink-800 px-4 py-3">
        <div className="text-sm font-semibold text-white">Projects</div>
        <button onClick={onClose} className="text-neutral-500 hover:text-white">
          <X size={16} />
        </button>
      </div>
      <div className="max-h-[60vh] overflow-y-auto p-3">
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-850 p-2">
          <div className="flex-1">
            <div className="text-[12px] text-neutral-200">Current: {project.name}</div>
            <div className="text-[10px] text-neutral-500">{project.clips.length} clips · saved in this browser</div>
          </div>
          <Btn size="sm" onClick={saveCurrent} disabled={busy}>
            <Save size={12} /> Save now
          </Btn>
        </div>
        {!items.length && <div className="p-6 text-center text-[12px] text-neutral-500">No saved projects yet. Hit Save and it will appear here.</div>}
        <div className="space-y-1.5">
          {items.map((p) => (
            <div key={p.id} className="flex items-center gap-2 rounded-lg border border-ink-800 bg-ink-850 p-2">
              <div className="flex h-10 w-16 items-center justify-center overflow-hidden rounded bg-black">
                {p.thumbnail ? <img src={p.thumbnail} alt="" className="h-full w-full object-cover" /> : <span className="text-[9px] text-neutral-600">no preview</span>}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12px] text-neutral-200">{p.name}</div>
                <div className="text-[10px] text-neutral-500">
                  {p.assetIds.length} media · {new Date(p.updatedAt).toLocaleString()}
                </div>
              </div>
              <Btn size="sm" onClick={() => open(p.id)} disabled={busy}>
                <FolderOpen size={12} /> Open
              </Btn>
              <button
                className="rounded p-1 text-neutral-500 hover:text-red-400"
                onClick={async () => {
                  await deleteProject(p.id)
                  await refresh()
                }}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  )
}
