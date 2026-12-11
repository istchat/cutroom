import type { MediaAsset, Project } from '../types'
import { decodeAudio } from './media'

export async function decodeAll(project: Project, assets: Record<string, MediaAsset>): Promise<Map<string, AudioBuffer>> {
  const ids = new Set<string>()
  project.clips.forEach((c) => { if (c.assetId) ids.add(c.assetId) })
  const map = new Map<string, AudioBuffer>()
  for (const id of ids) {
    const asset = assets[id]
    if (!asset || asset.kind === 'image') continue
    const buf = await decodeAudio(asset.blob)
    if (buf) map.set(id, buf)
  }
  return map
}

function reversed(ctx: BaseAudioContext, buf: AudioBuffer): AudioBuffer {
  const out = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate)
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const src = buf.getChannelData(c)
    const dst = out.getChannelData(c)
    for (let i = 0; i < src.length; i++) dst[i] = src[src.length - 1 - i]
  }
  return out
}

export function hasAudibleClips(project: Project, assets: Record<string, MediaAsset>): boolean {
  return project.clips.some((c) => {
    if (c.type === 'text' || c.type === 'sticker' || c.type === 'image') return false
    if (c.muted) return false
    const track = project.tracks.find((t) => t.id === c.trackId)
    if (track?.muted) return false
    const asset = c.assetId ? assets[c.assetId] : undefined
    return !!asset && asset.kind !== 'image'
  })
}

/** Schedules every clip's audio on any BaseAudioContext (offline for export, live for preview). */
export function scheduleMix(
  ctx: BaseAudioContext,
  destination: AudioNode,
  project: Project,
  assets: Record<string, MediaAsset>,
  buffers: Map<string, AudioBuffer>,
  timeShift = 0,
) {
  for (const clip of project.clips) {
    if (clip.type === 'text' || clip.type === 'sticker' || clip.type === 'image') continue
    if (clip.muted) continue
    const track = project.tracks.find((t) => t.id === clip.trackId)
    if (!track || track.muted) continue
    const asset = clip.assetId ? assets[clip.assetId] : undefined
    if (!asset) continue
    const buf = buffers.get(asset.id)
    if (!buf) continue
    const src = ctx.createBufferSource()
    const useBuf = clip.reverse ? reversed(ctx, buf) : buf
    src.buffer = useBuf
    src.playbackRate.value = clip.speed
    const gain = ctx.createGain()
    const vol = Math.max(0, Math.min(4, clip.volume)) * Math.max(0, track.volume ?? 1)
    const start = clip.start + timeShift
    const dur = clip.duration
    const fadeIn = Math.max(0, Math.min(clip.fadeIn, dur / 2))
    const fadeOut = Math.max(0, Math.min(clip.fadeOut, dur / 2))
    const g = gain.gain
    g.setValueAtTime(fadeIn > 0 ? 0 : vol, start)
    if (fadeIn > 0) g.linearRampToValueAtTime(vol, start + fadeIn)
    if (fadeOut > 0) {
      g.setValueAtTime(vol, Math.max(start + fadeIn, start + dur - fadeOut))
      g.linearRampToValueAtTime(0, start + dur)
    }
    src.connect(gain)
    gain.connect(destination)
    const span = Math.min(dur * clip.speed, Math.max(0.01, useBuf.duration))
    let offset = clip.inPoint
    if (clip.reverse) offset = Math.max(0, useBuf.duration - clip.inPoint - span)
    offset = Math.min(offset, Math.max(0, useBuf.duration - 0.01))
    try {
      src.start(Math.max(0, start), offset, Math.min(span, useBuf.duration - offset))
    } catch {
      /* ignore scheduling errors for zero-length clips */
    }
  }
}

export async function renderMix(
  project: Project,
  assets: Record<string, MediaAsset>,
  duration: number,
  sampleRate = 48000,
): Promise<AudioBuffer | null> {
  if (!hasAudibleClips(project, assets) || duration <= 0) return null
  const buffers = await decodeAll(project, assets)
  if (!buffers.size) return null
  const OfflineCtor: any = (globalThis as any).OfflineAudioContext
  if (!OfflineCtor) return null
  const ctx: OfflineAudioContext = new OfflineCtor(2, Math.ceil(duration * sampleRate), sampleRate)
  scheduleMix(ctx, ctx.destination, project, assets, buffers)
  return await ctx.startRendering()
}
