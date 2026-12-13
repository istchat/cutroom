import React, { useEffect, useState } from 'react'
import { X, FolderOpen, Trash2, Save, Plus, Copy, Pencil } from 'lucide-react'
import { useEditor } from '../store'
import { deleteEmptyProjects, deleteProject, duplicateProject, listProjects, loadProject, renameProject, restoreProject, saveProject, type StoredProject } from '../lib/db'
import { Btn, Modal } from './ui'
import LibraryPanel from './LibraryPanel'
import { useT } from '../i18n'

export default function ProjectsDialog({ onClose }: { onClose: () => void }) {
  const t = useT()
  const project = useEditor((s) => s.project)
  const assets = useEditor((s) => s.assets)
  const setProject = useEditor((s) => s.setProject)
  const markSaved = useEditor((s) => s.markSaved)
  const [items, setItems] = useState<StoredProject[]>([])
  const [busy, setBusy] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [draftName, setDraftName] = useState('')
  const newProject = useEditor((s) => s.newProject)
  const [confirmClean, setConfirmClean] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [undo, setUndo] = useState<StoredProject | null>(null)
  const emptyCount = items.filter((p) => p.project.clips.length === 0).length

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

  async function rename(id: string) {
    const name = draftName.trim()
    setRenaming(null)
    if (!name) return
    await renameProject(id, name)
    await refresh()
  }

  async function remove(id: string) {
    setConfirmDelete(null)
    const rec = await deleteProject(id)
    if (rec) setUndo(rec)
    await refresh()
  }

  async function undoDelete() {
    if (!undo) return
    await restoreProject(undo)
    setUndo(null)
    await refresh()
  }

  async function copy(id: string) {
    setBusy(true)
    try {
      await duplicateProject(id)
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal onClose={onClose} width="max-w-2xl">
      <div className="flex items-center justify-between border-b border-ink-800 px-4 py-3">
        <div className="text-sm font-semibold text-white">{t('pr.title')}</div>
        <div className="flex items-center gap-2">
          <Btn size="sm" onClick={() => { newProject(); onClose() }}>
            <Plus size={12} /> {t('pr.new')}
          </Btn>
          <button onClick={onClose} className="text-neutral-500 hover:text-white" aria-label={t('ui.close')}>
            <X size={16} />
          </button>
        </div>
      </div>
      <div className="max-h-[60vh] overflow-y-auto p-3">
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-850 p-2">
          <div className="flex-1">
            <div className="text-[12px] text-neutral-200">{t('pr.current', { name: project.name })}</div>
            <div className="text-[10px] text-neutral-500">{t('pr.meta', { n: project.clips.length })}</div>
          </div>
          <Btn size="sm" onClick={saveCurrent} disabled={busy}>
            <Save size={12} /> {t('pr.saveNow')}
          </Btn>
        </div>
        {emptyCount > 0 && (
          <div className="mb-2 flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-900 px-2 py-1.5">
            <span className="flex-1 text-[11px] text-neutral-400">{t('pr.emptyCount', { n: emptyCount })}</span>
            {confirmClean ? (
              <>
                <Btn size="sm" onClick={async () => { setBusy(true); await deleteEmptyProjects(project.id); setConfirmClean(false); await refresh(); setBusy(false) }} disabled={busy}>
                  {t('pr.cleanYes')}
                </Btn>
                <Btn size="sm" onClick={() => setConfirmClean(false)}>{t('pr.cleanNo')}</Btn>
              </>
            ) : (
              <Btn size="sm" onClick={() => setConfirmClean(true)}>{t('pr.clean')}</Btn>
            )}
          </div>
        )}
        {!items.length && <div className="p-6 text-center text-[12px] text-neutral-500">{t('pr.empty')}</div>}
        <div className="space-y-1.5">
          {items.map((p) => (
            <div key={p.id} className="flex items-center gap-2 rounded-lg border border-ink-800 bg-ink-850 p-2">
              <div className="flex h-10 w-16 items-center justify-center overflow-hidden rounded bg-black">
                {p.thumbnail ? <img src={p.thumbnail} alt="" className="h-full w-full object-cover" /> : <span className="text-[9px] text-neutral-600">{t('pr.noPreview')}</span>}
              </div>
              <div className="min-w-0 flex-1">
                {renaming === p.id ? (
                  <input
                    autoFocus
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    onBlur={() => rename(p.id)}
                    onKeyDown={(e) => { if (e.key === 'Enter') rename(p.id); if (e.key === 'Escape') setRenaming(null) }}
                    className="w-full rounded border border-ink-600 bg-ink-900 px-1.5 py-0.5 text-[12px] text-white outline-none"
                  />
                ) : (
                  <div className="truncate text-[12px] text-neutral-200">{p.name}</div>
                )}
                <div className="text-[10px] text-neutral-500">
                  {t('pr.item', { n: p.assetIds.length, date: new Date(p.updatedAt).toLocaleString() })}
                </div>
              </div>
              <Btn size="sm" onClick={() => open(p.id)} disabled={busy}>
                <FolderOpen size={12} /> {t('pr.open')}
              </Btn>
              <button
                className="rounded p-1 text-neutral-500 hover:text-white"
                onClick={() => { setRenaming(p.id); setDraftName(p.name) }}
                aria-label={t('pr.rename')}
              >
                <Pencil size={13} />
              </button>
              <button className="rounded p-1 text-neutral-500 hover:text-white" onClick={() => copy(p.id)} disabled={busy} aria-label={t('pr.duplicate')}>
                <Copy size={13} />
              </button>
              {confirmDelete === p.id ? (
                <>
                  <Btn size="sm" onClick={() => remove(p.id)} disabled={busy}>{t('pr.deleteYes')}</Btn>
                  <Btn size="sm" onClick={() => setConfirmDelete(null)}>{t('pr.cleanNo')}</Btn>
                </>
              ) : (
                <button className="rounded p-1 text-neutral-500 hover:text-red-400" onClick={() => setConfirmDelete(p.id)} aria-label={t('pr.delete')}>
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          ))}
        </div>
        <LibraryPanel />
        {undo && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-900 px-2 py-1.5">
            <span className="flex-1 truncate text-[11px] text-neutral-300">{t('pr.deleted', { name: undo.name })}</span>
            <Btn size="sm" onClick={undoDelete}>{t('pr.undo')}</Btn>
          </div>
        )}
      </div>
    </Modal>
  )
}
