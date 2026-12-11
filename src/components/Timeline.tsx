import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Scissors, Trash2, Copy, Plus, Volume2, VolumeX, Eye, EyeOff, Lock, Unlock, Magnet, Type, Sticker, Camera, Layers } from 'lucide-react'
import { useEditor, projectDuration, clipsOnTrack, type EditorState } from '../store'
import type { Clip, Track, TrackKind } from '../types'
import { Btn } from './ui'
import { formatTime } from '../lib/media'
import BeatMarkers from './timeline/BeatMarkers'
import { useT } from '../i18n'

const HEADER_W = 128
const HEADER_W_COMPACT = 88

function trackHeight(kind: TrackKind, compact = false, filled = true): number {
  if (!filled) return compact ? 32 : 32
  if (compact) {
    if (kind === 'video' || kind === 'overlay') return 48
    if (kind === 'audio') return 40
    return 34
  }
  if (kind === 'video' || kind === 'overlay') return 58
  if (kind === 'audio') return 46
  return 40
}

const TRACK_LABEL: Record<TrackKind, string> = {
  video: 'track.video',
  overlay: 'track.overlay',
  text: 'track.text',
  sticker: 'track.sticker',
  audio: 'track.audio',
}

const CLIP_STYLE: Record<string, string> = {
  video: 'bg-[#2b3341] border-[#3d4859]',
  image: 'bg-[#2b3341] border-[#3d4859]',
  audio: 'bg-[#17342a] border-[#255443]',
  text: 'bg-[#33243f] border-[#4a3460]',
  sticker: 'bg-[#3a3320] border-[#564b2c]',
}

function compatible(clipType: Clip['type'], kind: TrackKind): boolean {
  if (clipType === 'audio') return kind === 'audio'
  if (clipType === 'text') return kind === 'text'
  if (clipType === 'sticker') return kind === 'sticker'
  return kind === 'video' || kind === 'overlay'
}

interface Drag {
  mode: 'move' | 'trim-left' | 'trim-right'
  id: string
  startX: number
  startY: number
  origStart: number
  origDuration: number
  origIn: number
  speed: number
  trackId: string
  start: number
  duration: number
  moved: boolean
}

export default function Timeline({ compact = false }: { compact?: boolean }) {
  const t = useT()
  const project = useEditor((s) => s.project)
  const zoom = useEditor((s) => s.zoom)
  const selectedId = useEditor((s) => s.selectedId)
  const selectedIds = useEditor((s) => s.selectedIds)
  const setZoom = useEditor((s) => s.setZoom)
  const setSelected = useEditor((s) => s.setSelected)
  const setTime = useEditor((s) => s.setTime)
  const playing = useEditor((s) => s.playing)
  const time = useEditor((s) => s.time)
  const splitAt = useEditor((s) => s.splitAt)
  const freezeFrame = useEditor((s) => s.freezeFrame)
  const addAdjustment = useEditor((s) => s.addAdjustment)
  const deleteClips = useEditor((s) => s.deleteClips)
  const duplicateClips = useEditor((s) => s.duplicateClips)
  const moveSelection = useEditor((s) => s.moveSelection)
  const addTrack = useEditor((s) => s.addTrack)
  const updateTrack = useEditor((s) => s.updateTrack)
  const removeTrack = useEditor((s) => s.removeTrack)
  const moveClip = useEditor((s) => s.moveClip)
  const trimClip = useEditor((s) => s.trimClip)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [snapping, setSnapping] = useState(true)
  const scrollRef = useRef<HTMLDivElement>(null)
  const headerW = compact ? HEADER_W_COMPACT : HEADER_W
  const [scrollLeft, setScrollLeft] = useState(0)
  const dragRef = useRef<Drag | null>(null)
  const dur = projectDuration(project)
  const contentWidth = Math.max(900, Math.ceil((dur + 20) * zoom))

  dragRef.current = drag

  const snapTime = useCallback(
    (t: number, ignoreId: string, fromEnd = false): number => {
      if (!snapping) return t
      const st = useEditor.getState()
      const cands: number[] = [0, st.time, projectDuration(st.project)]
      st.project.clips.forEach((c) => {
        if (c.id === ignoreId) return
        cands.push(c.start, c.start + c.duration)
      })
      const thr = 7 / zoom
      let best = t
      let bestD = thr
      for (const c of cands) {
        const d = Math.abs(c - t)
        if (d < bestD) {
          bestD = d
          best = c
        }
      }
      return best
    },
    [snapping, zoom],
  )

  /** Starts a drag and wires the move/up listeners immediately, so a fast tap-drag never misses events. */
  const onClipPointerDown = (e: React.PointerEvent, clip: Clip, mode: Drag['mode']) => {
    e.stopPropagation()
    e.preventDefault()
    const additive = e.shiftKey || e.metaKey || e.ctrlKey
    const st = useEditor.getState()
    if (!additive && st.selectedIds.length > 1 && st.selectedIds.includes(clip.id)) st.setPrimary(clip.id)
    else setSelected(clip.id, additive)
    const d: Drag = {
      mode,
      id: clip.id,
      startX: e.clientX,
      startY: e.clientY,
      origStart: clip.start,
      origDuration: clip.duration,
      origIn: clip.inPoint,
      speed: clip.speed,
      trackId: clip.trackId,
      start: clip.start,
      duration: clip.duration,
      moved: false,
    }
    dragRef.current = d
    setDrag({ ...d })

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - d.startX
      const dy = ev.clientY - d.startY
      const dt = dx / zoom
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) d.moved = true
      if (d.mode === 'move') {
        let start = Math.max(0, d.origStart + dt)
        const snappedStart = snapTime(start, d.id)
        const snappedEnd = snapTime(start + d.duration, d.id)
        if (Math.abs(snappedEnd - (start + d.duration)) < Math.abs(snappedStart - start)) {
          start = Math.max(0, snappedEnd - d.duration)
        } else {
          start = snappedStart
        }
        d.start = Math.max(0, start)
        const el = document.elementFromPoint(ev.clientX, ev.clientY)
        const row = el?.closest('[data-track-id]') as HTMLElement | null
        if (row) {
          const kind = row.dataset.trackKind as TrackKind
          const current = useEditor.getState().project.clips.find((c) => c.id === d.id)
          if (current && compatible(current.type, kind)) d.trackId = row.dataset.trackId!
        }
      } else if (d.mode === 'trim-left') {
        const maxLeft = d.origDuration - 0.1
        const minLeft = -d.origIn / Math.max(0.0001, d.speed)
        let next = Math.max(minLeft, Math.min(maxLeft, dt))
        const candidate = snapTime(d.origStart + next, d.id)
        if (Math.abs(candidate - (d.origStart + next)) < 7 / zoom) next = candidate - d.origStart
        d.start = Math.max(0, d.origStart + next)
        d.duration = d.origDuration - next
      } else {
        const minDur = -d.origDuration + 0.1
        let next = Math.max(minDur, dt)
        const candidate = snapTime(d.origStart + d.origDuration + next, d.id)
        if (Math.abs(candidate - (d.origStart + d.origDuration + next)) < 7 / zoom) next = candidate - (d.origStart + d.origDuration)
        d.duration = Math.max(0.1, d.origDuration + next)
      }
      setDrag({ ...d })
    }

    const onUp = () => {
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerup', onUp)
      document.removeEventListener('pointercancel', onUp)
      setDrag(null)
      if (!d.moved) return
      if (d.mode === 'move') {
        const ids = useEditor.getState().selectedIds
        if (ids.length > 1 && ids.includes(d.id)) {
          moveSelection(ids, d.start - d.origStart, d.id, d.trackId)
        } else {
          moveClip(d.id, d.trackId, d.start)
        }
      } else {
        const delta = d.mode === 'trim-left' ? d.start - d.origStart : d.duration - d.origDuration
        if (Math.abs(delta) > 0.001) trimClip(d.id, d.mode === 'trim-left' ? 'left' : 'right', delta)
      }
    }

    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', onUp)
    document.addEventListener('pointercancel', onUp)
  }

  // follow the playhead while playing
  useEffect(() => {
    if (!playing || !scrollRef.current) return
    const el = scrollRef.current
    const x = time * zoom
    const left = el.scrollLeft
    const right = left + el.clientWidth - headerW - 40
    if (x > right) el.scrollLeft = x - el.clientWidth * 0.5
    else if (x < left) el.scrollLeft = Math.max(0, x - 100)
  }, [time, playing, zoom])

  const ruler = useMemo(() => {
    const steps = [0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600]
    const step = steps.find((s) => s * zoom >= 64) || 600
    const ticks: { t: number; label: string; major: boolean }[] = []
    const end = Math.max(dur + 20, 30)
    for (let t = 0; t <= end; t += step) {
      ticks.push({ t, label: formatTime(t, false), major: true })
    }
    return ticks
  }, [zoom, dur])

  const seekFromEvent = (clientX: number, target: HTMLElement) => {
    const rect = target.getBoundingClientRect()
    const t = Math.max(0, (clientX - rect.left) / zoom)
    setTime(t)
  }

  const selected = project.clips.find((c) => c.id === selectedId)
  const selIds = selectedIds.length ? selectedIds : selectedId ? [selectedId] : []
  const multi = selIds.length > 1

  return (
    <div className="flex h-full min-h-0 flex-col bg-ink-900">
      <div className="flex min-h-9 shrink-0 flex-wrap items-center gap-1 border-b border-ink-800 px-2 py-1">
        <Btn size="sm" onClick={() => addAdjustment(useEditor.getState().time)} title={t('tl.adjustTip')}>
          <Layers size={12} /> {t('tl.adjust')}
        </Btn>
        <Btn size="sm" onClick={() => void freezeFrame(useEditor.getState().time)} title={t('tl.freezeTip')}>
          <Camera size={12} /> {t('tl.freeze')}
        </Btn>
        <Btn size="sm" onClick={() => splitAt(useEditor.getState().time)} title={t('tl.splitTip')}>
          <Scissors size={12} /> {t('tl.split')}
        </Btn>
        <Btn size="sm" disabled={!selIds.length} onClick={() => deleteClips(selIds, false)} title={t('tl.deleteTip')}>
          <Trash2 size={12} /> {t('tl.delete')}
        </Btn>
        <Btn size="sm" disabled={!selIds.length} onClick={() => deleteClips(selIds, true)} title={t('tl.rippleTip')}>
          {t('tl.ripple')}
        </Btn>
        <Btn size="sm" disabled={!selIds.length} onClick={() => duplicateClips(selIds)} title={t('tl.duplicateTip')}>
          <Copy size={12} />
        </Btn>
        {multi && (
          <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent" dir="ltr">
            {selIds.length} ×
          </span>
        )}
        <div className="h-4 w-px bg-ink-800" />
        <Btn size="sm" onClick={() => addTrack('video')} title={t('tl.addVideoTrack')}>
          <Plus size={12} /> {t('tl.track')}
        </Btn>
        <Btn size="sm" active={snapping} onClick={() => setSnapping(!snapping)} title={t('tl.snapTip')}>
          <Magnet size={12} /> {t('tl.snap')}
        </Btn>
        <div className="h-4 w-px bg-ink-800" />
        <Btn size="sm" onClick={() => useEditor.getState().addText(useEditor.getState().time)} title={t('insp.text')}>
          <Type size={12} /> {t('insp.text')}
        </Btn>
        <Btn size="sm" onClick={() => useEditor.getState().addSticker('⭐', useEditor.getState().time)} title={t('media.stickers')}>
          <Sticker size={12} />
        </Btn>
        <div className="ml-auto flex items-center gap-2">
          <span className="text-[10px] text-neutral-500">{dur.toFixed(1)}s</span>
          <input
            type="range"
            min={8}
            max={300}
            value={zoom}
            onChange={(e) => setZoom(parseInt(e.target.value))}
            className="w-28"
            title={t('tl.zoom')}
          />
          <Btn size="sm" onClick={() => setZoom(64)}>
            {t('tl.fit')}
          </Btn>
        </div>
      </div>

      <div
        ref={scrollRef}
        onScroll={(e) => setScrollLeft(e.currentTarget.scrollLeft)}
        className={`relative min-h-0 overflow-auto ${compact ? 'flex-[0_1_auto] pb-4' : 'flex-1 pb-2'}`}
      >
        <div style={{ width: contentWidth + headerW }} className="relative">
          {/* ruler */}
          <div className="sticky top-0 z-30 flex h-7 bg-ink-900/95 backdrop-blur">
            <div className="sticky left-0 z-40 flex h-7 shrink-0 items-center border-b border-r border-ink-800 bg-ink-900 px-2 text-[10px] text-neutral-500" style={{ width: headerW }}>
              {t('tl.title')}
            </div>
            <div
              className="relative h-7 flex-1 cursor-pointer border-b border-ink-800 select-none"
              onPointerDown={(e) => {
                const el = e.currentTarget
                seekFromEvent(e.clientX, el)
                const move = (ev: PointerEvent) => seekFromEvent(ev.clientX, el)
                const up = () => {
                  window.removeEventListener('pointermove', move)
                  window.removeEventListener('pointerup', up)
                }
                window.addEventListener('pointermove', move)
                window.addEventListener('pointerup', up)
              }}
            >
              <BeatMarkers pxPerSecond={zoom} />
              {ruler.map((tk) => {
                const x = tk.t * zoom - scrollLeft
                return (
                  <div key={tk.t} className="absolute top-0 h-full" style={{ left: tk.t * zoom }}>
                    <div className="h-2 w-px bg-ink-600" />
                    {x >= 0 && <div className="pl-1 text-[9px] text-neutral-500">{tk.label}</div>}
                  </div>
                )
              })}
            </div>
          </div>

          {/* tracks */}
          {project.tracks.map((track) => {
            const clips = clipsOnTrack(project, track.id)
            const h = trackHeight(track.kind, compact, clips.length > 0)
            return (
              <div key={track.id} className="flex border-b border-ink-850" style={{ height: h }}>
                <div
                  className="sticky left-0 z-20 flex shrink-0 flex-col justify-center gap-0.5 border-r border-ink-800 bg-ink-850 px-2"
                  style={{ width: headerW }}
                >
                  <div className={compact ? 'flex flex-col items-start gap-0' : 'flex items-center gap-1'}>
                    <span className={`w-full truncate font-medium text-neutral-300 ${compact ? 'text-[9px] leading-[11px]' : 'text-[10px]'}`}>
                      {t(TRACK_LABEL[track.kind] as any)}
                    </span>
                    <span className={compact ? 'flex items-center gap-1' : 'ml-auto flex items-center gap-0.5'}>
                      {track.kind === 'audio' || track.kind === 'video' || track.kind === 'overlay' ? (
                        <button
                          onClick={() => updateTrack(track.id, { muted: !track.muted })}
                          className={`rounded p-0.5 ${track.muted ? 'text-red-400' : 'text-neutral-500 hover:text-neutral-200'}`}
                          title={t('tl.mute')}
                        >
                          {track.muted ? <VolumeX size={compact ? 11 : 10} /> : <Volume2 size={compact ? 11 : 10} />}
                        </button>
                      ) : null}
                      {track.kind !== 'audio' ? (
                        <button
                          onClick={() => updateTrack(track.id, { hidden: !track.hidden })}
                          className={`rounded p-0.5 ${track.hidden ? 'text-red-400' : 'text-neutral-500 hover:text-neutral-200'}`}
                          title={t('tl.hide')}
                        >
                          {track.hidden ? <EyeOff size={compact ? 11 : 10} /> : <Eye size={compact ? 11 : 10} />}
                        </button>
                      ) : null}
                      <button
                        onClick={() => updateTrack(track.id, { locked: !track.locked })}
                        className={`rounded p-0.5 ${track.locked ? 'text-accent' : 'text-neutral-500 hover:text-neutral-200'} ${compact ? 'hidden' : ''}`}
                        title={t('tl.lock')}
                      >
                        {track.locked ? <Lock size={compact ? 11 : 10} /> : <Unlock size={compact ? 11 : 10} />}
                      </button>
                      <button
                        onClick={() => removeTrack(track.id)}
                        className="rounded p-0.5 text-neutral-600 hover:text-red-400"
                        title={t('tl.removeTrack')}
                      >
                        <Trash2 size={compact ? 11 : 10} />
                      </button>
                    </span>
                  </div>

                </div>

                <div
                  className="relative flex-1 select-none"
                  data-track-id={track.id}
                  data-track-kind={track.kind}
                  onPointerDown={(e) => {
                    if (e.target === e.currentTarget) {
                      setSelected(null)
                      seekFromEvent(e.clientX, e.currentTarget)
                    }
                  }}
                >
                  {clips.map((clip) => {
                    const isDragging = drag?.id === clip.id
                    const dragOffset = drag && drag.mode === 'move' ? drag.start - drag.origStart : 0
                    const follows = !!drag && drag.mode === 'move' && !isDragging && selectedIds.length > 1 && selectedIds.includes(clip.id)
                    const start = isDragging ? drag!.start : follows ? Math.max(0, clip.start + dragOffset) : clip.start
                    const duration = isDragging ? drag!.duration : clip.duration
                    const left = start * zoom
                    const width = Math.max(6, duration * zoom)
                    const asset = clip.assetId ? useEditor.getState().assets[clip.assetId] : undefined
                    const sel = selectedIds.includes(clip.id)
                    const primary = clip.id === selectedId
                    return (
                      <div
                        key={clip.id}
                        onPointerDown={(e) => !track.locked && onClipPointerDown(e, clip, 'move')}
                        className={`absolute top-1 overflow-hidden rounded border ${
                          CLIP_STYLE[clip.type] || CLIP_STYLE.video
                        } ${sel ? (primary ? 'ring-2 ring-accent border-accent/60' : 'ring-2 ring-accent/60 border-accent/40') : ''} ${isDragging ? 'opacity-80' : ''} ${
                          track.locked ? 'cursor-not-allowed' : 'cursor-grab'
                        }`}
                        style={{ left, width, height: h - 8 }}
                        title={clip.name}
                      >
                        {asset?.thumbnail && clip.type !== 'audio' && (
                          <div
                            className="absolute inset-0 opacity-25"
                            style={{ backgroundImage: `url(${asset.thumbnail})`, backgroundSize: 'auto 100%', backgroundRepeat: 'repeat-x' }}
                          />
                        )}
                        {clip.type === 'audio' && asset?.peaks?.length ? (
                          <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox={`0 0 ${asset.peaks.length} 100`}>
                            <polyline
                              fill="none"
                              stroke="#4ade80"
                              strokeWidth="1"
                              points={asset.peaks.map((p, i) => `${i},${50 - p * 46}`).join(' ')}
                            />
                            <polyline
                              fill="none"
                              stroke="#4ade80"
                              strokeWidth="1"
                              points={asset.peaks.map((p, i) => `${i},${50 + p * 46}`).join(' ')}
                            />
                          </svg>
                        ) : null}
                        <div className="relative flex h-full flex-col justify-between p-1">
                          <div className="flex items-center gap-1">
                            <span className="truncate text-[9px] font-semibold text-white/90 drop-shadow">
                              {clip.type === 'text' ? clip.text?.content?.slice(0, 24) || 'Text' : clip.type === 'sticker' ? clip.sticker?.emoji : clip.name}
                            </span>
                            {clip.speed !== 1 && <span className="rounded bg-black/50 px-1 text-[8px] text-accent-300">{clip.speed}x</span>}
                            {clip.reverse && <span className="rounded bg-black/50 px-1 text-[8px] text-accent-300">rev</span>}
                          </div>
                          <span className="text-[8px] text-white/40">{duration.toFixed(1)}s</span>
                        </div>
                        <div
                          onPointerDown={(e) => !track.locked && onClipPointerDown(e, clip, 'trim-left')}
                          className="absolute left-0 top-0 h-full w-3 cursor-ew-resize bg-white/0 hover:bg-accent/70 md:w-1.5"
                        />
                        <div
                          onPointerDown={(e) => !track.locked && onClipPointerDown(e, clip, 'trim-right')}
                          className="absolute right-0 top-0 h-full w-3 cursor-ew-resize bg-white/0 hover:bg-accent/70 md:w-1.5"
                        />
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}

          {/* playhead */}
          <div className="pointer-events-none absolute top-0 z-40" style={{ left: headerW + time * zoom, height: '100%' }}>
            <div className="h-full w-px bg-accent" />
            <div className="absolute -left-1.5 top-0 h-3 w-3 rounded-b bg-accent" />
          </div>
        </div>
      </div>

      {compact && (
        <div className="flex min-h-9 flex-1 items-center justify-center border-t border-ink-800 p-2">
          <button
            onClick={() => addTrack('video')}
            className="flex items-center gap-1.5 rounded-full border border-dashed border-ink-700 px-3 py-1.5 text-[11px] text-neutral-500 active:border-accent active:text-accent"
            title={t('tl.addVideoTrack')}
          >
            <Plus size={12} /> {t('tl.track')}
          </button>
        </div>
      )}
    </div>
  )
}
