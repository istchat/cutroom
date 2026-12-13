import React, { useEffect, useRef, useState } from 'react'
import { X, Search, Download, Maximize2, Play, Pause, Undo2, Redo2, Plus, Globe } from 'lucide-react'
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
import type { Clip } from '../../types'
import { MixerStrips } from '../MixerDialog'
import {
  VolumePanel, SpeedPanel, OpacityPanel, TransformPanel, AdjustPanel, FiltersPanel,
  AnimationsPanel, TransitionsPanel, EffectsPanel, ReframeToolPanel, StabilizeToolPanel, BeatsPanel,
  ScopesPanel,
} from './panels'
import LookPanel from './panelsProjectLook'
import VoiceFxPanel from './panelsVoice'
import VelocityPanel from './panelsVelocity'
import CurveEditor from '../inspector/CurveEditor'
import { CropPanel, LightPanel, MotionBlurPanel, RetouchPanel, QualityPanel, MaskPanel } from './panelsLook'
import { ReplacePanel, SoundFxPanel, CameraMovePanel, TranslatorPanel } from './panelsSource'
import { WheelsPanel } from './panelsColor'
import { KeyframesPanel } from './panelsKeyframes'
import { ChromaPanel } from './panelsChroma'
import { TextPanel } from './panelsText'
import CanvasPanel from './panelsCanvas'
import { useEditor, projectDuration, activeClipOnTrack } from '../../store'
import { ASPECTS, type AspectKey } from '../../types'
import { useT, useLang } from '../../i18n'
import { formatTime } from '../../lib/media'

/**
 * Phone editor: a preview card with its own controls on top, the timeline under
 * it, and one scrolling tool row at the bottom. A tool opens its own sheet and
 * nothing else moves, which is the whole point of the reference screenshots.
 */

/** Which clip a clip tool is editing, said plainly. A selection the user made
    on purpose is never replaced here; when the playhead sits somewhere else the
    strip offers the clip under it instead, so the choice stays theirs. */
function TargetStrip({
  clip,
  playhead,
  onUsePlayhead,
  useLabel,
  overlapCount = 1,
  fromPlayhead = false,
}: {
  clip: Clip
  playhead: number
  onUsePlayhead: (() => void) | null
  useLabel?: string | null
  overlapCount?: number
  /** true when nothing was selected and the tool picked the clip under the playhead */
  fromPlayhead?: boolean
}) {
  const t = useT()
  const end = clip.start + clip.duration
  const inside = playhead >= clip.start - 0.001 && playhead <= end + 0.001
  return (
    <div
      data-editing-clip={clip.id}
      data-playhead={playhead.toFixed(3)}
      data-inside={inside ? '1' : '0'}
      data-overlap={overlapCount}
      className="flex items-center gap-2 border-b border-ink-800 bg-ink-850 px-3 py-1.5"
    >
      <span className="min-w-0 flex-1 truncate text-[11px] text-neutral-400">
        {t('mt.editing')} <span className="text-neutral-200">{clip.name}</span>{' '}
        <span dir="ltr" className="tabular-nums text-neutral-500">
          {fmtTime(clip.start)}–{fmtTime(end)}
        </span>
        {fromPlayhead && <span className="text-[10px] text-accent/90">{' · '}{t('mt.underPlayhead')}</span>}
      </span>
      {overlapCount > 1 && (
        <span className="shrink-0 rounded-full bg-ink-800 px-2 py-0.5 text-[10px] text-neutral-300">
          {t('mt.overlapN', { n: overlapCount })}
        </span>
      )}
      {onUsePlayhead && (
        <button onClick={onUsePlayhead} className="shrink-0 rounded-full border border-accent/60 px-2 py-1 text-[10px] font-semibold text-accent active:bg-accent/10">
          {useLabel || t('mt.usePlayhead')}
        </button>
      )}
    </div>
  )
}

function fmtTime(s: number) {
  const m = Math.floor(s / 60)
  const sec = s - m * 60
  return `${m}:${sec < 10 ? '0' : ''}${sec.toFixed(1)}`
}

export default function MobileEditor({ onSave }: { onSave: () => void }) {
  const t = useT()
  const toggleLang = useLang((s) => s.toggle)
  const lang = useLang((s) => s.lang)
  const project = useEditor((s) => s.project)
  const assets = useEditor((s) => s.assets)
  const time = useEditor((s) => s.time)
  const playing = useEditor((s) => s.playing)
  const setPlaying = useEditor((s) => s.setPlaying)
  const setTime = useEditor((s) => s.setTime)
  const selectedId = useEditor((s) => s.selectedId)
  const setSelected = useEditor((s) => s.setSelected)
  const selectedIds = useEditor((s) => s.selectedIds)
  const undo = useEditor((s) => s.undo)
  const redo = useEditor((s) => s.redo)
  const past = useEditor((s) => s.past.length)
  const future = useEditor((s) => s.future.length)
  const addText = useEditor((s) => s.addText)
  const addAdjustment = useEditor((s) => s.addAdjustment)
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
  // a tool opened from the timeline must survive the selection change that opens it
  const pendingTool = useRef<string | null>(null)
  const [ratio, setRatio] = useState(false)
  const setAspect = useEditor((s) => s.setAspect)
  // selecting a clip brings its tool row up; clearing it goes back to the main row
  useEffect(() => {
    setRow((current) => {
      if (selectedId && current === 'main') return 'clip'
      // the clip rows only make sense with a clip: losing the selection walks
      // all the way back instead of leaving a row of tools that do nothing
      if (!selectedId && (current === 'clip' || current === 'edit' || current === 'adjust')) return 'main'
      return current
    })
    if (pendingTool.current) {
      setTool(pendingTool.current)
      pendingTool.current = null
    } else {
      setTool(null)
    }
  }, [selectedId])

  const clip = project.clips.find((c) => c.id === selectedId) || null
  // with nothing selected a tool still has something to work on: the clip under
  // the playhead, which is what the user is looking at
  const underStack = (() => {
    const found: typeof project.clips = []
    for (const track of [...project.tracks].reverse()) {
      if (track.kind === 'audio' || track.hidden) continue
      const c = activeClipOnTrack(project, track.id, time)
      if (c) found.push(c)
    }
    return found
  })()
  // drawFrame paints the reversed track order in sequence, so the clip the eye
  // sees on top is the last one it reaches, not the first
  const underPlayhead = underStack.length ? underStack[underStack.length - 1] : null
  // beat detection works on the audio clip under the playhead, which the picture
  // stack above deliberately skips
  const audioUnder = (() => {
    for (const track of project.tracks) {
      if (track.kind !== 'audio' || track.hidden) continue
      const c = activeClipOnTrack(project, track.id, time)
      if (c) return c
    }
    return null
  })()
  const beatsClip = clip && clip.type === 'audio' ? clip : audioUnder
  // the voice changer is an audio tool too, so it follows the same rule as beats
  const voiceClip = clip && (clip.type === 'audio' || clip.type === 'video') ? clip : audioUnder
  const topUnder = underPlayhead
  const target = clip || underPlayhead
  const asset = target?.assetId ? assets[target.assetId] : undefined
  const dur = projectDuration(project)

  function pick(id: string) {
    setTool(id)
    if (id === 'edit' || id === 'toEdit') { setRow('edit'); setTool(null); return }
    if (id === 'toAdjust') { setRow('adjust'); setTool(null); return }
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
    // an adjustment layer is a clip, not a sheet: it lands on the timeline and is selected,
    // so the clip row is where the user grades it, same as the desktop Adjustment button
    if (id === 'adjustLayer') { addAdjustment(time); setTool(null); return }
    if (id === 'reverse') { if (clip) updateClip(clip.id, { reverse: !clip.reverse }); setTool(null); return }
    if (id === 'sounds') { setSheet('sounds'); setTool(null); return }
    if (id === 'record') { setDialog('record'); setTool(null); return }
    if (id === 'animations' || id === 'transitions' || id === 'clipEffects' || id === 'volume' || id === 'transform' || id === 'adjust' ||
        id === 'filters' || id === 'opacity' || id === 'speed' || id === 'reframe' || id === 'stabilize' ||
        id === 'enhanceVoice' || id === 'crop' || id === 'light' || id === 'motionBlur' || id === 'retouch' ||
        id === 'quality' || id === 'replace' || id === 'soundFx' || id === 'cameraTrack' || id === 'translator' ||
        id === 'canvas' || id === 'beats' || id === 'scopes' || id === 'mixer') {
      // these all open a sheet; nothing else to do here
      return
    }
  }

  function panelFor(id: string) {
    // beats works on the audio clip under the playhead, which the picture stack skips, so it
    // must not be gated on a picture clip being there
    if (!target && !['quality', 'soundFx', 'translator', 'canvas', 'beats', 'look', 'voiceFx', 'scopes', 'mixer'].includes(id)) {
      return <div className="px-3 py-6 text-[12px] text-neutral-400">{t('mt.selectClip')}</div>
    }
    const c = target
    switch (id) {
      case 'volume':
      case 'enhanceVoice':
        return c ? <VolumePanel clip={c} /> : null
      case 'speed':
        return c ? <SpeedPanel clip={c} /> : null
      case 'opacity':
        return c ? <OpacityPanel clip={c} /> : null
      case 'transform':
        return c ? <TransformPanel clip={c} /> : null
      case 'adjust':
        return c ? <AdjustPanel clip={c} /> : null
      case 'filters':
        return c ? <FiltersPanel clip={c} asset={asset} /> : null
      case 'animations':
        return c ? <AnimationsPanel clip={c} asset={asset} /> : null
      case 'transitions':
        return c ? <TransitionsPanel clip={c} asset={asset} /> : null
      case 'clipEffects':
      case 'effects':
        return c ? <EffectsPanel clip={c} asset={asset} /> : null
      case 'reframe':
        return c ? <ReframeToolPanel clip={c} asset={asset} /> : null
      case 'stabilize':
        return c ? <StabilizeToolPanel clip={c} asset={asset} /> : null
      case 'mask':
        return c ? <MaskPanel clip={c} asset={asset} /> : null
      case 'crop':
        return c ? <CropPanel clip={c} asset={asset} /> : null
      case 'light':
        return c ? <LightPanel clip={c} /> : null
      case 'wheels':
        return c ? <WheelsPanel clip={c} /> : null
      case 'keyframes':
        return c ? <KeyframesPanel clip={c} /> : null
      case 'chroma':
        return c ? <ChromaPanel clip={c} /> : null
      case 'textStyle':
        return c ? <TextPanel clip={c} /> : null
      case 'motionBlur':
        return c ? <MotionBlurPanel clip={c} /> : null
      case 'retouch':
        return c ? <RetouchPanel clip={c} /> : null
      case 'beats':
        return beatsClip ? (
          <BeatsPanel clip={beatsClip} asset={assets[beatsClip.assetId || '']} />
        ) : (
          <div className="px-3 py-6 text-[12px] text-neutral-400">{t('mt.selectAudio')}</div>
        )
      case 'look':
        return <LookPanel />
      case 'curves':
        return c ? <div className="px-3 pb-3"><CurveEditor clip={c} compact /></div> : null
      case 'velocity':
        return c ? <VelocityPanel clip={c} /> : null
      case 'voiceFx':
        return voiceClip ? <VoiceFxPanel clip={voiceClip} /> : null
      case 'scopes':
        return <ScopesPanel />
      case 'mixer':
        return <MixerStrips compact />
      case 'canvas':
        return <CanvasPanel />
      case 'quality':
        return <QualityPanel />
      case 'replace':
        return c ? <ReplacePanel clip={c} /> : null
      case 'soundFx':
        return <SoundFxPanel />
      case 'cameraTrack':
        return c ? <CameraMovePanel clip={c} asset={asset} /> : null
      case 'translator':
        return <TranslatorPanel />
      default:
        return null
    }
  }

  const openTool = tool ? toolsForRow(row).find((x) => x.id === tool) || null : null
  // the clip a tool will actually act on: beats and the voice changer follow the
  // audio clip under the playhead, everything else follows the selection first
  const actingClip = (id: string) => (id === 'beats' ? beatsClip : id === 'voiceFx' ? voiceClip : target)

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
          <button
            onClick={toggleLang}
            className="flex items-center gap-1 rounded-full bg-ink-800 px-2 py-1.5 text-[10px] font-semibold text-neutral-300 active:bg-ink-700"
            aria-label={t('top.language')}
          >
            <Globe size={13} />
            {lang === 'en' ? 'AR' : 'EN'}
          </button>
          <div className="relative">
            <button
              onClick={() => setRatio((v) => !v)}
              dir="ltr"
              aria-label={t('mt.aspect')}
              className="rounded-full bg-ink-800 px-3 py-1.5 text-[11px] text-neutral-200 active:bg-ink-700"
            >
              {ASPECTS[project.aspect].w}×{ASPECTS[project.aspect].h}
            </button>
            {ratio && (
              <>
                <div className="fixed inset-0 z-40" onPointerDown={() => setRatio(false)} />
                <div className="absolute end-0 top-full z-50 mt-1 w-36 overflow-hidden rounded-lg border border-ink-700 bg-ink-900 shadow-2xl">
                  {(Object.keys(ASPECTS) as AspectKey[]).map((key) => (
                    <button
                      key={key}
                      onClick={() => {
                        setAspect(key)
                        setRatio(false)
                      }}
                      className={`flex w-full items-center justify-between px-3 py-2 text-[12px] ${
                        project.aspect === key ? 'text-accent' : 'text-neutral-300'
                      } active:bg-ink-800`}
                    >
                      <span dir="ltr">{key}</span>
                      <span dir="ltr" className="text-[10px] text-neutral-500">
                        {ASPECTS[key].w}×{ASPECTS[key].h}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <button onClick={() => setDialog('export')} className="flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-[12px] font-semibold text-black active:bg-accent-400">
            <Download size={14} /> {t('top.export')}
          </button>
        </div>
      </header>

      {/* the card is the frame: it fills the space between the top bar and the
          transport row, and the picture is centred inside it, so a 16:9 video in a
          tall card letterboxes inside the border instead of leaving page below it */}
      <div className={full ? 'fixed inset-0 z-50 flex flex-col bg-black' : 'relative mx-2 flex min-h-0 flex-1'}>
        <div className="relative flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-xl border-2 border-accent/70 bg-black">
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
        <button onClick={() => setFull((v) => !v)} className="rounded p-2 text-neutral-300 active:bg-ink-800" aria-label={t('mt.fullScreen')}>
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

      {/* timeline: hugs its tracks, so two tracks leave no dead band above the add rows */}
      <div className="shrink-0 overflow-hidden" dir="ltr">
        <Timeline
          compact
          bare
          sheetOpen={!!tool || !!sheet}
          onOpenTransition={(id) => {
            if (id === selectedId) setTool('transitions')
            else {
              pendingTool.current = 'transitions'
              setSelected(id)
            }
          }}
          onAddMedia={() => setSheet('media')}
        />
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
        onBack={() => {
          setTool(null)
          if (row === 'clip') { setSelected(null); setRow('main'); return }
          setRow(selectedId ? 'clip' : 'main')
        }}
        canBack={row !== 'main'}
      />

      {openTool && (
        <ToolSheet title={t(openTool.labelKey as any)} onClose={() => setTool(null)} tall={['filters', 'adjust', 'replace', 'soundFx', 'cameraTrack', 'translator', 'animations', 'transitions', 'clipEffects', 'effects', 'canvas'].includes(openTool.id)}>
          {actingClip(openTool.id) && !['quality', 'soundFx', 'translator', 'canvas'].includes(openTool.id) && (
            <TargetStrip
              clip={actingClip(openTool.id)!}
              fromPlayhead={(() => {
                const acting = actingClip(openTool.id)
                return !!acting && acting.id !== clip?.id
              })()}
              playhead={time}
              overlapCount={underStack.length}
              useLabel={topUnder ? t('mt.useNamed', { name: topUnder.name }) : null}
              onUsePlayhead={topUnder && topUnder.id !== target?.id ? () => {
                // switching the target must not close the tool the user is in
                pendingTool.current = openTool.id
                setSelected(topUnder.id)
              } : null}
            />
          )}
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
