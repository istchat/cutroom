import React from 'react'
import { Undo2, Redo2, Save, FolderOpen, Download, Plus, Globe, Cloud } from 'lucide-react'
import { useEditor } from '../store'
import { ASPECTS, type AspectKey } from '../types'
import { Btn } from './ui'
import { useT, useLang } from '../i18n'

export default function TopBar({
  onSave,
  onOpenProjects,
  onExport,
  onSync,
  saving,
  saved,
  compact,
}: {
  onSave: () => void
  onOpenProjects: () => void
  onExport: () => void
  onSync: () => void
  saving: boolean
  saved: boolean
  compact?: boolean
}) {
  const t = useT()
  const toggle = useLang((s) => s.toggle)
  const lang = useLang((s) => s.lang)
  const project = useEditor((s) => s.project)
  const renameProject = useEditor((s) => s.renameProject)
  const setAspect = useEditor((s) => s.setAspect)
  const undo = useEditor((s) => s.undo)
  const redo = useEditor((s) => s.redo)
  const past = useEditor((s) => s.past.length)
  const future = useEditor((s) => s.future.length)
  const newProject = useEditor((s) => s.newProject)

  return (
    <header className="flex h-12 w-full shrink-0 items-center gap-2 overflow-x-hidden border-b border-ink-800 bg-ink-900 px-2 md:px-3">
      <div className={`flex items-center gap-2 ${compact ? "pe-1" : "pe-2"}`}>
        <div className="flex h-6 w-6 items-center justify-center rounded bg-accent text-[13px] font-black text-black">C</div>
        <span className={`text-[15px] font-bold tracking-tight text-white ${compact ? "hidden" : ""}`}>
          Cut<span className="text-accent">room</span>
        </span>
      </div>
      <div className={`h-5 w-px bg-ink-800 ${compact ? "hidden" : ""}`} />
      <input
        value={project.name}
        onChange={(e) => renameProject(e.target.value)}
        className={`${compact ? "min-w-0 flex-1" : "w-44"} rounded border border-transparent bg-transparent px-1 py-1 text-[12px] text-neutral-200 outline-none hover:border-ink-700 focus:border-accent`}
      />
      <div className={`items-center gap-1 ${compact ? "hidden" : "flex"}`}>
        <Btn size="sm" title={t('top.undo')} onClick={undo} disabled={!past}>
          <Undo2 size={13} className="rtl:scale-x-[-1]" />
        </Btn>
        <Btn size="sm" title={t('top.redo')} onClick={redo} disabled={!future}>
          <Redo2 size={13} className="rtl:scale-x-[-1]" />
        </Btn>
      </div>
      <div className={`h-5 w-px bg-ink-800 ${compact ? "hidden" : ""}`} />
      <select
        hidden={compact}
        value={project.aspect}
        onChange={(e) => setAspect(e.target.value as AspectKey)}
        dir="ltr"
        className={`${compact ? 'hidden' : ''} rounded border border-ink-700 bg-ink-800 px-2 py-1 text-[11px] text-neutral-200 outline-none focus:border-accent`}
        title={t('top.aspect')}
      >
        {Object.entries(ASPECTS).map(([k, v]) => (
          <option key={k} value={k}>
            {v.label}
          </option>
        ))}
      </select>
      <Btn size="sm" onClick={newProject} title={t('top.newProject')} className={compact ? "hidden" : ""}>
        <Plus size={13} /> {t('top.new')}
      </Btn>
      <div className="ms-auto flex items-center gap-1.5">
        <span className={`me-1 text-[10px] text-neutral-500 ${compact ? "hidden" : ""}`}>{saving ? t('top.saving') : saved ? t('top.saved') : t('top.unsaved')}</span>
        <Btn size="sm" onClick={toggle} title={t('top.languageTip')} className={compact ? 'px-1.5' : ''}>
          <Globe size={14} />
          {compact ? <span className="text-[10px] font-semibold">{lang === 'en' ? 'AR' : 'EN'}</span> : <span>{t('top.language')}</span>}
        </Btn>
        <Btn size="sm" onClick={onSync} title={t('top.syncTip')}>
          <Cloud size={13} /> <span className={compact ? "hidden" : ""}>{t('top.sync')}</span>
        </Btn>
        <Btn size="sm" onClick={onOpenProjects} title={t('top.projectsTip')}>
          <FolderOpen size={13} /> <span className={compact ? "hidden" : ""}>{t('top.projects')}</span>
        </Btn>
        <Btn size="sm" onClick={onSave} title={t('top.saveTip')}>
          <Save size={13} /> <span className={compact ? "hidden" : ""}>{t('top.save')}</span>
        </Btn>
        <Btn size="sm" onClick={onExport} title={t('top.exportTip')} className="!border-accent !bg-accent !text-black hover:!bg-accent-400">
          <Download size={13} /> {t('top.export')}
        </Btn>
      </div>
    </header>
  )
}
