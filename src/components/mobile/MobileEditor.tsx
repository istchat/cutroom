import React, { useEffect, useState } from 'react'
import { X, Search, Download, Maximize2, Play, Pause, Undo2, Redo2, Plus } from 'lucide-react'
import Preview from '../Preview'
import Timeline from '../Timeline'
import MediaPanel from '../MediaPanel'
import ExportDialog from '../ExportDialog'
import CaptionsDialog from '../CaptionsDialog'
import VoiceOverDialog from '../VoiceOverDialog'
import ProjectsDialog from '../ProjectsDialog'
import MusicStockPanel from '../stock/MusicStockPanel'
import ToolDock from './ToolDock'
import ToolSheet from './ToolSheet'
import { toolsForRow, type ToolRow } from './tools'
import {
  VolumePanel, SpeedPanel, OpacityPanel, TransformPanel, AdjustPanel, FiltersPanel,
  AnimationsPanel, EffectsPanel, ReframeToolPanel, StabilizeToolPanel,
} from './panels'
import { useEditor, projectDuration } from '../../store'
import { useT } from '../../i18n'
import { formatTime } from '../../lib/media'

/**
 * Phone editor: a preview card with its own controls on top, the timeline under
 * it, and one scrolling tool row at the bottom. A tool opens its own sheet and
 * nothing else moves, which is the whole point of the reference screenshots.
 */
export default function MobileEditor({ onSave }: { onSave: () => void }) {
  const t = useT()
  const project = useEditor((s) => s.project)
  const assets = useEditor((s) => s.assets)
  const time = useEditor((s) => s.time)
  const playing = useEditor((s) => s.playing)
  const setPlaying = useEditor((s) => s.setPlaying)
  const setTime = useEditor((s) => s.setTime)
  const selectedId = useEditor((s) => s.selectedId)
  const selectedIds = useEditor((s) => s.selectedIds)
  const undo = useEditor((s) => s.undo)
  const redo = useEditor((s) => s.redo)
  const past = useEditor((s) => s.past.length)
  const future = useEditor((s) => s.future.length)
  const addText = useEditor((s) => s.addText)
  const splitAt = useEditor((s) => s.splitAt)
  const deleteClips = useEditor((s) => s.deleteClips)
  const duplicateClip = useEditor((s) => s.duplicateClip)
  const detachAudio = useEditor((s) => s.detachAudio)
  const freezeFrame = useEditor((s) => s.freezeFrame)
  const updateClip = useEditor((s) => s.updateClip)

  const [row, setRow] = useState<ToolRow>('main')
  const [tool, setTool] = useState<string | null>(null)
  const [sheet, setSheet] = useState<'media' | 'sounds' | null>(null)
  const [dialog, setDialog] = useState<'export' | 'captions' | 'record' | 'projects' | null>(null)
  const [full, setFull] = useState(false)

  // selecting a clip brings its tool row up; clearing it goes back to the main row
  useEffect(() => {
    setRow((current) => {
      if (selectedId && current === 'main') return 'clip'
      if (!selectedId && current === 'clip') return 'main'
      return current
    })
    setTool(null)
  }, [selectedId])

  const clip = project.clips.find((c) => c.id === selectedId) || null
  const asset = clip?.assetId ? assets[clip.assetId] : undefined
  const dur = projectDuration(project)

  function pick(id: string) {
    setTool(id)
    if (id === 'edit') { setRow('edit'); setTool(null); return }
    if (id === 'audio') { setRow('audio'); setTool(null); return }
    if (id === 'text') { addText(time); setTool(null); return }
    if (id === 'overlay') { setSheet('media'); setTool(null); return }
    if (id === 'captions') { setDialog('captions'); setTool(null); return }
    if (id === 'split') { splitAt(time); setTool(null); return }
    if (id === 'delete') { deleteClips(selectedIds.length ? selectedIds : selectedId ? [selectedId] : []); setTool(null); return }
    if (id === 'duplicate') { if (clip) duplicateClip(clip.id); setTool(null); return }
    if (id === 'unlink') { if (clip) detachAudio(clip.id); setTool(null); return }
    if (id === 'extractAudio') { if (clip) detachAudio(clip.id); setTool(null); return }
    if (id === 'freeze') { void freezeFrame(time); setTool(null); return }
    if (id === 'reverse') { if (clip) updateClip(clip.id, { reverse: !clip.reverse }); setTool(null); return }
    if (id === 'sounds') { setSheet('sounds'); setTool(null); return }
    if (id === 'record') { setDialog('record'); setTool(null); return }
    if (id === 'animations' || id === 'clipEffects' || id === 'volume' || id === 'transform' || id === 'adjust' ||
        id === 'filters' || id === 'opacity' || id === 'speed' || id === 'reframe' || id === 'stabilize' ||
        id === 'enhanceVoice') {
      // these all open a sheet; nothing else to do here
      return
    }
  }

  function panelFor(id: string) {
    if (!clip && !['filters', 'adjust'].includes(id)) return <div className="px-3 py-6 text-[12px] text-neutral-400">{t('mt.selectClip')}</div>
    switch (id) {
      case 'volume':
      case 'enhanceVoice':
        return clip ? <VolumePanel clip={clip} /> : null
      case 'speed':
        return clip ? <SpeedPanel clip={clip} /> : null
      case 'opacity':
        return clip ? <OpacityPanel clip={clip} /> : null
      case 'transform':
        return clip ? <TransformPanel clip={clip} /> : null
      case 'adjust':
        return clip ? <AdjustPanel clip={clip} /> : null
      case 'filters':
        return clip ? <FiltersPanel clip={clip} asset={asset} /> : null
      case 'animations':
        return clip ? <AnimationsPanel clip={clip} /> : null
      case 'clipEffects':
      case 'effects':
        return clip ? <EffectsPanel clip={clip} /> : null
      case 'reframe':
        return clip ? <ReframeToolPanel clip={clip} asset={asset} /> : null
      case 'stabilize':
        return clip ? <StabilizeToolPanel clip={clip} asset={asset} /> : null
      default:
        return null
    }
  }

  const openTool = tool ? toolsForRow(row).find((x) => x.id === tool) || null : null

  return (
    <div className="flex h-full flex-col overflow-hidden bg-ink-950">
      {/* top bar */}
      <header className="flex h-12 shrink-0 items-center gap-2 px-2">
        <button onClick={() => setDialog('projects')} className="rounded p-2 text-neutral-300 active:bg-ink-800" aria-label={t('mt.close')}>
          <X size={20} />
        </button>
        <button onClick={() => setSheet('media')} className="rounded p-2 text-neutral-300 active:bg-ink-800" aria-label={t('mt.search')}>
          <Search size={19} />
        </button>
        <div className="ms-auto flex items-center gap-2">
          <button onClick={() => setDialog('export')} dir="ltr" className="rounded-full bg-ink-800 px-3 py-1.5 text-[11px] text-neutral-200">
            {project.aspect === '9:16' ? '1080×1920' : '1920×1080'}
          </button>
          <button onClick={() => setDialog('export')} className="flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-[12px] font-semibold text-black active:bg-accent-400">
            <Download size={14} /> {t('top.export')}
          </button>
        </div>
      </header>

      {/* preview card */}
      <div className={full ? 'fixed inset-0 z-50 flex flex-col bg-black' : 'relative mx-2 min-h-0 flex-none'}>
        <div className={`relative min-h-0 overflow-hidden rounded-xl border-2 border-accent/70 bg-black ${full ? 'flex-1' : 'h-[38vh]'}`}>
          <Preview compact bare />
          {full && (
            <button onClick={() => setFull(false)} className="absolute end-2 top-2 rounded-full bg-black/70 p-2 text-white" aria-label={t('mt.back')}>
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* transport */}
      <div className="flex h-11 shrink-0 items-center px-3">
        <button onClick={() => setFull((v) => !v)} className="rounded p-2 text-neutral-300 active:bg-ink-800" aria-label={t('mt.transform')}>
          <Maximize2 size={17} />
        </button>
        <button
          onClick={() => setPlaying(!playing)}
          className="mx-auto rounded-full p-2 text-white active:bg-ink-800"
          aria-label={playing ? 'pause' : 'play'}
        >
          {playing ? <Pause size={22} /> : <Play size={22} />}
        </button>
        <div className="flex items-center gap-1">
          <button onClick={undo} disabled={!past} className="rounded p-2 text-neutral-300 disabled:opacity-30 active:bg-ink-800" aria-label="undo">
            <Undo2 size={17} className="rtl:scale-x-[-1]" />
          </button>
          <button onClick={redo} disabled={!future} className="rounded p-2 text-neutral-300 disabled:opacity-30 active:bg-ink-800" aria-label="redo">
            <Redo2 size={17} className="rtl:scale-x-[-1]" />
          </button>
        </div>
      </div>

      {/* timecode */}
      <div className="flex shrink-0 items-center gap-2 px-3 pb-1 text-[11px] text-neutral-400">
        <span dir="ltr" className="tabular-nums text-neutral-200">
          {formatTime(time)} / {formatTime(dur)}
        </span>
        <input
          type="range"
          min={0}
          max={Math.max(0.1, dur)}
          step={0.01}
          value={time}
          onChange={(e) => setTime(Number(e.target.value))}
          className="h-1 min-w-0 flex-1 accent-accent"
          aria-label="seek"
        />
      </div>

      {/* timeline */}
      <div className="min-h-0 flex-1 overflow-hidden" dir="ltr">
        <Timeline compact bare />
      </div>

      {/* inline add rows */}
      <div className="flex shrink-0 items-center gap-2 px-3 py-1.5">
        <button onClick={() => { setRow('audio'); setTool(null) }} className="flex items-center gap-1 rounded-full bg-ink-800 px-3 py-1 text-[11px] text-neutral-300 active:bg-ink-700">
          <Plus size={12} /> {t('mt.addAudio')}
        </button>
        <button onClick={() => addText(time)} className="flex items-center gap-1 rounded-full bg-ink-800 px-3 py-1 text-[11px] text-neutral-300 active:bg-ink-700">
          <Plus size={12} /> {t('mt.addText')}
        </button>
      </div>

      <ToolDock
        row={row}
        active={tool}
        onPick={pick}
        onBack={() => { setRow('main'); setTool(null) }}
        canBack={row !== 'main'}
      />

      {openTool && (
        <ToolSheet title={t(openTool.labelKey as any)} onClose={() => setTool(null)} tall={openTool.id === 'filters' || openTool.id === 'adjust'}>
          {panelFor(openTool.id)}
        </ToolSheet>
      )}

      {sheet === 'media' && (
        <ToolSheet title={t('media.media')} onClose={() => setSheet(null)} tall>
          <MediaPanel />
        </ToolSheet>
      )}
      {sheet === 'sounds' && (
        <ToolSheet title={t('mt.sounds')} onClose={() => setSheet(null)} tall>
          <MusicStockPanel />
        </ToolSheet>
      )}

      {dialog === 'export' && <ExportDialog onClose={() => setDialog(null)} />}
      {dialog === 'captions' && <CaptionsDialog onClose={() => setDialog(null)} />}
      {dialog === 'record' && <VoiceOverDialog onClose={() => setDialog(null)} onAdded={(start) => setTime(start)} />}
      {dialog === 'projects' && (
        <ProjectsDialog
          onClose={() => {
            setDialog(null)
            onSave()
          }}
        />
      )}
    </div>
  )
}
