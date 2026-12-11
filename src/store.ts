import { create } from 'zustand'
import type { AspectKey, Clip, ClipType, Filters, Keyframe, MediaAsset, Project, TextProps, Track, TrackKind, Transition } from './types'
import { uid } from './lib/media'

export const DEFAULT_FILTERS: Filters = {
  brightness: 1,
  contrast: 1,
  saturation: 1,
  hue: 0,
  blur: 0,
  grayscale: 0,
  sepia: 0,
  vignette: 0,
}

export function defaultText(): TextProps {
  return {
    content: 'Your text here',
    fontFamily: 'Inter, system-ui, sans-serif',
    fontSize: 72,
    fontWeight: 800,
    color: '#ffffff',
    align: 'center',
    lineHeight: 1.2,
    letterSpacing: 0,
    strokeColor: '#000000',
    strokeWidth: 0,
    backgroundColor: 'transparent',
    padding: 12,
    shadow: true,
    italic: false,
    uppercase: false,
    highlight: false,
  }
}

export function mkTrack(kind: TrackKind, name: string): Track {
  return { id: uid('track'), kind, name, muted: false, hidden: false, locked: false, volume: 1 }
}

export function mkClip(partial: Partial<Clip> & { trackId: string; type: ClipType; name: string }): Clip {
  return {
    id: uid('clip'),
    assetId: undefined,
    start: 0,
    duration: 4,
    inPoint: 0,
    speed: 1,
    reverse: false,
    volume: 1,
    muted: false,
    fadeIn: 0,
    fadeOut: 0,
    transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
    keyframes: [],
    filters: { ...DEFAULT_FILTERS },
    crop: { top: 0, right: 0, bottom: 0, left: 0 },
    flipH: false,
    flipV: false,
    blendMode: 'source-over',
    chroma: { enabled: false, color: '#00ff00', similarity: 40, smoothness: 10 },
    transitionIn: null,
    transitionOut: null,
    ...partial,
  }
}

export function newProject(name = 'Untitled project'): Project {
  const tracks: Track[] = [
    mkTrack('text', 'Text'),
    mkTrack('sticker', 'Stickers'),
    mkTrack('overlay', 'Overlay'),
    mkTrack('video', 'Video'),
    mkTrack('audio', 'Audio'),
  ]
  return {
    id: uid('proj'),
    name,
    aspect: '16:9',
    fps: 30,
    background: { type: 'color', color: '#000000', blur: 24 },
    tracks,
    clips: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
}

export function projectDuration(p: Project): number {
  return p.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)
}

export function clipEnd(c: Clip): number {
  return c.start + c.duration
}

export function clipsOnTrack(p: Project, trackId: string): Clip[] {
  return p.clips.filter((c) => c.trackId === trackId).sort((a, b) => a.start - b.start)
}

export function trackById(p: Project, id: string): Track | undefined {
  return p.tracks.find((t) => t.id === id)
}

export function activeClipOnTrack(p: Project, trackId: string, time: number): Clip | null {
  let found: Clip | null = null
  for (const c of p.clips) {
    if (c.trackId !== trackId) continue
    if (time >= c.start && time < c.start + c.duration) {
      if (!found || c.start > found.start) found = c
    }
  }
  return found
}

function cloneProject(p: Project): Project {
  return JSON.parse(JSON.stringify(p)) as Project
}

function sortClips(p: Project) {
  p.clips.sort((a, b) => a.start - b.start)
}

function normalize(p: Project) {
  p.clips.forEach((c) => {
    c.duration = Math.max(0.04, c.duration)
    c.start = Math.max(0, c.start)
    c.speed = Math.min(10, Math.max(0.1, c.speed))
  })
  sortClips(p)
}

export interface EditorState {
  project: Project
  assets: Record<string, MediaAsset>
  selectedId: string | null
  time: number
  playing: boolean
  zoom: number // pixels per second
  past: Project[]
  future: Project[]
  savedAt: number | null
  setProject: (p: Project, assets: Record<string, MediaAsset>) => void
  newProject: () => void
  renameProject: (name: string) => void
  setAspect: (a: AspectKey) => void
  setBackground: (patch: Partial<Project['background']>) => void
  setFps: (fps: number) => void
  setSelected: (id: string | null) => void
  setTime: (t: number) => void
  setPlaying: (b: boolean) => void
  setZoom: (z: number) => void
  addAssets: (assets: MediaAsset[]) => void
  removeAsset: (id: string) => void
  addClipFromAsset: (assetId: string, trackId?: string, at?: number) => string | null
  addText: (at?: number) => string
  addSticker: (emoji: string, at?: number) => string
  updateClip: (id: string, patch: Partial<Clip>, opts?: { history?: boolean }) => void
  updateText: (id: string, patch: Partial<TextProps>) => void
  updateFilters: (id: string, patch: Partial<Filters>) => void
  updateTransform: (id: string, patch: Partial<Clip['transform']>) => void
  moveClip: (id: string, trackId: string, start: number) => void
  trimClip: (id: string, edge: 'left' | 'right', delta: number) => void
  splitAt: (time: number) => void
  splitClip: (id: string, time: number) => void
  deleteClip: (id: string, ripple?: boolean) => void
  duplicateClip: (id: string) => void
  detachAudio: (id: string) => void
  setTransition: (id: string, side: 'in' | 'out', t: Transition | null) => void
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
  const commit = (fn: (p: Project) => void, key?: string) => {
    const s = get()
    const next = cloneProject(s.project)
    fn(next)
    normalize(next)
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

  const compatTrack = (p: Project, asset: MediaAsset): Track | undefined => {
    if (asset.kind === 'audio') return p.tracks.find((t) => t.kind === 'audio')
    return p.tracks.find((t) => t.kind === 'video')
  }

  return {
    project: newProject(),
    assets: {},
    selectedId: null,
    time: 0,
    playing: false,
    zoom: 64,
    past: [],
    future: [],
    savedAt: null,

    setProject: (p, assets) => set({ project: p, assets, selectedId: null, time: 0, playing: false, past: [], future: [] }),
    newProject: () => set({ project: newProject(), assets: {}, selectedId: null, time: 0, playing: false, past: [], future: [] }),
    renameProject: (name) => commit((p) => { p.name = name }, 'rename'),
    setAspect: (a) => commit((p) => { p.aspect = a }),
    setBackground: (patch) => commit((p) => { p.background = { ...p.background, ...patch } }, 'bg'),
    setFps: (fps) => commit((p) => { p.fps = fps }),
    setSelected: (id) => set({ selectedId: id }),
    setTime: (t) => set({ time: Math.max(0, t) }),
    setPlaying: (b) => set({ playing: b }),
    setZoom: (z) => set({ zoom: Math.min(400, Math.max(8, z)) }),

    addAssets: (list) => {
      const s = get()
      const assets = { ...s.assets }
      list.forEach((a) => { assets[a.id] = a })
      set({ assets })
    },

    removeAsset: (id) => {
      const s = get()
      const assets = { ...s.assets }
      delete assets[id]
      set({ assets })
      commit((p) => { p.clips = p.clips.filter((c) => c.assetId !== id) })
      const sel = get().selectedId
      if (sel && !get().project.clips.some((c) => c.id === sel)) set({ selectedId: null })
    },

    addClipFromAsset: (assetId, trackId, at) => {
      const s = get()
      const asset = s.assets[assetId]
      if (!asset) return null
      const track = trackId ? s.project.tracks.find((t) => t.id === trackId) : compatTrack(s.project, asset)
      if (!track) return null
      const start = at ?? (s.project.clips.length ? Math.max(0, s.time) : 0)
      const clip = mkClip({
        trackId: track.id,
        type: asset.kind === 'audio' ? 'audio' : asset.kind === 'image' ? 'image' : 'video',
        name: asset.name,
        assetId,
        start,
        duration: asset.kind === 'image' ? 5 : Math.max(0.2, asset.duration || 5),
      })
      commit((p) => { p.clips.push(clip) })
      set({ selectedId: clip.id })
      return clip.id
    },

    addText: (at) => {
      const s = get()
      const track = s.project.tracks.find((t) => t.kind === 'text') || s.project.tracks[0]
      const clip = mkClip({ trackId: track.id, type: 'text', name: 'Text', start: at ?? s.time, duration: 4, text: defaultText() })
      commit((p) => { p.clips.push(clip) })
      set({ selectedId: clip.id })
      return clip.id
    },

    addSticker: (emoji, at) => {
      const s = get()
      const track = s.project.tracks.find((t) => t.kind === 'sticker') || s.project.tracks[0]
      const clip = mkClip({ trackId: track.id, type: 'sticker', name: `Sticker ${emoji}`, start: at ?? s.time, duration: 4, sticker: { emoji } })
      commit((p) => { p.clips.push(clip) })
      set({ selectedId: clip.id })
      return clip.id
    },

    updateClip: (id, patch, opts) => {
      commit((p) => {
        const c = p.clips.find((x) => x.id === id)
        if (c) Object.assign(c, patch)
      }, opts?.history === false ? undefined : `clip:${id}:${Object.keys(patch).join(',')}`)
    },

    updateText: (id, patch) => {
      commit((p) => {
        const c = p.clips.find((x) => x.id === id)
        if (c && c.text) c.text = { ...c.text, ...patch }
      }, `text:${id}:${Object.keys(patch).join(',')}`)
    },

    updateFilters: (id, patch) => {
      commit((p) => {
        const c = p.clips.find((x) => x.id === id)
        if (c) c.filters = { ...c.filters, ...patch }
      }, `filters:${id}:${Object.keys(patch).join(',')}`)
    },

    updateTransform: (id, patch) => {
      commit((p) => {
        const c = p.clips.find((x) => x.id === id)
        if (c) c.transform = { ...c.transform, ...patch }
      }, `transform:${id}:${Object.keys(patch).join(',')}`)
    },

    moveClip: (id, trackId, start) => {
      commit((p) => {
        const c = p.clips.find((x) => x.id === id)
        if (!c) return
        c.trackId = trackId
        c.start = Math.max(0, start)
      })
    },

    trimClip: (id, edge, delta) => {
      commit((p) => {
        const c = p.clips.find((x) => x.id === id)
        if (!c) return
        if (edge === 'left') {
          const maxDelta = c.duration - 0.1
          const d = Math.min(delta, maxDelta)
          if (d >= 0) {
            c.start += d
            c.duration -= d
            if (!c.reverse) c.inPoint += d * c.speed
          } else {
            const back = Math.min(-d, c.inPoint / Math.max(0.0001, c.speed))
            c.start -= back
            c.duration += back
            if (!c.reverse) c.inPoint -= back * c.speed
          }
        } else {
          const d = delta
          if (d >= 0) {
            c.duration += d
          } else {
            const cut = Math.min(-d, c.duration - 0.1)
            c.duration -= cut
            if (c.reverse) c.inPoint += cut * c.speed
          }
        }
      })
    },

    splitAt: (time) => {
      const s = get()
      const sel = s.project.clips.find((c) => c.id === s.selectedId)
      if (sel && time > sel.start + 0.05 && time < sel.start + sel.duration - 0.05) {
        get().splitClip(sel.id, time)
        return
      }
      const targets = s.project.clips.filter((c) => time > c.start + 0.05 && time < c.start + c.duration - 0.05)
      if (!targets.length) return
      commit((p) => {
        for (const t of targets) {
          const c = p.clips.find((x) => x.id === t.id)
          if (!c) continue
          splitClipInPlace(c, p, time)
        }
      })
    },

    splitClip: (id, time) => {
      commit((p) => {
        const c = p.clips.find((x) => x.id === id)
        if (!c) return
        splitClipInPlace(c, p, time)
      })
    },

    deleteClip: (id, ripple) => {
      commit((p) => {
        const c = p.clips.find((x) => x.id === id)
        if (!c) return
        const end = c.start + c.duration
        p.clips = p.clips.filter((x) => x.id !== id)
        if (ripple) {
          p.clips.forEach((x) => {
            if (x.trackId === c.trackId && x.start >= end - 0.001) x.start -= c.duration
          })
        }
      })
      set({ selectedId: null })
    },

    duplicateClip: (id) => {
      const s = get()
      const c = s.project.clips.find((x) => x.id === id)
      if (!c) return
      const copy: Clip = { ...JSON.parse(JSON.stringify(c)), id: uid('clip'), start: c.start + c.duration }
      commit((p) => { p.clips.push(copy) })
      set({ selectedId: copy.id })
    },

    detachAudio: (id) => {
      const s = get()
      const c = s.project.clips.find((x) => x.id === id)
      if (!c || !c.assetId) return
      const asset = s.assets[c.assetId]
      if (!asset || asset.kind === 'image') return
      const audioTrack = s.project.tracks.find((t) => t.kind === 'audio')
      if (!audioTrack) return
      const clip = mkClip({
        trackId: audioTrack.id,
        type: 'audio',
        name: `${c.name} (audio)`,
        assetId: c.assetId,
        start: c.start,
        duration: c.duration,
        inPoint: c.inPoint,
        speed: c.speed,
        reverse: c.reverse,
        volume: c.volume,
        fadeIn: c.fadeIn,
        fadeOut: c.fadeOut,
      })
      commit((p) => {
        p.clips.push(clip)
        const src = p.clips.find((x) => x.id === id)
        if (src) src.muted = true
      })
      set({ selectedId: clip.id })
    },

    setTransition: (id, side, t) => {
      commit((p) => {
        const c = p.clips.find((x) => x.id === id)
        if (!c) return
        if (side === 'in') c.transitionIn = t
        else c.transitionOut = t
      })
    },

    addKeyframe: (id, localTime) => {
      commit((p) => {
        const c = p.clips.find((x) => x.id === id)
        if (!c) return
        const t = Math.max(0, Math.min(c.duration, localTime))
        const kf: Keyframe = {
          time: t,
          x: c.transform.x,
          y: c.transform.y,
          scale: c.transform.scale,
          rotation: c.transform.rotation,
          opacity: c.transform.opacity,
        }
        c.keyframes = c.keyframes.filter((k) => Math.abs(k.time - t) > 0.03)
        c.keyframes.push(kf)
        c.keyframes.sort((a, b) => a.time - b.time)
      })
    },

    removeKeyframe: (id, index) => {
      commit((p) => {
        const c = p.clips.find((x) => x.id === id)
        if (!c) return
        c.keyframes.splice(index, 1)
      })
    },

    clearKeyframes: (id) => {
      commit((p) => {
        const c = p.clips.find((x) => x.id === id)
        if (c) c.keyframes = []
      })
    },

    addTrack: (kind) => {
      const s = get()
      const same = s.project.tracks.filter((t) => t.kind === kind).length
      const track = mkTrack(kind, `${kind[0].toUpperCase()}${kind.slice(1)} ${same + 1}`)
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
      const prev = s.past[s.past.length - 1]
      set({ project: prev, past: s.past.slice(0, -1), future: [s.project, ...s.future].slice(0, 80) })
    },

    redo: () => {
      const s = get()
      if (!s.future.length) return
      const next = s.future[0]
      set({ project: next, past: [...s.past, s.project].slice(-80), future: s.future.slice(1) })
    },

    markSaved: () => set({ savedAt: Date.now() }),
  }
})

function splitClipInPlace(c: Clip, p: Project, time: number) {
  const local = time - c.start
  const right: Clip = JSON.parse(JSON.stringify(c))
  right.id = uid('clip')
  right.start = time
  right.duration = c.duration - local
  if (!c.reverse) right.inPoint = c.inPoint + local * c.speed
  right.keyframes = (right.keyframes || [])
    .filter((k) => k.time >= local)
    .map((k) => ({ ...k, time: k.time - local }))
  c.duration = local
  c.keyframes = (c.keyframes || []).filter((k) => k.time <= local)
  p.clips.push(right)
}
