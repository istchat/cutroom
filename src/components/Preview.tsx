import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Play, Pause, SkipBack, SkipForward, ChevronLeft, ChevronRight, Maximize2, Activity, SlidersHorizontal } from 'lucide-react'
import { useEditor, projectDuration, activeClipOnTrack } from '../store'
import type { Clip } from '../types'
import { frameSize } from '../types'
import { ElementPool } from '../lib/elements'
import { drawFrame, sourceTime, frameLayout } from '../lib/render'
import TransformOverlay from './preview/TransformOverlay'
import { Scopes } from './preview/Scopes'
import MixerDialog from './MixerDialog'
import { setPreviewCanvas } from '../lib/previewCanvas'
import { clipAtPoint } from '../lib/hitTest'
import { routeVoice } from '../lib/voiceLive'
import { curvesActive } from '../lib/curves'
import { formatTime } from '../lib/media'
import { useT } from '../i18n'

function fadeFactor(clip: Clip, t: number): number {
  const local = t - clip.start
  let f = 1
  if (clip.fadeIn > 0 && local < clip.fadeIn) f = Math.min(f, Math.max(0, local / clip.fadeIn))
  const rem = clip.duration - local
  if (clip.fadeOut > 0 && rem < clip.fadeOut) f = Math.min(f, Math.max(0, rem / clip.fadeOut))
  return f
}

export default function Preview({ compact = false, bare = false }: { compact?: boolean; bare?: boolean }) {
  const t = useT()
  const project = useEditor((s) => s.project)
  const assets = useEditor((s) => s.assets)
  const time = useEditor((s) => s.time)
  const playing = useEditor((s) => s.playing)
  const setTime = useEditor((s) => s.setTime)
  const setPlaying = useEditor((s) => s.setPlaying)
  const setSelected = useEditor((s) => s.setSelected)
  const selectedId = useEditor((s) => s.selectedId)
  const selectedClip = project.clips.find((c) => c.id === selectedId) || null
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [scopes, setScopes] = useState(false)
  const [mixer, setMixer] = useState(false)
  // a phone sheet sits outside this component, so it finds the canvas here
  useEffect(() => {
    setPreviewCanvas(canvasRef.current)
    return () => setPreviewCanvas(null)
  }, [])
  const poolRef = useRef<ElementPool | null>(null)
  const rafRef = useRef(0)
  const dur = projectDuration(project)
  // the overlay reads the renderer's own layout, which a draw fills in after the
  // render that asked for it: a change that only repaints (undo, a reset) needs
  // one more render or the handles keep the geometry of the frame before it
  const [geomTick, setGeomTick] = useState(0)
  const geomRef = useRef('')
  const syncGeom = useCallback(() => {
    const st = useEditor.getState()
    const b = st.selectedId ? frameLayout.get(st.selectedId) : undefined
    const sig = b ? `${Math.round(b.cx)}:${Math.round(b.cy)}:${Math.round(b.w)}:${Math.round(b.h)}:${Math.round(b.rot)}` : ''
    if (sig !== geomRef.current) {
      geomRef.current = sig
      setGeomTick((n) => n + 1)
    }
  }, [])

  if (!poolRef.current) poolRef.current = new ElementPool(true)
  useEffect(() => () => poolRef.current?.dispose(), [])

  const draw = useCallback((t: number) => {
    const canvas = canvasRef.current
    const pool = poolRef.current
    if (!canvas || !pool) return
    const st = useEditor.getState()
    const { w, h } = frameSize(st.project)
    // a per-pixel grade costs milliseconds per frame, so while a curve is on the
    // preview draws into a smaller canvas and lets CSS scale it; the export is untouched.
    // Only a curve on a clip the frame actually shows costs anything, so a graded clip
    // elsewhere on the timeline no longer shrinks the whole preview.
    const graded = st.project.clips.some(
      (c) => curvesActive(c.curves) && t >= c.start - 0.001 && t <= c.start + c.duration + 0.001,
    )
    const scale = Math.min(1, (graded ? 900 : 1280) / Math.max(w, h))
    const cw = Math.round(w * scale)
    const chh = Math.round(h * scale)
    if (canvas.width !== cw || canvas.height !== chh) {
      canvas.width = cw
      canvas.height = chh
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    drawFrame(ctx, st.project, st.assets, pool, t, scale)
  }, [])

  // keep repainting for a moment after any change, so media that finishes loading late still shows its first frame
  useEffect(() => {
    if (playing) return
    let n = 0
    let raf = 0
    const tick = () => {
      draw(useEditor.getState().time)
      syncGeom()
      // a handful of frames after a change, not sixty: media that arrives late has its
      // own load and seek listeners, so the long tail was pure idle repainting
      if (++n < 6) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, project, assets, draw, syncGeom])

  // static sync + draw whenever paused state changes
  useEffect(() => {
    if (playing) return
    const pool = poolRef.current
    if (!pool) return
    const redraw = () => draw(useEditor.getState().time)
    for (const track of project.tracks) {
      if (track.kind === 'audio' && track.muted) continue
      const clip = activeClipOnTrack(project, track.id, time)
      if (!clip || !clip.assetId) continue
      const asset = assets[clip.assetId]
      if (!asset) continue
      if (asset.kind === 'image') {
        const img = pool.image(asset)
        if (!img.complete) img.addEventListener('load', redraw, { once: true })
        continue
      }
      const el = asset.kind === 'video' ? pool.video(asset) : pool.audio(asset)
      el.pause()
      if (asset.kind === 'video' && el.readyState < 2) {
        el.addEventListener('loadeddata', redraw, { once: true })
        el.addEventListener('seeked', redraw, { once: true })
      }
      const want = sourceTime(clip, time)
      if (Math.abs(el.currentTime - want) > 0.02) {
        el.addEventListener('seeked', redraw, { once: true })
        try { el.currentTime = want } catch { /* ignore */ }
      }
    }
    draw(time)
    syncGeom()
    return undefined
  }, [time, project, assets, playing, draw, syncGeom])

  // playback loop
  useEffect(() => {
    if (!playing) {
      poolRef.current?.dispose()
      poolRef.current = new ElementPool(true)
      return
    }
    const startWall = performance.now()
    const startTime = useEditor.getState().time
    const pool = poolRef.current!
    let stopped = false

    const tick = () => {
      if (stopped) return
      const st = useEditor.getState()
      const t = startTime + (performance.now() - startWall) / 1000
      const total = projectDuration(st.project)
      if (t >= total || total === 0) {
        st.setTime(Math.max(0, total))
        st.setPlaying(false)
        return
      }
      st.setTime(t)
      // keep media elements in sync with the timeline
      for (const track of st.project.tracks) {
        const clip = activeClipOnTrack(st.project, track.id, t)
        if (!clip || !clip.assetId) continue
        const asset = st.assets[clip.assetId]
        if (!asset || asset.kind === 'image') continue
        const el = asset.kind === 'video' ? pool.video(asset) : pool.audio(asset)
        // the voice changer rides the same chain the export builds
        routeVoice(el, clip.voiceFx, track.id, track.mix)
        const want = sourceTime(clip, t)
        const vol = clip.muted || track.muted ? 0 : Math.max(0, Math.min(1, clip.volume * (track.volume ?? 1) * fadeFactor(clip, t)))
        el.volume = vol
        el.muted = vol <= 0.001
        el.playbackRate = Math.max(0.0625, Math.min(4, clip.speed))
        if (clip.reverse) {
          el.pause()
          try { el.currentTime = want } catch { /* ignore */ }
        } else {
          if (Math.abs(el.currentTime - want) > 0.3) {
            try { el.currentTime = want } catch { /* ignore */ }
          }
          if (el.paused) el.play().catch(() => {})
        }
      }
      // pause anything that is no longer on screen
      const activeIds = new Set<string>()
      st.project.clips.forEach((c) => {
        if (c.assetId && t >= c.start && t < c.start + c.duration) activeIds.add(c.assetId)
      })
      Object.values(st.assets).forEach((a) => {
        if (activeIds.has(a.id)) return
        if (a.kind === 'video') {
          const el = pool.video(a)
          if (!el.paused) el.pause()
        } else if (a.kind === 'audio') {
          const el = pool.audio(a)
          if (!el.paused) el.pause()
        }
      })
      draw(t)
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => {
      stopped = true
      cancelAnimationFrame(rafRef.current)
    }
  }, [playing, draw])


  const step = (frames: number) => {
    const st = useEditor.getState()
    st.setTime(Math.max(0, Math.min(projectDuration(st.project), st.time + frames / st.project.fps)))
  }

  const { w, h } = frameSize(project)

  // the picture is sized by measurement, not by CSS aspect-ratio: a wrapper with
  // width:100% and max-height:100% keeps the full width when the height is clamped,
  // which stretched the canvas and left the overlay handles at the far edges.
  const boxRef = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return
    const measure = () => {
      const r = el.getBoundingClientRect()
      if (r.width < 2 || r.height < 2) return
      const k = Math.min(r.width / w, r.height / h)
      const next = { w: Math.max(1, Math.floor(w * k)), h: Math.max(1, Math.floor(h * k)) }
      setFit((prev) => (prev.w === next.w && prev.h === next.h ? prev : next))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [w, h])

  return (
    <div className="flex h-full min-h-0 flex-col bg-ink-950">
      <div
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) setSelected(null)
        }}
        className={
          compact
            ? 'relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2'
            : 'relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2 md:p-3'
        }
      >
        <div
          ref={boxRef}
          onPointerDown={(e) => {
            // a tap on the black around the picture clears the selection
            if (e.target === e.currentTarget) setSelected(null)
          }}
          className={compact ? 'relative flex h-full min-h-0 w-full items-center justify-center' : 'relative flex h-full w-full items-center justify-center'}
        >
          <div
            className="relative"
            style={fit.w ? { width: fit.w, height: fit.h } : { width: '100%', aspectRatio: `${w} / ${h}` }}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                // a tap on the picture picks the clip under it, top-most first
                const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
                if (!r.width || !r.height) return
                const fx = ((e.clientX - r.left) / r.width) * w
                const fy = ((e.clientY - r.top) / r.height) * h
                const hit = clipAtPoint(project, fx, fy)
                setSelected(hit ? hit.id : null)
              }}
              className={`block ${compact ? 'rounded-md border border-ink-800' : 'rounded-xl border-2 border-accent/70'} bg-black shadow-lg`}
              // the wrapper is measured to the project's ratio, so the canvas fills it exactly
              // and the overlay's percentages land on the same pixels
              style={{ width: '100%', height: '100%', display: 'block' }}
            />
            {selectedClip && <TransformOverlay clip={selectedClip} frame={{ w, h }} tick={geomTick} />}
            {!bare && <Scopes source={canvasRef} open={scopes} onClose={() => setScopes(false)} />}
          </div>
          <div dir="ltr" className={bare ? 'hidden' : 'pointer-events-none absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-neutral-300'}>
            <span dir="ltr">{w}×{h}</span>
          </div>
        </div>
      </div>
      <div className={bare ? 'hidden' : 'flex flex-wrap items-center gap-1 border-t border-ink-800 bg-ink-900 px-2 py-1.5 md:px-3 md:py-2'}>
        <button onClick={() => setTime(0)} className="rounded p-1.5 text-neutral-400 hover:bg-ink-800 hover:text-white" title={t('preview.start')}>
          <SkipBack size={15} />
        </button>
        <button onClick={() => step(-1)} className="rounded p-1.5 text-neutral-400 hover:bg-ink-800 hover:text-white" title={t('preview.prevFrame')}>
          <ChevronLeft size={16} />
        </button>
        <button
          onClick={() => setPlaying(!playing)}
          className="mx-1 rounded-full bg-accent p-2 text-black hover:bg-accent-400"
          title={t('preview.play')}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button onClick={() => step(1)} className="rounded p-1.5 text-neutral-400 hover:bg-ink-800 hover:text-white" title={t('preview.nextFrame')}>
          <ChevronRight size={16} />
        </button>
        <button
          onClick={() => setTime(projectDuration(project))}
          className="rounded p-1.5 text-neutral-400 hover:bg-ink-800 hover:text-white"
          title={t('preview.end')}
        >
          <SkipForward size={15} />
        </button>
        <div dir="ltr" className="mx-1 font-mono text-[11px] text-neutral-200 md:ml-2 md:text-[12px]">
          {formatTime(time)} <span className="text-neutral-600">/ {formatTime(dur)}</span>
        </div>
        <button
          onClick={() => setMixer(true)}
          className="rounded p-1.5 text-neutral-400 hover:bg-ink-800 hover:text-white"
          title={t('preview.mixer')}
        >
          <SlidersHorizontal size={15} />
        </button>
        <button
          onClick={() => setScopes(!scopes)}
          className={`rounded p-1.5 hover:bg-ink-800 hover:text-white ${scopes ? 'text-accent' : 'text-neutral-400'}`}
          title={t('preview.scopes')}
          aria-pressed={scopes}
        >
          <Activity size={15} />
        </button>
        <div className="ms-auto hidden items-center gap-2 text-[10px] text-neutral-500 sm:flex">
          <span><span dir="ltr">{project.fps}</span> {t('preview.fps')}</span>
        </div>
      </div>
      {mixer && <MixerDialog onClose={() => setMixer(false)} />}
    </div>
  )
}
