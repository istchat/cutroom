import React, { useCallback, useEffect, useRef, useState } from 'react'
import TopBar from './TopBar'
import MediaPanel from './MediaPanel'
import Preview from './Preview'
import Timeline from './Timeline'
import Inspector from './Inspector'
import ExportDialog from './ExportDialog'
import ProjectsDialog from './ProjectsDialog'
import SyncDialog from './SyncDialog'
import MobileShell from './layout/MobileShell'
import { useIsMobile } from './layout/useBreakpoint'
import { projectDuration, useEditor } from '../store'
import { probeFilesDetailed } from '../lib/media'
import { saveProject } from '../lib/db'
import { seedStarterPhoto } from '../lib/starter'
import { useT, useLang, isRTL, format } from '../i18n'

export default function App() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const addAssets = useEditor((s) => s.addAssets)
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

  // ?measure=effects reports how far each clip effect moves the frame
  useEffect(() => {
    if (!window.location.search.includes('measure=effects')) return
    void (async () => {
      const { measureEffects } = await import('../lib/effectMeasure')
      const report = await measureEffects()
      ;(window as unknown as Record<string, unknown>).__effectReport = report
      // eslint-disable-next-line no-console
      console.log('EFFECT_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=voiceover proves a recorded take reaches the audio track and the export mix
  useEffect(() => {
    if (!window.location.search.includes('measure=voiceover')) return
    void (async () => {
      const { measureVoiceOver } = await import('../lib/voiceMeasure')
      const report = await measureVoiceOver()
      ;(window as unknown as Record<string, unknown>).__voiceReport = report
      // eslint-disable-next-line no-console
      console.log('VOICE_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=ducking proves music drops under a voice clip, and only there
  useEffect(() => {
    if (!window.location.search.includes('measure=ducking')) return
    void (async () => {
      const { measureDucking } = await import('../lib/voiceMeasure')
      const report = await measureDucking()
      ;(window as unknown as Record<string, unknown>).__duckReport = report
      // eslint-disable-next-line no-console
      console.log('DUCK_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=freeze proves a frozen clip is the exact frame it was taken from
  useEffect(() => {
    if (!window.location.search.includes('measure=freeze')) return
    void (async () => {
      const { measureFreeze } = await import('../lib/freezeMeasure')
      const report = await measureFreeze()
      ;(window as unknown as Record<string, unknown>).__freezeReport = report
      // eslint-disable-next-line no-console
      console.log('FREEZE_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=hsl proves the HSL shader shifts the colour it claims and costs what it costs at 4K
  useEffect(() => {
    if (!window.location.search.includes('measure=hsl')) return
    void (async () => {
      const { runHslMeasure } = await import('../lib/hslMeasure')
      const report = await runHslMeasure()
      // eslint-disable-next-line no-console
      console.log('HSL_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=adjustment proves an adjustment layer grades the picture beneath it
  useEffect(() => {
    if (!window.location.search.includes('measure=adjustment')) return
    void (async () => {
      const { measureAdjustment } = await import('../lib/adjustmentMeasure')
      const report = await measureAdjustment()
      ;(window as unknown as Record<string, unknown>).__adjustReport = report
      // eslint-disable-next-line no-console
      console.log('ADJUST_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=easing proves each keyframe ease produces a different motion curve
  useEffect(() => {
    if (!window.location.search.includes('measure=easing')) return
    void (async () => {
      const { measureEasing } = await import('../lib/easeMeasure')
      const report = await measureEasing()
      ;(window as unknown as Record<string, unknown>).__easeReport = report
      // eslint-disable-next-line no-console
      console.log('EASE_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=wheels reports the cost per frame and what each wheel actually moves
  useEffect(() => {
    if (!window.location.search.includes('measure=wheels')) return
    void (async () => {
      const { measureWheels } = await import('../lib/wheelMeasure')
      const report = await measureWheels()
      ;(window as unknown as Record<string, unknown>).__wheelReport = report
      // eslint-disable-next-line no-console
      console.log('WHEEL_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=autocaptions runs a real Arabic clip through the transcription path
  useEffect(() => {
    if (!window.location.search.includes('measure=autocaptions')) return
    void (async () => {
      const { measureAutoCaptions } = await import('../lib/autoCaptionMeasure')
      const report = await measureAutoCaptions()
      ;(window as unknown as Record<string, unknown>).__autoCaptionReport = report
      // eslint-disable-next-line no-console
      console.log('AUTOCAPTION_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=pitch proves keep-pitch holds the tone while the clip speeds up
  useEffect(() => {
    if (!window.location.search.includes('measure=pitch')) return
    void (async () => {
      const { measurePitch } = await import('../lib/pitchMeasure')
      const report = await measurePitch()
      ;(window as unknown as Record<string, unknown>).__pitchReport = report
      // eslint-disable-next-line no-console
      console.log('PITCH_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=audioexport checks the WAV export really contains the mix
  useEffect(() => {
    if (!window.location.search.includes('measure=audioexport')) return
    void (async () => {
      const { measureAudioExport } = await import('../lib/audioExportMeasure')
      const report = await measureAudioExport()
      ;(window as unknown as Record<string, unknown>).__audioExportReport = report
      // eslint-disable-next-line no-console
      console.log('AUDIOEXPORT_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=stabilize checks the motion estimator and how much shake the plan removes
  useEffect(() => {
    if (!window.location.search.includes('measure=stabilize')) return
    void (async () => {
      const { measureStabilize } = await import('../lib/stabilizeMeasure')
      const report = await measureStabilize()
      ;(window as unknown as Record<string, unknown>).__stabilizeReport = report
      // eslint-disable-next-line no-console
      console.log('STABILIZE_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=reframe checks the tracker finds a known subject and the plan keeps the frame covered
  useEffect(() => {
    if (!window.location.search.includes('measure=reframe')) return
    void (async () => {
      const { measureReframe } = await import('../lib/reframeMeasure')
      const report = await measureReframe()
      ;(window as unknown as Record<string, unknown>).__reframeReport = report
      // eslint-disable-next-line no-console
      console.log('REFRAME_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=voicefx checks noise reduction lowers the floor without eating the words
  useEffect(() => {
    if (!window.location.search.includes('measure=voicefx')) return
    void (async () => {
      const { measureVoiceFx } = await import('../lib/voiceFxMeasure')
      const report = await measureVoiceFx()
      ;(window as unknown as Record<string, unknown>).__voiceFxReport = report
      // eslint-disable-next-line no-console
      console.log('VOICEFX_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=beats checks beat detection against a click track of known tempo
  useEffect(() => {
    if (!window.location.search.includes('measure=beats')) return
    void (async () => {
      const { measureBeats } = await import('../lib/beatMeasure')
      const report = await measureBeats()
      ;(window as unknown as Record<string, unknown>).__beatReport = report
      // eslint-disable-next-line no-console
      console.log('BEAT_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=templates checks Arabic fits in every template and that they differ
  useEffect(() => {
    if (!window.location.search.includes('measure=templates')) return
    void (async () => {
      const { measureTemplates } = await import('../lib/templateMeasure')
      const report = await measureTemplates()
      ;(window as unknown as Record<string, unknown>).__templateReport = report
      // eslint-disable-next-line no-console
      console.log('TEMPLATE_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=shapes checks every shape sticker draws and they are all different
  useEffect(() => {
    if (!window.location.search.includes('measure=shapes')) return
    void (async () => {
      const { measureShapes } = await import('../lib/shapeMeasure')
      const report = await measureShapes()
      ;(window as unknown as Record<string, unknown>).__shapeReport = report
      // eslint-disable-next-line no-console
      console.log('SHAPE_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=gifplay checks an animated GIF decodes to frames and renders by clip time
  useEffect(() => {
    if (!window.location.search.includes('measure=gifplay')) return
    void (async () => {
      const { measureGif } = await import('../lib/gifMeasure')
      const report = await measureGif()
      ;(window as unknown as Record<string, unknown>).__gifReport = report
      // eslint-disable-next-line no-console
      console.log('GIF_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=gifexport writes a GIF and decodes it back to check it is valid
  useEffect(() => {
    if (!window.location.search.includes('measure=gifexport')) return
    void (async () => {
      const { measureGifExport } = await import('../lib/gifExportMeasure')
      const report = await measureGifExport()
      ;(window as unknown as Record<string, unknown>).__gifExportReport = report
      // eslint-disable-next-line no-console
      console.log('GIFEXPORT_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=chroma checks the key removes the screen, keeps the subject and cleans spill
  useEffect(() => {
    if (!window.location.search.includes('measure=chroma')) return
    void (async () => {
      const { measureChroma } = await import('../lib/chromaMeasure')
      const report = await measureChroma()
      ;(window as unknown as Record<string, unknown>).__chromaReport = report
      // eslint-disable-next-line no-console
      console.log('CHROMA_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=masks reports how much of the frame each mask shape actually covers
  useEffect(() => {
    if (!window.location.search.includes('measure=masks')) return
    void (async () => {
      const { measureMasks } = await import('../lib/maskMeasure')
      const report = await measureMasks()
      ;(window as unknown as Record<string, unknown>).__maskReport = report
      // eslint-disable-next-line no-console
      console.log('MASK_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=animations runs the element animation distinctness check
  useEffect(() => {
    if (!window.location.search.includes('measure=animations')) return
    void (async () => {
      const { measureAnimations } = await import('../lib/animationMeasure')
      const report = await measureAnimations()
      ;(window as unknown as Record<string, unknown>).__animationReport = report
      // eslint-disable-next-line no-console
      console.log('ANIMATION_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=transitions runs the transition library's distinctness check
  useEffect(() => {
    if (!window.location.search.includes('measure=transitions')) return
    void (async () => {
      const { measureTransitions } = await import('../lib/transitionMeasure')
      const report = await measureTransitions()
      ;(window as unknown as Record<string, unknown>).__transitionReport = report
      // eslint-disable-next-line no-console
      console.log('TRANSITION_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=filters runs the look library's distinctness check on this build
  useEffect(() => {
    if (!window.location.search.includes('measure=filters')) return
    void (async () => {
      const { measureFilters } = await import('../lib/filterMeasure')
      const report = await measureFilters()
      ;(window as unknown as Record<string, unknown>).__filterReport = report
      // eslint-disable-next-line no-console
      console.log('FILTER_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // a fresh install opens on a real photo, never on an empty or test-pattern canvas
  useEffect(() => {
    void seedStarterPhoto()
  }, [])

  // mark unsaved when the project changes
  useEffect(() => {
    setSaved(false)
  }, [project.updatedAt])

  // autosave every 25s when there is something on the timeline
  useEffect(() => {
    const id = window.setInterval(() => {
      const st = useEditor.getState()
      if (st.project.clips.length && st.savedAt !== st.project.updatedAt) {
        const thumb = st.project.clips.find((c) => c.assetId && st.assets[c.assetId]?.thumbnail)?.assetId
        saveProject(st.project, st.assets, thumb ? st.assets[thumb]?.thumbnail || null : null)
          .then(() => {
            useEditor.getState().markSaved()
            setSaved(true)
          })
          .catch(() => {})
      }
    }, 25000)
    return () => window.clearInterval(id)
  }, [])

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
      const res = await probeFilesDetailed(Array.from(e.dataTransfer.files))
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
  }, [addAssets, notify])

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

  return (
    <div className="flex h-full flex-col overflow-hidden bg-ink-950 text-neutral-200">
      {isMobile ? (
        <MobileShell
          onSave={save}
          onOpenProjects={() => setShowProjects(true)}
          onExport={() => setShowExport(true)}
          onSync={() => setShowSync(true)}
          saving={saving}
          saved={saved}
        />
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
          <aside className="w-[236px] shrink-0 border-r border-ink-800">
            <MediaPanel />
          </aside>
          <main className="min-w-0 flex-1">
            <Preview />
          </main>
          <aside className="w-[266px] shrink-0 border-l border-ink-800">
            <Inspector />
          </aside>
        </div>
        <div className="h-[286px] shrink-0 border-t border-ink-800" dir="ltr">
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
