import { create } from 'zustand'
import { WATERMARK_DEFAULT } from '../lib/watermark'
import type { AspectKey, Clip, Keyframe, MediaAsset, Project, TextProps, Track, TrackKind, Transition } from '../types'
import type { Filters } from '../types'
import { uid } from '../lib/media'
import { rigById } from '../lib/rigs'
import { applyPreset, clearPreset, presetById } from '../lib/motion'
import {
  activeClipOnTrack,
  cloneProject,
  compatibleTrack,
  DEFAULT_FILTERS,
  defaultText,
  mkClip,
  mkTrack,
  newProject,
  normalizeProject,
  projectDuration,
} from './model'
import type { Template } from '../components/templates'
import { applyTrim, clipFromAsset, detachedAudioClip, splitClipInPlace } from './ops'
import { probeFile } from '../lib/media'
import { captureFrame } from '../lib/freeze'
import { clipsOnTrack } from './model'
import { NEUTRAL_LOOK } from '../lib/look'
import { beatAlignedStart, beatOffsetMs, presetVelocity } from '../lib/velocity'
import type { ProjectLook } from '../types'

export {
  DEFAULT_FILTERS,
  defaultText,
  mkClip,
  mkTrack,
  newProject,
  projectDuration,
  clipEnd,
  clipsOnTrack,
  trackById,
  activeClipOnTrack,
} from './model'

export interface EditorState {
  /** the last grade copied with colour match, kept out of the project so it does not dirty the file */
  gradeClipboard?: { filters: Filters; wheels?: Clip['wheels']; hsl?: Clip['hsl'] }
  project: Project
  assets: Record<string, MediaAsset>
  selectedId: string | null
  selectedIds: string[]
  /** when true a clip tap adds to the selection instead of replacing it: the touch path */
  selectMode: boolean
  time: number
  playing: boolean
  zoom: number
  past: Project[]
  future: Project[]
  savedAt: number | null

  setProject: (p: Project, assets: Record<string, MediaAsset>) => void
  newProject: () => void
  renameProject: (name: string) => void
  setAspect: (a: AspectKey) => void
  setBackground: (patch: Partial<Project['background']>) => void
  setLook: (patch: Partial<ProjectLook>) => void
  /** colour match: keep one clip's grade and drop it on another */
  /** one-tap velocity ramp, snapped so its turn lands on the nearest beat */
  applyVelocity: (id: string, presetId: string) => { offsetMs: number | null } | null
  copyGrade: (id: string) => void
  pasteGrade: (id: string) => boolean
  setWatermark: (patch: Partial<import('../lib/watermark').Watermark>) => void
  setFps: (fps: number) => void
  setExportQuality: (patch: Partial<NonNullable<Project['exportQuality']>>) => void
  setBeats: (times: number[]) => void
  setSelected: (id: string | null, additive?: boolean) => void
  setPrimary: (id: string) => void
  setTime: (t: number) => void
  setPlaying: (b: boolean) => void
  setZoom: (z: number) => void
  setSelectMode: (v: boolean) => void
  addAssets: (assets: MediaAsset[]) => void
  /** patch one asset in place, used when a background re-encode finishes */
  updateAsset: (id: string, patch: Partial<MediaAsset>) => void
  removeAsset: (id: string) => void
  addClipFromAsset: (assetId: string, trackId?: string, at?: number) => string | null
  addText: (at?: number) => string
  addAdjustment: (at?: number) => string | null
  addCaptions: (lines: string[], patch: Partial<TextProps>, perLine: number) => string[]
  addTimedCaptions: (items: { text: string; start: number; end: number }[], patch: Partial<TextProps>, trackId?: string, transform?: Partial<Clip['transform']>) => string[]
  applyTemplate: (tpl: Template, textFor: (key: any) => string) => void
  addSticker: (emoji: string, at?: number) => string
  addShape: (shape: import('../lib/shapes').ShapeId, color?: string, at?: number) => string | null
  /** a layered figure or setting from the library, as an ordinary clip */
  addRig: (rigId: string, at?: number) => string | null
  /** switch a character's motion preset, or clear it with null */
  setMotion: (id: string, presetId: string | null, duration?: number) => void
  updateClip: (id: string, patch: Partial<Clip>, opts?: { history?: boolean }) => void
  updateText: (id: string, patch: Partial<TextProps>) => void
  updateFilters: (id: string, patch: Partial<Filters>) => void
  updateTransform: (id: string, patch: Partial<Clip['transform']>) => void
  moveClip: (id: string, trackId: string, start: number) => void
  /** drop a clip and push whatever it lands on along, the way a magnetic timeline does */
  rippleMove: (id: string, trackId: string, start: number) => void
  trimClip: (id: string, edge: 'left' | 'right', delta: number) => void
  splitAt: (time: number) => void
  splitClip: (id: string, time: number) => void
  deleteClip: (id: string, ripple?: boolean) => void
  deleteClips: (ids: string[], ripple?: boolean) => void
  duplicateClip: (id: string) => void
  duplicateClips: (ids: string[]) => void
  moveSelection: (ids: string[], delta: number, primaryId: string, trackId: string) => void
  groupSelection: () => void
  ungroupSelection: () => void
  detachAudio: (id: string) => void
  freezeFrame: (at?: number) => Promise<string | null>
  setTransition: (id: string, side: 'in' | 'out', t: Transition | null) => void
  /** copy this clip's transition onto every later clip on every picture track, the way CapCut's Apply to all does */
  applyTransitionToAll: (id: string) => number
  addKeyframe: (id: string, localTime: number) => void
  removeKeyframe: (id: string, index: number) => void
  clearKeyframes: (id: string) => void
  addTrack: (kind: TrackKind) => string
  removeTrack: (id: string) => void
  updateTrack: (id: string, patch: Partial<Track>) => void
  undo: () => void
  redo: () => void
  markSaved: () => void
}

let lastCommitAt = 0
let lastCommitKey = ''

export const useEditor = create<EditorState>((set, get) => {
  /** Clones the project, applies a mutation, and records one history step (coalescing rapid slider moves). */
  const commit = (fn: (p: Project) => void, key?: string) => {
    const s = get()
    const next = cloneProject(s.project)
    fn(next)
    normalizeProject(next)
    next.updatedAt = Date.now()
    const now = Date.now()
    const coalesce = !!key && key === lastCommitKey && now - lastCommitAt < 900
    lastCommitKey = key || ''
    lastCommitAt = now
    set({
      project: next,
      past: coalesce ? s.past : [...s.past.slice(-79), s.project],
      future: coalesce ? s.future : [],
    })
  }

  const findClip = (p: Project, id: string) => p.clips.find((x) => x.id === id)

  return {
    project: newProject(),
    assets: {},
    selectedId: null,
    selectedIds: [],
    selectMode: false,
    time: 0,
    playing: false,
    zoom: 64,
    past: [],
    future: [],
    savedAt: null,

    setProject: (p, assets) => set({ project: p, assets, selectedId: null, selectedIds: [], time: 0, playing: false, past: [], future: [] }),
    newProject: () => set({ project: newProject(), assets: {}, selectedId: null, selectedIds: [], time: 0, playing: false, past: [], future: [] }),
    renameProject: (name) => commit((p) => { p.name = name }, 'rename'),
    setAspect: (a) => commit((p) => { p.aspect = a }),
    setBackground: (patch) => commit((p) => { p.background = { ...p.background, ...patch } }, 'bg'),
    applyVelocity: (id, presetId) => {
      const st = get()
      const clip = st.project.clips.find((c) => c.id === id)
      if (!clip) return null
      const p = presetVelocity(presetId)
      const start = beatAlignedStart(clip, st.project.beats)
      commit((pr) => {
        const c = findClip(pr, id)
        if (!c) return
        c.speed = p.speed
        c.speedCurve = p.curve
        c.curveAmount = p.amount
        if (start !== null) c.start = start
      }, 'velocity')
      const after = get().project.clips.find((c) => c.id === id)
      return after ? { offsetMs: beatOffsetMs(after, get().project.beats) } : null
    },
    copyGrade: (id) => {
      const c = get().project.clips.find((x) => x.id === id)
      if (!c) return
      set({ gradeClipboard: { filters: { ...c.filters }, wheels: c.wheels ? { ...c.wheels } : undefined, hsl: c.hsl ? { ...c.hsl } : undefined } })
    },
    pasteGrade: (id) => {
      const g = get().gradeClipboard
      if (!g) return false
      commit((p) => {
        const c = findClip(p, id)
        if (!c) return
        c.filters = { ...g.filters }
        if (g.wheels) c.wheels = { ...g.wheels }
        if (g.hsl) c.hsl = { ...g.hsl }
      }, 'pasteGrade')
      return true
    },
    setLook: (patch) =>
      commit((p) => {
        p.look = { preset: 'none', amount: 1, filters: { ...NEUTRAL_LOOK }, ...(p.look || {}), ...patch }
      }, 'look'),
    setWatermark: (patch) =>
      commit((p) => { p.watermark = { ...WATERMARK_DEFAULT, ...(p.watermark || {}), ...patch } }, 'wm'),
    setFps: (fps) => commit((p) => { p.fps = fps }),
    setExportQuality: (patch) => {
      commit((p) => {
        p.exportQuality = { quality: '1080', fps: p.fps, bitrate: 12, ...(p.exportQuality || {}), ...patch }
      })
    },
    setPrimary: (id) => {
      const s = get()
      if (s.selectedIds.includes(id)) return set({ selectedId: id })
      return set({ selectedId: id, selectedIds: [id] })
    },

    setBeats: (times) => {
      commit((p) => {
        p.beats = [...times].sort((a, b) => a - b)
      })
    },
    setSelected: (id, additive) => {
      if (!id) return set({ selectedId: null, selectedIds: [] })
      const s = get()
      if (!additive) {
        // a grouped clip brings its whole group along, so a group never moves half way
        const clip = findClip(s.project, id)
        if (clip?.group) {
          const ids = s.project.clips.filter((c) => c.group === clip.group).map((c) => c.id)
          if (ids.length > 1) return set({ selectedId: id, selectedIds: ids })
        }
        return set({ selectedId: id, selectedIds: [id] })
      }
      const has = s.selectedIds.includes(id)
      const ids = has ? s.selectedIds.filter((x) => x !== id) : [...s.selectedIds, id]
      const primary = has ? ids[ids.length - 1] || null : id
      return set({ selectedId: primary, selectedIds: ids })
    },
    setTime: (t) => set({ time: Math.max(0, t) }),
    setPlaying: (b) => set({ playing: b }),
    setZoom: (z) => set({ zoom: Math.min(400, Math.max(8, z)) }),
    setSelectMode: (v) => set({ selectMode: v }),

    addAssets: (list) => {
      const assets = { ...get().assets }
      list.forEach((a) => { assets[a.id] = a })
      set({ assets })
    },

    updateAsset: (id, patch) => {
      const a = get().assets[id]
      if (!a) return
      set({ assets: { ...get().assets, [id]: { ...a, ...patch } } })
    },

    removeAsset: (id) => {
      const assets = { ...get().assets }
      delete assets[id]
      set({ assets })
      commit((p) => { p.clips = p.clips.filter((c) => c.assetId !== id) })
      const sel = get().selectedId
      if (sel && !get().project.clips.some((c) => c.id === sel)) set({ selectedId: null, selectedIds: [] })
    },

    addClipFromAsset: (assetId, trackId, at) => {
      const s = get()
      const asset = s.assets[assetId]
      if (!asset) return null
      const track = trackId ? s.project.tracks.find((t) => t.id === trackId) : compatibleTrack(s.project, asset)
      if (!track) return null
      // never stack a new clip on top of one already sitting at that moment: the
      // renderer draws one clip per track, so a stack looks like a lost clip
      let start = at ?? s.time
      const onTrack = clipsOnTrack(s.project, track.id)
      const last = onTrack[onTrack.length - 1]
      const clashes = onTrack.some((c) => start < c.start + c.duration - 0.001 && start + 0.05 > c.start)
      if (clashes && last) start = last.start + last.duration
      const clip = clipFromAsset(asset, track.id, start)
      commit((p) => { p.clips.push(clip) })
      set({ selectedId: clip.id, selectedIds: [clip.id] })
      return clip.id
    },

    addAdjustment: (at) => {
      const s = get()
      const track =
        s.project.tracks.find((t) => t.kind === 'overlay') ||
        (() => {
          const id = get().addTrack('overlay')
          return useEditor.getState().project.tracks.find((t) => t.id === id) || null
        })()
      if (!track) return null
      const start = at ?? s.time
      const clip = mkClip({ trackId: track.id, type: 'adjustment', name: 'Adjustment', start, duration: 3 })
      // a neutral layer would look like nothing happened, so it starts with a mild look
      clip.filters = { ...clip.filters, contrast: 1.08, saturation: 1.2 }
      commit((p) => { p.clips.push(clip) })
      set({ selectedId: clip.id, selectedIds: [clip.id] })
      return clip.id
    },

    addText: (at) => {
      const s = get()
      const track = s.project.tracks.find((t) => t.kind === 'text') || s.project.tracks[0]
      const clip = mkClip({ trackId: track.id, type: 'text', name: 'Text', start: at ?? s.time, duration: 4, text: defaultText() })
      commit((p) => { p.clips.push(clip) })
      set({ selectedId: clip.id, selectedIds: [clip.id] })
      return clip.id
    },

    addCaptions: (lines, patch, perLine) => {
      const s = get()
      const track = s.project.tracks.find((t) => t.kind === 'text') || s.project.tracks[0]
      const ids: string[] = []
      const clips = lines.map((line, i) => {
        const clip = mkClip({
          trackId: track.id,
          type: 'text',
          name: line.slice(0, 24),
          start: i * perLine,
          duration: perLine,
          text: { ...defaultText(), ...patch, content: line },
        })
        ids.push(clip.id)
        return clip
      })
      commit((p) => {
        p.clips.push(...clips)
      })
      set({ selectedId: ids[0] ?? null, selectedIds: ids[0] ? [ids[0]] : [] })
      return ids
    },

    addTimedCaptions: (items, patch, trackId, transform) => {
      const s = get()
      const wanted = trackId ? s.project.tracks.find((t) => t.id === trackId) : null
      const track = wanted || s.project.tracks.find((t) => t.kind === 'text') || s.project.tracks[0]
      const ids: string[] = []
      const clips = items.map((item) => {
        const start = Math.max(0, item.start)
        const duration = Math.max(0.4, Math.min(12, item.end - item.start))
        const clip = mkClip({
          trackId: track.id,
          type: 'text',
          name: item.text.slice(0, 24),
          start,
          duration,
          text: { ...defaultText(), ...patch, content: item.text },
          ...(transform ? { transform: { ...mkClip({ trackId: track.id, type: 'text', name: '', start, duration }).transform, ...transform } } : {}),
        })
        ids.push(clip.id)
        return clip
      })
      commit((p) => {
        p.clips.push(...clips)
      })
      set({ selectedId: ids[0] ?? null, selectedIds: ids[0] ? [ids[0]] : [] })
      return ids
    },

    applyTemplate: (tpl, textFor) => {
      const s = get()
      const existing = s.project.tracks.filter((t) => t.kind === 'text')
      // the renderer draws one clip per track, so every layer of a template needs
      // its own text track or only the last one is ever seen
      const tracks: Track[] = [...existing]
      const extra: Track[] = []
      while (tracks.length < tpl.layers.length) {
        const made = mkTrack('text', `Text ${tracks.length + 1}`)
        tracks.push(made)
        extra.push(made)
      }
      if (!tracks.length) {
        const made = mkTrack('text', 'Text')
        tracks.push(made)
        extra.push(made)
      }
      const clips: Clip[] = tpl.layers.map((layer, i) => {
        const clip = mkClip({
          trackId: tracks[i].id,
          type: 'text',
          name: textFor(layer.content),
          start: 0,
          duration: 4,
          text: { ...defaultText(), ...layer.patch, content: textFor(layer.content) } as TextProps,
        })
        clip.transform = { ...clip.transform, y: layer.y, scale: layer.scale }
        if (tpl.fadeIn) {
          clip.keyframes = [
            { time: 0, x: 0, y: layer.y, scale: layer.scale * 0.94, rotation: 0, opacity: 0 },
            { time: 0.6, x: 0, y: layer.y, scale: layer.scale, rotation: 0, opacity: 1 },
          ]
        }
        return clip
      })
      commit((p) => {
        p.aspect = tpl.aspect
        p.background = { ...p.background, type: 'color', color: tpl.bg }
        p.tracks.push(...extra)
        p.clips.push(...clips)
      })
      set({ selectedId: clips[clips.length - 1]?.id ?? null, selectedIds: clips.length ? [clips[clips.length - 1].id] : [] })
    },

    addShape: (shape, color, at) => {
      const s = get()
      const track = s.project.tracks.find((t) => t.kind === 'sticker') || (() => {
        const id = get().addTrack('sticker')
        return useEditor.getState().project.tracks.find((t) => t.id === id) || null
      })()
      if (!track) return null
      const clip = mkClip({ trackId: track.id, type: 'sticker', name: shape, start: at ?? s.time, duration: 3 })
      clip.sticker = { shape, color: color || '#ff6b1a' }
      commit((p) => { p.clips.push(clip) })
      set({ selectedId: clip.id, selectedIds: [clip.id] })
      return clip.id
    },

    addRig: (rigId, at) => {
      const s = get()
      const rig = rigById(rigId)
      if (!rig) return null
      const start = Math.max(0, at ?? s.time)
      const dur = 5
      // one clip per track shows at a time, so a figure in front of a setting needs
      // its own track: reuse a sticker track that is free here, else add one on top
      const busy = (trackId: string) =>
        s.project.clips.some((c) => c.trackId === trackId && c.start < start + dur && c.start + c.duration > start)
      const free = s.project.tracks.filter((t) => t.kind === 'sticker').find((t) => !busy(t.id))
      const trackId = free ? free.id : get().addTrack('sticker')
      const clip = mkClip({
        trackId,
        type: 'sticker',
        name: rig.name,
        start,
        duration: dur,
        sticker: { emoji: rig.kind === 'figure' ? '🧍' : '🏠' },
        rig: { id: rig.id },
      })
      commit((p) => { p.clips.push(clip) })
      set({ selectedId: clip.id, selectedIds: [clip.id] })
      // a character is never dropped in dead still: it starts breathing, and every
      // key that gives it life is an ordinary keyframe the user can edit or delete
      if (rig.kind === 'figure') get().setMotion(clip.id, 'idle')
      return clip.id
    },

    setMotion: (id, presetId, duration) => {
      commit((p) => {
        const c = findClip(p, id)
        if (!c) return
        const next = presetId ? applyPreset(c, presetById(presetId)!, duration ?? c.duration) : clearPreset(c)
        Object.assign(c, next)
      })
    },

    addSticker: (emoji, at) => {
      const s = get()
      const track = s.project.tracks.find((t) => t.kind === 'sticker') || s.project.tracks[0]
      const clip = mkClip({ trackId: track.id, type: 'sticker', name: `Sticker ${emoji}`, start: at ?? s.time, duration: 4, sticker: { emoji } })
      commit((p) => { p.clips.push(clip) })
      set({ selectedId: clip.id, selectedIds: [clip.id] })
      return clip.id
    },

    updateClip: (id, patch, opts) => {
      commit((p) => {
        const c = findClip(p, id)
        if (c) Object.assign(c, patch)
      }, opts?.history === false ? undefined : `clip:${id}:${Object.keys(patch).join(',')}`)
    },

    updateText: (id, patch) => {
      commit((p) => {
        const c = findClip(p, id)
        if (c && c.text) c.text = { ...c.text, ...patch }
      }, `text:${id}:${Object.keys(patch).join(',')}`)
    },

    updateFilters: (id, patch) => {
      commit((p) => {
        const c = findClip(p, id)
        if (c) c.filters = { ...c.filters, ...patch }
      }, `filters:${id}:${Object.keys(patch).join(',')}`)
    },

    updateTransform: (id, patch) => {
      commit((p) => {
        const c = findClip(p, id)
        if (c) c.transform = { ...c.transform, ...patch }
      }, `transform:${id}:${Object.keys(patch).join(',')}`)
    },

    rippleMove: (id, trackId, start) => {
      commit((p) => {
        const c = findClip(p, id)
        if (!c) return
        c.trackId = trackId
        // magnetic: a clip never sits inside one that already starts before it; it
        // slides to that clip's end instead, then pushes what it lands on
        let s = Math.max(0, start)
        for (let guard = 0; guard < 50; guard++) {
          const blocker = p.clips.find(
            (x) => x.trackId === trackId && x.id !== id && x.start < s - 0.001 && x.start + x.duration > s + 0.001,
          )
          if (!blocker) break
          s = blocker.start + blocker.duration
        }
        c.start = s
        const later = p.clips
          .filter((x) => x.trackId === trackId && x.id !== id && x.start >= s - 0.001)
          .sort((a, b) => a.start - b.start)
        let cursor = s + c.duration
        for (const x of later) {
          if (x.start < cursor - 0.001) {
            x.start = cursor
            cursor = x.start + x.duration
          } else {
            cursor = Math.max(cursor, x.start + x.duration)
          }
        }
      })
    },
    moveClip: (id, trackId, start) => {
      commit((p) => {
        const c = findClip(p, id)
        if (!c) return
        c.trackId = trackId
        c.start = Math.max(0, start)
      })
    },

    trimClip: (id, edge, delta) => {
      commit((p) => {
        const c = findClip(p, id)
        if (c) applyTrim(c, edge, delta)
      })
    },

    splitAt: (time) => {
      const s = get()
      const sel = findClip(s.project, s.selectedId || '')
      if (sel && time > sel.start + 0.05 && time < sel.start + sel.duration - 0.05) {
        get().splitClip(sel.id, time)
        return
      }
      const targets = s.project.clips.filter((c) => time > c.start + 0.05 && time < c.start + c.duration - 0.05)
      if (!targets.length) return
      commit((p) => {
        for (const t of targets) {
          const c = findClip(p, t.id)
          if (c) splitClipInPlace(c, p, time)
        }
      })
    },

    splitClip: (id, time) => {
      commit((p) => {
        const c = findClip(p, id)
        if (c) splitClipInPlace(c, p, time)
      })
    },

    deleteClip: (id, ripple) => {
      commit((p) => {
        const c = findClip(p, id)
        if (!c) return
        const end = c.start + c.duration
        p.clips = p.clips.filter((x) => x.id !== id)
        if (ripple) {
          p.clips.forEach((x) => {
            if (x.trackId === c.trackId && x.start >= end - 0.001) x.start -= c.duration
          })
        }
      })
      set({ selectedId: null, selectedIds: [] })
    },

    deleteClips: (ids, ripple) => {
      if (!ids.length) return
      commit((p) => {
        const targets = ids.map((id) => findClip(p, id)).filter(Boolean) as Clip[]
        if (!targets.length) return
        const spans = targets.map((c) => ({ trackId: c.trackId, start: c.start, duration: c.duration }))
        p.clips = p.clips.filter((x) => !ids.includes(x.id))
        if (ripple) {
          for (const sp of spans) {
            p.clips.forEach((x) => {
              if (x.trackId === sp.trackId && x.start >= sp.start + sp.duration - 0.001) x.start -= sp.duration
            })
          }
        }
      })
      set({ selectedId: null, selectedIds: [] })
    },

    duplicateClips: (ids) => {
      const s = get()
      const copies: Clip[] = []
      for (const id of ids) {
        const c = findClip(s.project, id)
        if (!c) continue
        copies.push({ ...JSON.parse(JSON.stringify(c)), id: uid('clip'), start: c.start + c.duration })
      }
      if (!copies.length) return
      commit((p) => { p.clips.push(...copies) })
      set({ selectedId: copies[copies.length - 1].id, selectedIds: copies.map((c) => c.id) })
    },

    groupSelection: () => {
      const ids = get().selectedIds
      if (ids.length < 2) return
      const gid = uid('grp')
      commit((p) => {
        for (const c of p.clips) if (ids.includes(c.id)) c.group = gid
      })
    },

    ungroupSelection: () => {
      const ids = get().selectedIds
      if (!ids.length) return
      commit((p) => {
        for (const c of p.clips) if (ids.includes(c.id)) delete c.group
      })
    },

    moveSelection: (ids, delta, primaryId, trackId) => {
      if (!ids.length) return
      commit((p) => {
        // dragging one member of a group drags the whole group
        const groups = new Set(p.clips.filter((c) => ids.includes(c.id) && c.group).map((c) => c.group as string))
        const wide = groups.size
          ? Array.from(new Set([...ids, ...p.clips.filter((c) => c.group && groups.has(c.group)).map((c) => c.id)]))
          : ids
        const targets = wide.map((id) => findClip(p, id)).filter(Boolean) as Clip[]
        if (!targets.length) return
        const minStart = Math.min(...targets.map((c) => c.start))
        const d = Math.max(delta, -minStart)
        for (const c of targets) {
          c.start = Math.max(0, c.start + d)
          if (c.id === primaryId && trackId) c.trackId = trackId
        }
      })
    },

    duplicateClip: (id) => {
      const c = findClip(get().project, id)
      if (!c) return
      const copy: Clip = { ...JSON.parse(JSON.stringify(c)), id: uid('clip'), start: c.start + c.duration }
      commit((p) => { p.clips.push(copy) })
      set({ selectedId: copy.id, selectedIds: [copy.id] })
    },

    freezeFrame: async (at) => {
      const s = get()
      const t = at ?? s.time
      // the clip being watched: the topmost visible track with a clip under the playhead
      let target: Clip | null = null
      for (const track of [...s.project.tracks].reverse()) {
        if (track.kind === 'audio' || track.hidden) continue
        const c = activeClipOnTrack(s.project, track.id, t)
        if (c) { target = c; break }
      }
      if (!target) return null
      const blob = await captureFrame(s.project, s.assets, t)
      if (!blob) return null
      const asset = await probeFile(new File([blob], `${target.name} freeze.png`, { type: 'image/png' }))
      if (!asset.width) return null
      get().addAssets([asset])
      const id = get().addClipFromAsset(asset.id, target.trackId, target.start + target.duration)
      if (!id) return null
      get().updateClip(id, { duration: 1, name: `${target.name} freeze` })
      return id
    },

    detachAudio: (id) => {
      const s = get()
      const c = findClip(s.project, id)
      if (!c || !c.assetId) return
      const asset = s.assets[c.assetId]
      if (!asset || asset.kind === 'image') return
      const audioTrack = s.project.tracks.find((t) => t.kind === 'audio')
      if (!audioTrack) return
      const clip = detachedAudioClip(c, audioTrack.id)
      commit((p) => {
        p.clips.push(clip)
        const src = findClip(p, id)
        if (src) src.muted = true
      })
      set({ selectedId: clip.id, selectedIds: [clip.id] })
    },

    setTransition: (id, side, t) => {
      commit((p) => {
        const c = findClip(p, id)
        if (!c) return
        if (side === 'in') c.transitionIn = t
        else c.transitionOut = t
      })
    },

    applyTransitionToAll: (id) => {
      const src = get().project.clips.find((c) => c.id === id)
      if (!src) return 0
      const trans = src.transitionIn ? { ...src.transitionIn } : null
      let touched = 0
      commit((p) => {
        for (const track of p.tracks) {
          if (track.kind === 'audio') continue
          const list = p.clips.filter((c) => c.trackId === track.id).sort((a, b) => a.start - b.start)
          // the first clip on a track has nothing to come from, so it keeps no incoming transition
          list.forEach((c, i) => {
            if (i === 0) return
            c.transitionIn = trans ? { ...trans } : null
            touched++
          })
        }
      }, 'transAll')
      return touched
    },

    addKeyframe: (id, localTime) => {
      commit((p) => {
        const c = findClip(p, id)
        if (!c) return
        const t = Math.max(0, Math.min(c.duration, localTime))
        const kf: Keyframe = { time: t, ...c.transform }
        c.keyframes = c.keyframes.filter((k) => Math.abs(k.time - t) > 0.03)
        c.keyframes.push(kf)
        c.keyframes.sort((a, b) => a.time - b.time)
      })
    },

    removeKeyframe: (id, index) => {
      commit((p) => {
        const c = findClip(p, id)
        if (c) c.keyframes.splice(index, 1)
      })
    },

    clearKeyframes: (id) => {
      commit((p) => {
        const c = findClip(p, id)
        if (c) c.keyframes = []
      })
    },

    addTrack: (kind) => {
      const same = get().project.tracks.filter((t) => t.kind === kind).length
      const track = { ...mkTrack(kind, `${kind[0].toUpperCase()}${kind.slice(1)} ${same + 1}`), custom: true }
      commit((p) => {
        const idx = p.tracks.findIndex((t) => t.kind === kind)
        p.tracks.splice(idx < 0 ? 0 : idx, 0, track)
      })
      return track.id
    },

    removeTrack: (id) => {
      commit((p) => {
        if (p.tracks.length <= 1) return
        p.tracks = p.tracks.filter((t) => t.id !== id)
        p.clips = p.clips.filter((c) => c.trackId !== id)
      })
    },

    updateTrack: (id, patch) => {
      commit((p) => {
        const t = p.tracks.find((x) => x.id === id)
        if (t) Object.assign(t, patch)
      }, `track:${id}`)
    },

    undo: () => {
      const s = get()
      if (!s.past.length) return
      set({ project: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.project, ...s.future].slice(0, 80) })
    },

    redo: () => {
      const s = get()
      if (!s.future.length) return
      set({ project: s.future[0], past: [...s.past, s.project].slice(-80), future: s.future.slice(1) })
    },

    markSaved: () => set({ savedAt: Date.now() }),
  }
})

// a handle for the browser harnesses: they read the live project instead of guessing
;(globalThis as Record<string, unknown>).__editor = useEditor
