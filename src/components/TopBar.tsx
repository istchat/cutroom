import React from 'react'
import { Undo2, Redo2, Save, FolderOpen, Download, Plus } from 'lucide-react'
import { useEditor } from '../store'
import { ASPECTS, type AspectKey } from '../types'
import { Btn } from './ui'

export default function TopBar({
  onSave,
  onOpenProjects,
  onExport,
  saving,
  saved,
}: {
  onSave: () => void
  onOpenProjects: () => void
  onExport: () => void
  saving: boolean
  saved: boolean
}) {
  const project = useEditor((s) => s.project)
  const renameProject = useEditor((s) => s.renameProject)
  const setAspect = useEditor((s) => s.setAspect)
  const undo = useEditor((s) => s.undo)
  const redo = useEditor((s) => s.redo)
  const past = useEditor((s) => s.past.length)
  const future = useEditor((s) => s.future.length)
  const newProject = useEditor((s) => s.newProject)

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-ink-800 bg-ink-900 px-3">
      <div className="flex items-center gap-2 pr-2">
        <div className="flex h-6 w-6 items-center justify-center rounded bg-accent text-[13px] font-black text-black">C</div>
        <span className="text-[15px] font-bold tracking-tight text-white">
          Cut<span className="text-accent">room</span>
        </span>
      </div>
      <div className="h-5 w-px bg-ink-800" />
      <input
        value={project.name}
        onChange={(e) => renameProject(e.target.value)}
        className="w-44 rounded border border-transparent bg-transparent px-2 py-1 text-[12px] text-neutral-200 outline-none hover:border-ink-700 focus:border-accent"
      />
      <div className="flex items-center gap-1">
        <Btn size="sm" title="Undo (Ctrl+Z)" onClick={undo} disabled={!past}>
          <Undo2 size={13} />
        </Btn>
        <Btn size="sm" title="Redo (Ctrl+Shift+Z)" onClick={redo} disabled={!future}>
          <Redo2 size={13} />
        </Btn>
      </div>
      <div className="h-5 w-px bg-ink-800" />
      <select
        value={project.aspect}
        onChange={(e) => setAspect(e.target.value as AspectKey)}
        className="rounded border border-ink-700 bg-ink-800 px-2 py-1 text-[11px] text-neutral-200 outline-none focus:border-accent"
        title="Aspect ratio"
      >
        {Object.entries(ASPECTS).map(([k, v]) => (
          <option key={k} value={k}>
            {v.label}
          </option>
        ))}
      </select>
      <Btn size="sm" onClick={newProject} title="New project">
        <Plus size={13} /> New
      </Btn>
      <div className="ml-auto flex items-center gap-1.5">
        <span className="mr-1 text-[10px] text-neutral-500">{saving ? 'Saving…' : saved ? 'Saved' : 'Unsaved'}</span>
        <Btn size="sm" onClick={onOpenProjects} title="Open project (Ctrl+O)">
          <FolderOpen size={13} /> Projects
        </Btn>
        <Btn size="sm" onClick={onSave} title="Save project (Ctrl+S)">
          <Save size={13} /> Save
        </Btn>
        <Btn size="sm" onClick={onExport} title="Export MP4 (Ctrl+E)" className="!border-accent !bg-accent !text-black hover:!bg-accent-400">
          <Download size={13} /> Export
        </Btn>
      </div>
    </header>
  )
}
