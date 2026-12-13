import React, { useCallback, useEffect, useRef, useState } from 'react'
import TopBar from './TopBar'
import { useMeasureHarness } from '../lib/measureHarness'
import MediaPanel from './MediaPanel'
import Preview from './Preview'
import Timeline from './Timeline'
import Inspector from './Inspector'
import ExportDialog from './ExportDialog'
import ProjectsDialog from './ProjectsDialog'
import SyncDialog from './SyncDialog'
import MobileEditor from './mobile/MobileEditor'
import { useIsMobile } from './layout/useBreakpoint'
import Splitter from './layout/Splitter'
import { projectDuration, useEditor } from '../store'
import { probeFilesDetailed } from '../lib/media'
import { saveProject } from '../lib/db'
import { seedStarterPhoto } from '../lib/starter'
import { discardDraft, leftoverDraft, restoreLastProject, startAutosave } from '../lib/autosave'
import { useT, useLang, isRTL, format } from '../i18n'

type PaneSizes = { left: number; right: number; timeline: number }
const DEFAULT_PANES: PaneSizes = { left: 236, right: 266, timeline: 286 }
const LEFT_MIN = 180
const LEFT_MAX = 460
const RIGHT_MIN = 200
const RIGHT_MAX = 520
const TIMELINE_MIN = 140
const PANES_KEY = 'cutroom:panes'
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)))

function readPanes(): PaneSizes {
  try {
    const raw = localStorage.getItem(PANES_KEY)
    if (!raw) return DEFAULT_PANES
    const p = JSON.parse(raw) as Partial<PaneSizes>
    return {
      left: clamp(p.left ?? DEFAULT_PANES.left, LEFT_MIN, LEFT_MAX),
      right: clamp(p.right ?? DEFAULT_PANES.right, RIGHT_MIN, RIGHT_MAX),
      timeline: clamp(p.timeline ?? DEFAULT_PANES.timeline, TIMELINE_MIN, Math.round(window.innerHeight * 0.72)),
    }
  } catch {
    return DEFAULT_PANES
  }
}

export default function App() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const addAssets = useEditor((s) => s.addAssets)
  const updateAsset = useEditor((s) => s.updateAsset)
  const project = useEditor((s) => s.project)
  const assets = useEditor((s) => s.assets)
  const isMobile = useIsMobile()
  const [showExport, setShowExport] = useState(false)
  const [showProjects, setShowProjects] = useState(false)
  const [showSync, setShowSync] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(true)
  const dragDepth = useRef(0)
  const toastTimer = useRef<number | undefined>(undefined)

  const notify = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2600)
  }, [])

  const [draft, setDraft] = useState<{ project: any; assets: any } | null>(null)

  const save = useCallback(async () => {
    setSaving(true)
    try {
      const thumb = project.clips.find((c) => c.assetId && assets[c.assetId]?.thumbnail)?.assetId
      await saveProject(project, assets, thumb ? assets[thumb]?.thumbnail || null : null)
      useEditor.getState().markSaved()
      setSaved(true)
      notify(t('app.saved'))
    } catch (e: any) {
      notify(format('app.saveFailed', { msg: e?.message || 'unknown error' }, lang))
    } finally {
      setSaving(false)
    }
  }, [project, assets, notify])

  useMeasureHarness()

  // reopen what he was working on; only a genuinely empty install gets the starter photo
  useEffect(() => {
    let alive = true
    const boot = async () => {
      if (window.location.search.includes('measure=')) return
      const restored = await restoreLastProject()
      if (alive && !restored) void seedStarterPhoto()
      // a draft that outlived its session means the last save did not finish
      if (alive) {
        const left = await leftoverDraft()
        if (left && left.project.clips.length) setDraft(left)
      }
    }
    void boot()
    return () => {
      alive = false
    }
  }, [])

  // save as he edits, not only when the projects dialog is opened
  useEffect(() => startAutosave(), [])

  // mark unsaved when the project changes
  useEffect(() => {
    setSaved(false)
  }, [project.updatedAt])

  // language drives the document direction so every panel, ruler and icon mirrors
  useEffect(() => {
    const root = document.documentElement
    root.lang = lang
    root.dir = isRTL(lang) ? 'rtl' : 'ltr'
  }, [lang])

  // file drag and drop anywhere in the window
  useEffect(() => {
    const onEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return
      dragDepth.current++
      setDragging(true)
    }
    const onLeave = () => {
      dragDepth.current = Math.max(0, dragDepth.current - 1)
      if (dragDepth.current === 0) setDragging(false)
    }
    const onOver = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) e.preventDefault()
    }
    const onDrop = async (e: DragEvent) => {
      if (!e.dataTransfer?.files?.length) return
      e.preventDefault()
      dragDepth.current = 0
      setDragging(false)
      const res = await probeFilesDetailed(Array.from(e.dataTransfer.files), updateAsset)
      if (res.failed.length) {
        const bad = res.failed[0]
        notify(format(bad.kind === 'image' ? 'media.cantReadImage' : 'media.cantReadVideo', { name: bad.name }, lang))
      }
      if (!res.assets.length) {
        if (!res.failed.length) notify(t('app.noMedia'))
        return
      }
      addAssets(res.assets)
      notify(format('app.imported', { n: res.assets.length }, lang))
    }
    window.addEventListener('dragenter', onEnter)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('dragover', onOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragenter', onEnter)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [addAssets, updateAsset, notify])

  // keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      const st = useEditor.getState()
      const mod = e.ctrlKey || e.metaKey
      const dur = projectDuration(st.project)
      switch (e.key) {
        case ' ':
          e.preventDefault()
          st.setPlaying(!st.playing)
          break
        case 's':
        case 'S':
          if (mod) {
            e.preventDefault()
            save()
          } else {
            st.splitAt(st.time)
          }
          break
        case 'Delete':
        case 'Backspace':
          {
            const ids = st.selectedIds.length ? st.selectedIds : st.selectedId ? [st.selectedId] : []
            if (ids.length) {
              e.preventDefault()
              st.deleteClips(ids, e.shiftKey)
            }
          }
          break
        case 'z':
        case 'Z':
          if (mod) {
            e.preventDefault()
            e.shiftKey ? st.redo() : st.undo()
          }
          break
        case 'y':
        case 'Y':
          if (mod) {
            e.preventDefault()
            st.redo()
          }
          break
        case 'd':
        case 'D':
          if (mod) {
            const ids = st.selectedIds.length ? st.selectedIds : st.selectedId ? [st.selectedId] : []
            if (ids.length) {
              e.preventDefault()
              st.duplicateClips(ids)
            }
          }
          break
        case 'b':
        case 'B':
          // the split key people arrive with from CapCut and Premiere
          if (mod) {
            e.preventDefault()
            st.splitAt(st.time)
          }
          break
        case 'a':
        case 'A':
          if (mod) {
            e.preventDefault()
            const ids = st.project.clips.map((c) => c.id)
            useEditor.setState({ selectedIds: ids, selectedId: ids[ids.length - 1] || null })
          }
          break
        case '+':
        case '=':
          if (!mod) {
            e.preventDefault()
            st.setZoom(st.zoom * 1.25)
          }
          break
        case '-':
        case '_':
          if (!mod) {
            e.preventDefault()
            st.setZoom(st.zoom * 0.8)
          }
          break
        case 'o':
        case 'O':
          if (mod) {
            e.preventDefault()
            setShowProjects(true)
          }
          break
        case 'e':
        case 'E':
          if (mod) {
            e.preventDefault()
            setShowExport(true)
          }
          break
        case 'ArrowLeft':
          e.preventDefault()
          st.setTime(Math.max(0, st.time - (e.shiftKey ? 1 : 1 / st.project.fps)))
          break
        case 'ArrowRight':
          e.preventDefault()
          st.setTime(Math.min(dur, st.time + (e.shiftKey ? 1 : 1 / st.project.fps)))
          break
        case 'Home':
          st.setTime(0)
          break
        case 'End':
          st.setTime(dur)
          break
        case 't':
        case 'T':
          if (!mod) {
            e.preventDefault()
            st.addText(st.time)
          }
          break
        case '=':
        case '+':
          st.setZoom(st.zoom * 1.2)
          break
        case '-':
          st.setZoom(st.zoom / 1.2)
          break
        case 'Escape':
          st.setSelected(null)
          break
        default:
          break
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [save])

  // a trackpad pinch arrives as ctrl+wheel. The timeline uses that gesture to zoom
  // itself, so unless the page's own zoom is suppressed the browser zooms while the
  // timeline zooms and every element on screen appears to shake. Preventing it here
  // leaves the timeline handler free to use the same event.
  const shellRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = shellRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) e.preventDefault()
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])
  const [panes, setPanes] = useState<PaneSizes>(readPanes)
  useEffect(() => {
    try {
      localStorage.setItem(PANES_KEY, JSON.stringify(panes))
    } catch {
      /* a private window with no storage: the sizes just do not persist */
    }
  }, [panes])
  // a splitter never lets a pane reach zero: the stage and the timeline both need room
  const nudge = useCallback((which: 'left' | 'right' | 'timeline', d: number) => {
    setPanes((p) => {
      if (Number.isNaN(d)) return { ...DEFAULT_PANES }
      if (which === 'left') return { ...p, left: clamp(p.left + d, LEFT_MIN, LEFT_MAX) }
      if (which === 'right') return { ...p, right: clamp(p.right + d, RIGHT_MIN, RIGHT_MAX) }
      const maxH = Math.round(window.innerHeight * 0.72)
      return { ...p, timeline: clamp(p.timeline + d, TIMELINE_MIN, Math.max(TIMELINE_MIN + 40, maxH)) }
    })
  }, [])

  return (
    <div ref={shellRef} className="flex h-full flex-col overflow-hidden bg-ink-950 text-neutral-200">
      {isMobile ? (
        <MobileEditor onSave={save} />
      ) : (
        <>
        <TopBar
          onSave={save}
          onOpenProjects={() => setShowProjects(true)}
          onExport={() => setShowExport(true)}
          onSync={() => setShowSync(true)}
          saving={saving}
          saved={saved}
        />
        <div className="flex min-h-0 flex-1">
          <aside style={{ width: panes.left }} className="shrink-0 border-r border-ink-800">
            <MediaPanel />
          </aside>
          <Splitter dir="x" label={t('layout.leftWidth')} onDrag={(d) => nudge('left', d)} />
          <main className="min-w-0 flex-1">
            <Preview />
          </main>
          <Splitter dir="x" label={t('layout.rightWidth')} onDrag={(d) => nudge('right', -d)} />
          <aside style={{ width: panes.right }} className="shrink-0 border-l border-ink-800">
            <Inspector />
          </aside>
        </div>
        <Splitter dir="y" label={t('layout.timelineHeight')} onDrag={(d) => nudge('timeline', -d)} />
        <div style={{ height: panes.timeline }} className="shrink-0 border-t border-ink-800" dir="ltr">
          <Timeline />
        </div>
        </>
      )}

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-black/70">
          <div className="rounded-xl border-2 border-dashed border-accent bg-ink-900/90 px-10 py-8 text-center">
            <div className="text-sm font-semibold text-white">{t('app.dropTitle')}</div>
            <div className="mt-1 text-[11px] text-neutral-400">{t('app.dropHint')}</div>
          </div>
        </div>
      )}

      {draft && (
        <div className="fixed inset-x-2 bottom-2 z-50 flex items-center gap-2 rounded-lg border border-accent/60 bg-ink-850 px-3 py-2 shadow-xl sm:inset-x-auto sm:right-3 sm:w-[420px]">
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-medium text-white">{t('app.recoverTitle')}</div>
            <div className="truncate text-[10px] text-neutral-400">{t('app.recoverBody', { name: draft.project.name })}</div>
          </div>
          <button
            className="shrink-0 rounded bg-accent px-2 py-1 text-[11px] font-medium text-black"
            onClick={() => {
              const st = useEditor.getState()
              st.setProject(draft.project, draft.assets)
              void discardDraft()
              setDraft(null)
            }}
          >
            {t('app.recover')}
          </button>
          <button
            className="shrink-0 rounded border border-ink-600 px-2 py-1 text-[11px] text-neutral-300"
            onClick={() => {
              void discardDraft()
              setDraft(null)
            }}
          >
            {t('app.discard')}
          </button>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-ink-700 bg-ink-850 px-3 py-2 text-[12px] text-neutral-200 shadow-xl">
          {toast}
        </div>
      )}

      {showExport && <ExportDialog onClose={() => setShowExport(false)} />}
      {showProjects && <ProjectsDialog onClose={() => setShowProjects(false)} />}
      {showSync && <SyncDialog onClose={() => setShowSync(false)} />}
    </div>
  )
}
