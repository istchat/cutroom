import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Scissors, Trash2, Copy, Plus, Volume2, VolumeX, Eye, EyeOff, Lock, Unlock, Magnet, Type, Sticker, Camera, Layers, Blend } from 'lucide-react'
import { useEditor, projectDuration, clipsOnTrack, type EditorState } from '../store'
import type { Clip, MediaAsset, Track, TrackKind } from '../types'
import { Btn } from './ui'
import { formatTime } from '../lib/media'
import BeatMarkers from './timeline/BeatMarkers'
import Toolbar from './timeline/Toolbar'
import { useT } from '../i18n'
import { useFilmstrip } from '../lib/filmstrip'

const HEADER_W = 128
const HEADER_W_COMPACT = 88

function trackHeight(kind: TrackKind, compact = false, filled = true): number {
  if (!filled) return compact ? 32 : 32
  if (compact) {
    if (kind === 'video') return 56
    if (kind === 'overlay') return 34
    if (kind === 'audio') return 34
    return 30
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

/**
 * The strip of real frames across a clip. Videos decode a handful of frames from
 * across their length; stills keep their single thumbnail, repeated.
 */
function ClipFilmstrip({ asset, cells, opacity }: { asset: MediaAsset; cells: number; opacity: number }) {
  const frames = useFilmstrip(asset)
  const srcs = frames.length ? frames : asset.thumbnail ? [asset.thumbnail] : []
  if (!srcs.length) return null
  return (
    <div className="absolute inset-0 flex overflow-hidden" style={{ opacity }}>
      {Array.from({ length: cells }).map((_, i) => (
        <img
          key={i}
          src={srcs[i % srcs.length]}
          alt=""
          draggable={false}
          className="h-full min-w-0 flex-1 object-cover"
        />
      ))}
    </div>
  )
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

export default function Timeline({
  compact = false,
  bare = false,
  sheetOpen = false,
  onOpenTransition,
  onAddMedia,
}: {
  compact?: boolean
  bare?: boolean
  sheetOpen?: boolean
  /** a tap on the junction between two clips: the phone opens the transition picker */
  onOpenTransition?: (clipId: string) => void
  /** the add control at the end of the track */
  onAddMedia?: () => void
}) {
  const t = useT()
  const project = useEditor((s) => s.project)
  const addRig = useEditor((s) => s.addRig)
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
  const detachAudio = useEditor((s) => s.detachAudio)
  const moveSelection = useEditor((s) => s.moveSelection)
  const addTrack = useEditor((s) => s.addTrack)
  const updateTrack = useEditor((s) => s.updateTrack)
  const removeTrack = useEditor((s) => s.removeTrack)
  const moveClip = useEditor((s) => s.moveClip)
  const rippleMove = useEditor((s) => s.rippleMove)
  const trimClip = useEditor((s) => s.trimClip)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null)
  const addKeyframe = useEditor((s) => s.addKeyframe)
  const removeKeyframe = useEditor((s) => s.removeKeyframe)
  const [kfDrag, setKfDrag] = useState<{ clipId: string; index: number; time: number } | null>(null)
  const updateClip = useEditor((s) => s.updateClip)
  const [snapping, setSnapping] = useState(true)
  const selectMode = useEditor((s) => s.selectMode)
  const setSelectMode = useEditor((s) => s.setSelectMode)
  const scrollRef = useRef<HTMLDivElement>(null)
  // the phone drops the name column entirely: CapCut's mobile timeline is one
  // filmstrip, and a label column only costs width the clips need
  const headerW = compact ? 0 : HEADER_W
  const [scrollLeft, setScrollLeft] = useState(0)
  const [marquee, setMarquee] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const dur = projectDuration(project)
  // the strip is exactly as wide as it needs to be: the project plus a short tail
  // for the end-of-track add control, and never narrower than the visible strip
  const [stripW, setStripW] = useState(0)
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const measure = () => setStripW(el.clientWidth)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const TAIL_PX = 140
  const fitToWidth = useCallback(() => {
    const el = scrollRef.current
    const span = Math.max(0.5, projectDuration(useEditor.getState().project))
    const room = Math.max(80, (el?.clientWidth || stripW || 360) - headerW - 24 - TAIL_PX)
    useEditor.getState().setZoom(room / span)
    if (el) el.scrollLeft = 0
  }, [stripW, headerW])
  // the track-header column lives inside the same box, so it has to come out of the
  // budget or the strip always scrolls by its width
  const contentWidth = Math.max((stripW || 900) - headerW, Math.ceil(dur * zoom) + TAIL_PX)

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

  /** Drags a box across the tracks in select mode and takes every clip it touches. */
  const startMarquee = (e: React.PointerEvent) => {
    const host = scrollRef.current
    if (!host) return
    const box = host.getBoundingClientRect()
    const at = (cx: number, cy: number) => ({ x: cx - box.left + host.scrollLeft, y: cy - box.top + host.scrollTop })
    const a = at(e.clientX, e.clientY)
    setMarquee({ x0: a.x, y0: a.y, x1: a.x, y1: a.y })
    const move = (ev: PointerEvent) => {
      const b = at(ev.clientX, ev.clientY)
      setMarquee({ x0: a.x, y0: a.y, x1: b.x, y1: b.y })
    }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      const b = at(ev.clientX, ev.clientY)
      const l = Math.min(a.x, b.x)
      const r = Math.max(a.x, b.x)
      const t = Math.min(a.y, b.y)
      const bt = Math.max(a.y, b.y)
      setMarquee(null)
      if (r - l < 6 && bt - t < 6) return
      const hit: string[] = []
      host.querySelectorAll('[data-clip-id]').forEach((el) => {
        const cr = el.getBoundingClientRect()
        const cl = cr.left - box.left + host.scrollLeft
        const ct = cr.top - box.top + host.scrollTop
        if (cl + cr.width >= l && cl <= r && ct + cr.height >= t && ct <= bt) hit.push((el as HTMLElement).dataset.clipId!)
      })
      if (!hit.length) return
      setSelected(null)
      hit.forEach((id) => setSelected(id, true))
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  /** Drags a clip's fade handle: left handle fades in, right handle fades out, and the
   *  two can never add up to more than the clip itself. */
  const onFadePointerDown = (e: React.PointerEvent, clip: Clip, side: 'in' | 'out') => {
    e.stopPropagation()
    e.preventDefault()
    const startX = e.clientX
    const orig = (side === 'in' ? clip.fadeIn : clip.fadeOut) || 0
    const other = (side === 'in' ? clip.fadeOut : clip.fadeIn) || 0
    const max = Math.max(0, clip.duration - other)
    const move = (ev: PointerEvent) => {
      const dx = (side === 'in' ? ev.clientX - startX : startX - ev.clientX) / zoom
      const v = Math.max(0, Math.min(max, orig + dx))
      updateClip(clip.id, side === 'in' ? { fadeIn: v } : { fadeOut: v }, { history: false })
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  /** Starts a drag and wires the move/up listeners immediately, so a fast tap-drag never misses events. */
  const onClipPointerDown = (e: React.PointerEvent, clip: Clip, mode: Drag['mode']) => {
    e.stopPropagation()
    e.preventDefault()
    const additive = selectMode || e.shiftKey || e.metaKey || e.ctrlKey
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
      if (!d.moved) {
        // a tap on a clip puts the playhead inside it, so the preview shows the
        // clip that was tapped instead of whatever was under the playhead before
        const now = useEditor.getState().time
        if (now < d.origStart || now > d.origStart + d.origDuration) setTime(d.origStart)
        return
      }
      if (d.mode === 'move') {
        const ids = useEditor.getState().selectedIds
        if (ids.length > 1 && ids.includes(d.id)) {
          moveSelection(ids, d.start - d.origStart, d.id, d.trackId)
        } else {
          // a clip dropped on top of another pushes it along instead of hiding it
          const others = clipsOnTrack(useEditor.getState().project, d.trackId).filter((c) => c.id !== d.id)
          const landsOn = others.some((c) => d.start < c.start + c.duration - 0.01 && d.start + d.duration > c.start + 0.01)
          if (landsOn) rippleMove(d.id, d.trackId, d.start)
          else moveClip(d.id, d.trackId, d.start)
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

  // two fingers zoom the timeline the way CapCut's phone timeline does: the
  // second finger doubles as the zoom control, and the point between the two
  // fingers stays under them while the scale changes
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    let startDist = 0
    let startZoom = 0
    let anchorTime = 0
    let midX = 0
    const spread = (touches: TouchList) =>
      Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY)
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return
      const rect = el.getBoundingClientRect()
      startDist = spread(e.touches)
      startZoom = useEditor.getState().zoom
      midX = (e.touches[0].clientX + e.touches[1].clientX) / 2
      anchorTime = (midX - rect.left + el.scrollLeft - headerW) / startZoom
    }
    const onMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !startDist) return
      e.preventDefault()
      const ratio = spread(e.touches) / startDist
      const z = Math.min(400, Math.max(8, startZoom * ratio))
      useEditor.getState().setZoom(z)
      const rect = el.getBoundingClientRect()
      el.scrollLeft = Math.max(0, anchorTime * z - (midX - rect.left) + headerW)
    }
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) startDist = 0
    }
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    el.addEventListener('touchcancel', onEnd)
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
    }
  }, [headerW])

  // ctrl or cmd with the wheel zooms the timeline on desktop, the way every editor
  // does it: the moment under the pointer stays under the pointer
  const zoomAt = useCallback(
    (next: number, clientX: number) => {
      const el = scrollRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const before = useEditor.getState().zoom
      const at = (clientX - rect.left + el.scrollLeft - headerW) / before
      const z = Math.min(400, Math.max(8, next))
      useEditor.getState().setZoom(z)
      el.scrollLeft = Math.max(0, at * z - (clientX - rect.left) + headerW)
    },
    [headerW],
  )

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const step = e.deltaY < 0 ? 1.12 : 1 / 1.12
      zoomAt(useEditor.getState().zoom * step, e.clientX)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt])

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
    // the ruler stops at the strip edge: a ruler wider than the content would make
    // the strip scroll even when everything fits
    const end = Math.max(dur, (contentWidth - 32) / zoom)
    for (let t = 0; t <= end; t += step) {
      ticks.push({ t, label: formatTime(t, false), major: true })
    }
    return ticks
  }, [zoom, dur, contentWidth])

  const seekFromEvent = (clientX: number, target: HTMLElement) => {
    const rect = target.getBoundingClientRect()
    const t = Math.max(0, (clientX - rect.left) / zoom)
    setTime(t)
  }

  const selected = project.clips.find((c) => c.id === selectedId)
  const selIds = selectedIds.length ? selectedIds : selectedId ? [selectedId] : []
  const multi = selIds.length > 1
  const activeTrackObj = compact && selected ? project.tracks.find((tr) => tr.id === selected.trackId) : undefined

  return (
    <div className={`flex min-h-0 flex-col bg-ink-900 ${compact ? '' : 'h-full'}`}>
      {compact && (
        <div className="flex h-6 shrink-0 items-center gap-1 px-2 text-[10px] text-neutral-500">
          <button
            onClick={() => setZoom(zoom / 1.4)}
            aria-label={t('tl.zoomOut')}
            className="flex h-5 w-6 items-center justify-center rounded bg-ink-800 text-[12px] text-neutral-300 active:bg-ink-700"
          >
            −
          </button>
          <button
            onClick={() => setZoom(zoom * 1.4)}
            aria-label={t('tl.zoomIn')}
            className="flex h-5 w-6 items-center justify-center rounded bg-ink-800 text-[12px] text-neutral-300 active:bg-ink-700"
          >
            +
          </button>
          <span dir="ltr" data-timeline-zoom className="tabular-nums">
            {Math.round(zoom)} px/s
          </span>
          <button
            onClick={fitToWidth}
            aria-label={t('tl.fit')}
            className="flex h-5 items-center rounded bg-ink-800 px-1.5 text-[10px] text-neutral-300"
          >
            {t('tl.fit')}
          </button>
          <button
            onClick={() => setSnapping((v) => !v)}
            aria-label={t('tl.snap')}
            className={`flex h-5 items-center rounded px-1.5 text-[10px] ${
              snapping ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-400'
            }`}
          >
            {t('tl.snap')}
          </button>
          <button
            onClick={() => setSelectMode(!selectMode)}
            aria-label={t('tl.multi')}
            className={`flex h-5 items-center rounded px-1.5 text-[10px] ${
              selectMode ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-400'
            }`}
          >
            {t('tl.multi')}
          </button>
        </div>
      )}

      {!bare && (
      <Toolbar
        compact={compact}
        selIds={selIds}
        dur={dur}
        snapping={snapping}
        setSnapping={setSnapping}
        selectMode={selectMode}
        setSelectMode={setSelectMode}
        zoom={zoom}
        setZoom={setZoom}
        onFit={fitToWidth}
      />
      )}

      <div
        ref={scrollRef}
        onScroll={(e) => setScrollLeft(e.currentTarget.scrollLeft)}
        onDragOver={(e) => {
          // a character or a setting from the library lands where it is dropped
          if (e.dataTransfer.types.includes('text/rig-id')) {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
          }
        }}
        onDrop={(e) => {
          const id = e.dataTransfer.getData('text/rig-id')
          if (!id) return
          e.preventDefault()
          const box = e.currentTarget.getBoundingClientRect()
          const x = e.clientX - box.left + e.currentTarget.scrollLeft - headerW
          addRig(id, Math.max(0, x / zoom))
        }}
        className={`relative min-h-0 overflow-auto ${compact ? 'flex-[0_1_auto] pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden' : 'flex-1 pb-2'}`}
      >
        <div style={{ width: contentWidth + headerW }} className="relative">
          {/* ruler */}
          <div className="sticky top-0 z-30 flex h-7 bg-ink-900/95 backdrop-blur">
            {headerW > 0 && (
              <div className="sticky left-0 z-40 flex h-7 shrink-0 items-center border-b border-r border-ink-800 bg-ink-900 px-2 text-[10px] text-neutral-500" style={{ width: headerW }}>
                {t('tl.title')}
              </div>
            )}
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
            // an empty track keeps a slim row of its own only when it was added by
            // hand: a chip that appears to do nothing is worse than a thin line
            // saying here is where it goes. The tracks a new project starts with
            // stay out of the way until something lands on them.
            if (compact && !clips.length && !track.custom) return null
            const emptyRow = compact && !clips.length
            const activeTrack = compact && selIds.some((id) => clips.some((c) => c.id === id))
            const h = emptyRow ? 22 : trackHeight(track.kind, compact, clips.length > 0)
            return (
              <div key={track.id} className="flex border-b border-ink-850" style={{ height: h }}>
                {headerW > 0 && (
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
                )}

                <div
                  className={`relative flex-1 select-none ${emptyRow ? 'border-y border-dashed border-ink-800/70' : ''}`}
                  data-track-id={track.id}
                  data-track-kind={track.kind}
                  data-track-empty={emptyRow ? '1' : undefined}
                  onPointerDown={(e) => {
                    if (e.target === e.currentTarget) {
                      if (selectMode && !track.locked) {
                        startMarquee(e)
                        return
                      }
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
                        onPointerDown={(e) => {
                          if (track.locked) return
                          // hold still on a clip and its menu opens, the way a long
                          // press does on the phone; moving the finger cancels it
                          const timer = window.setTimeout(() => {
                            setMenu({ id: clip.id, x: e.clientX, y: e.clientY })
                          }, 460)
                          const cancel = () => window.clearTimeout(timer)
                          const onMove = (ev: PointerEvent) => {
                            if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 8) cancel()
                          }
                          window.addEventListener('pointermove', onMove)
                          window.addEventListener('pointerup', () => {
                            cancel()
                            window.removeEventListener('pointermove', onMove)
                          }, { once: true })
                          onClipPointerDown(e, clip, 'move')
                        }}
                        className={`absolute top-1 overflow-hidden rounded border ${
                          CLIP_STYLE[clip.type] || CLIP_STYLE.video
                        } ${sel ? (primary ? 'ring-2 ring-accent border-accent/60' : 'ring-2 ring-accent/60 border-accent/40') : ''} ${isDragging ? 'opacity-80' : ''} ${
                          track.locked ? 'cursor-not-allowed' : 'cursor-grab'
                        }`}
                        style={{ left, width, height: h - 8 }}
                        title={clip.name}
                        data-clip-id={clip.id}
                      >
                        {/* fade ramps, drawn the way the phone app shows them */}
                        {clip.fadeIn > 0 && (
                          <span
                            data-fade-wedge="in"
                            className="pointer-events-none absolute inset-y-0 left-0 z-10"
                            style={{
                              width: Math.max(1, clip.fadeIn * zoom),
                              background: 'linear-gradient(to right, rgba(0,0,0,0.65), rgba(0,0,0,0))',
                            }}
                          />
                        )}
                        {clip.fadeOut > 0 && (
                          <span
                            data-fade-wedge="out"
                            className="pointer-events-none absolute inset-y-0 right-0 z-10"
                            style={{
                              width: Math.max(1, clip.fadeOut * zoom),
                              background: 'linear-gradient(to left, rgba(0,0,0,0.65), rgba(0,0,0,0))',
                            }}
                          />
                        )}
                        {sel &&
                          !track.locked &&
                          (['in', 'out'] as const).map((side) => {
                            const v = side === 'in' ? clip.fadeIn || 0 : clip.fadeOut || 0
                            return (
                              <span
                                key={side}
                                data-fade={side}
                                onPointerDown={(e) => onFadePointerDown(e, clip, side)}
                                className="absolute z-30 h-2.5 w-2.5 cursor-ew-resize rounded-full border border-black/70 bg-white/95"
                                style={
                                  side === 'in'
                                    ? { left: Math.max(0, v * zoom - 5), top: 2 }
                                    : { right: Math.max(0, v * zoom - 5), top: 2 }
                                }
                              />
                            )
                          })}
                        {asset && asset.thumbnail && clip.type !== 'audio' && (
                          <ClipFilmstrip
                            asset={asset}
                            cells={Math.max(1, Math.min(24, Math.round(width / (compact ? 56 : 48))))}
                            opacity={compact ? 0.75 : 0.45}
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
                        {clip.keyframes.map((k, i) => {
                          const dragging = kfDrag && kfDrag.clipId === clip.id && kfDrag.index === i
                          const shown = dragging ? kfDrag!.time : k.time
                          return (
                            <span
                              key={i}
                              data-keyframe="1"
                              onPointerDown={(e) => {
                                // a diamond can be dragged to retime the keyframe, and
                                // held still to delete it, the way CapCut's timeline does
                                e.stopPropagation()
                                e.preventDefault()
                                const startX = e.clientX
                                let last = k.time
                                let moved = false
                                const hold = window.setTimeout(() => {
                                  removeKeyframe(clip.id, i)
                                  setKfDrag(null)
                                }, 600)
                                const onMove = (ev: PointerEvent) => {
                                  const dx = ev.clientX - startX
                                  if (Math.abs(dx) > 3) {
                                    moved = true
                                    window.clearTimeout(hold)
                                  }
                                  last = Math.max(0, Math.min(clip.duration, k.time + dx / zoom))
                                  setKfDrag({ clipId: clip.id, index: i, time: last })
                                }
                                const onUp = () => {
                                  window.clearTimeout(hold)
                                  document.removeEventListener('pointermove', onMove)
                                  document.removeEventListener('pointerup', onUp)
                                  setKfDrag(null)
                                  if (!moved) return
                                  const next = clip.keyframes
                                    .map((kk, j) => (j === i ? { ...kk, time: last } : kk))
                                    .sort((a, b) => a.time - b.time)
                                  updateClip(clip.id, { keyframes: next })
                                }
                                document.addEventListener('pointermove', onMove)
                                document.addEventListener('pointerup', onUp)
                              }}
                              className="absolute bottom-0 z-20 h-2.5 w-2.5 -translate-x-1/2 rotate-45 rounded-[1px] bg-accent"
                              style={{ left: shown * zoom }}
                            />
                          )
                        })}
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

                  {onOpenTransition &&
                    clips.map((clip) => {
                      const next = clips.find((c) => Math.abs(c.start - (clip.start + clip.duration)) < 0.02)
                      if (!next) return null
                      const set = next.transitionIn && next.transitionIn.type !== 'none'
                      return (
                        <button
                          key={`j-${next.id}`}
                          data-junction={next.id}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => onOpenTransition(next.id)}
                          aria-label={t('tl.transitionAt')}
                          className={`absolute z-30 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full border ${
                            set ? 'border-accent bg-accent text-black' : 'border-neutral-500 bg-black/80 text-neutral-200'
                          }`}
                          style={{ left: (clip.start + clip.duration) * zoom, top: Math.max(0, (h - 8) / 2 - 10) }}
                        >
                          <Blend size={11} />
                        </button>
                      )
                    })}

                  {onAddMedia && track.kind === 'video' && (
                    <button
                      data-add-media
                      onClick={onAddMedia}
                      aria-label={t('tl.addMedia')}
                      className="absolute flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-neutral-500 bg-ink-800 text-[15px] leading-none text-neutral-300 active:bg-ink-700"
                      style={{ left: clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0) * zoom + 12, top: Math.max(0, (h - 8) / 2 - 12) }}
                    >
                      +
                    </button>
                  )}
                </div>
              </div>
            )
          })}

          {marquee && (
            <div
              data-marquee
              className="pointer-events-none absolute z-50 rounded-sm border border-accent bg-accent/20"
              style={{
                left: Math.min(marquee.x0, marquee.x1),
                top: Math.min(marquee.y0, marquee.y1),
                width: Math.abs(marquee.x1 - marquee.x0),
                height: Math.abs(marquee.y1 - marquee.y0),
              }}
            />
          )}

          {/* playhead */}
          <div className="pointer-events-none absolute top-0 z-40" style={{ left: headerW + time * zoom, height: '100%' }}>
            <div className="h-full w-px bg-accent" />
            <div className="absolute -left-1.5 top-0 h-3 w-3 rounded-b bg-accent" />
          </div>
        </div>
      </div>

      {compact && (
        <div className="flex shrink-0 items-center gap-1.5 px-2 py-1">
          <button
            onClick={() => addTrack('video')}
            className="flex items-center gap-1 rounded-full border border-dashed border-ink-700 px-2.5 py-1 text-[10px] text-neutral-500 active:border-accent active:text-accent"
            title={t('tl.addVideoTrack')}
          >
            <Plus size={11} /> {t('tl.track')}
          </button>
          {activeTrackObj && !sheetOpen && (
            <div className="flex min-w-0 items-center gap-0.5 rounded-full bg-ink-850 px-1.5 py-1">
              <span className="max-w-[64px] truncate text-[10px] text-neutral-400">{t(TRACK_LABEL[activeTrackObj.kind] as any)}</span>
              {activeTrackObj.kind !== 'text' && activeTrackObj.kind !== 'sticker' && (
                <button
                  onClick={() => updateTrack(activeTrackObj.id, { muted: !activeTrackObj.muted })}
                  className={`rounded p-1 ${activeTrackObj.muted ? 'text-red-400' : 'text-neutral-500'}`}
                  title={t('tl.mute')}
                >
                  {activeTrackObj.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                </button>
              )}
              {activeTrackObj.kind !== 'audio' && (
                <button
                  onClick={() => updateTrack(activeTrackObj.id, { hidden: !activeTrackObj.hidden })}
                  className={`rounded p-1 ${activeTrackObj.hidden ? 'text-red-400' : 'text-neutral-500'}`}
                  title={t('tl.hide')}
                >
                  {activeTrackObj.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              )}
              <button onClick={() => removeTrack(activeTrackObj.id)} className="rounded p-1 text-neutral-600" title={t('tl.removeTrack')}>
                <Trash2 size={13} />
              </button>
            </div>
          )}
        </div>
      )}

      {menu && (
        <>
          <div className="fixed inset-0 z-[60]" onPointerDown={() => setMenu(null)} />
          <div
            className="fixed z-[61] w-44 overflow-y-auto rounded-lg border border-ink-700 bg-ink-900 py-1 shadow-2xl"
            style={{ left: Math.min(menu.x, window.innerWidth - 184), top: Math.min(menu.y, window.innerHeight - 210) }}
            data-clip-menu
          >
            {[
              { key: 'split', label: t('mt.split'), run: () => splitAt(time) },
              {
                key: 'kf',
                label: t('tl.addKeyframe'),
                run: () => {
                  const c = useEditor.getState().project.clips.find((x) => x.id === menu.id)
                  if (c) addKeyframe(menu.id, Math.max(0, Math.min(c.duration, time - c.start)))
                },
              },
              { key: 'dup', label: t('mt.duplicate'), run: () => duplicateClips([menu.id]) },
              { key: 'detach', label: t('mt.unlink'), run: () => detachAudio(menu.id) },
              { key: 'freeze', label: t('mt.freeze'), run: () => void freezeFrame(time) },
              { key: 'del', label: t('mt.delete'), run: () => deleteClips([menu.id]) },
            ].map((item) => (
              <button
                key={item.key}
                onClick={() => {
                  setMenu(null)
                  item.run()
                }}
                className={`block w-full px-3 py-2 text-start text-[12px] active:bg-ink-800 ${
                  item.key === 'del' ? 'text-orange-300' : 'text-neutral-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
