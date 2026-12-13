import type { MediaAsset, Project } from '../types'
import { decodeAudio } from './media'
import { timeStretch } from './stretch'
import { buildVoiceFx } from './audioFx'
import { buildVoiceChanger } from './voiceFx'
import { buildTrackChain, type TrackChain } from './trackMix'
import { sourceOffsetAnimated, speedAt } from './animate'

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
  trackMeters?: Map<string, AnalyserNode>,
) {
  // one strip per track: the compressor has to hear the whole track, not each
  // clip on its own, and the meters read what the track actually sends out
  const chains = new Map<string, TrackChain>()
  const chainFor = (trackId: string, mix: Parameters<typeof buildTrackChain>[1]) => {
    const found = chains.get(trackId)
    if (found) return found
    const made = buildTrackChain(ctx, mix, !!trackMeters)
    made.output.connect(destination)
    if (made.meter && trackMeters) trackMeters.set(trackId, made.meter)
    chains.set(trackId, made)
    return made
  }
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
    // an animated speed is a rate ramp, which the stretch path cannot do, so a
    // keyframed clip is always resampled and its rate follows the same integral
    const speedTrack = clip.anim?.speed?.length ? clip.anim!.speed : null
    const totalSource = speedTrack ? sourceOffsetAnimated(clip, clip.duration) : clip.duration * clip.speed
    const preserve = !speedTrack && !!clip.preservePitch && Math.abs(clip.speed - 1) > 0.01
    const playBuf = preserve
      ? timeStretch(useBuf, clip.inPoint, Math.min(useBuf.duration, clip.inPoint + totalSource), clip.duration)
      : useBuf
    src.buffer = playBuf
    src.playbackRate.value = preserve ? 1 : clip.speed
    if (speedTrack) {
      const at = clip.start + timeShift
      src.playbackRate.setValueAtTime(speedAt(clip, 0), at)
      for (const k of [...speedTrack].sort((x, y) => x.time - y.time)) {
        const v = Math.max(0.05, Math.min(10, k.value))
        src.playbackRate.linearRampToValueAtTime(v, at + Math.max(0, Math.min(clip.duration, k.time)))
      }
    }
    const gain = ctx.createGain()
    const vol = Math.max(0, Math.min(4, clip.volume)) * Math.max(0, track.volume ?? 1)
    const start = clip.start + timeShift
    const dur = clip.duration
    const fadeIn = Math.max(0, Math.min(clip.fadeIn, dur / 2))
    const fadeOut = Math.max(0, Math.min(clip.fadeOut, dur / 2))
    // one gain envelope: the fades, plus a dip wherever a voice clip is speaking
    const pts: { t: number; v: number }[] = [{ t: start, v: fadeIn > 0 ? 0 : vol }]
    if (fadeIn > 0) pts.push({ t: start + fadeIn, v: vol })
    if (fadeOut > 0) {
      pts.push({ t: start + dur - fadeOut, v: vol })
      pts.push({ t: start + dur, v: 0 })
    }
    const duck = Math.max(0, Math.min(1, clip.duck || 0))
    if (duck > 0) {
      const low = vol * (1 - duck)
      const ramp = 0.18
      for (const other of project.clips) {
        if (other.id === clip.id || !other.voice || other.muted) continue
        const otherTrack = project.tracks.find((t) => t.id === other.trackId)
        if (otherTrack?.muted) continue
        const a = Math.max(start, other.start + timeShift - ramp)
        const b = Math.min(start + dur, other.start + other.duration + timeShift + ramp)
        if (b <= a) continue
        pts.push({ t: a, v: vol })
        pts.push({ t: Math.min(b, a + ramp), v: low })
        pts.push({ t: Math.max(a, b - ramp), v: low })
        pts.push({ t: b, v: vol })
      }
    }
    // an animated volume becomes extra envelope points, so the gain follows the
    // keyframes in the preview and in the export alike
    const volTrack = clip.anim?.volume
    if (volTrack && volTrack.length) {
      for (const k of volTrack) {
        const v = Math.max(0, Math.min(4, k.value)) * Math.max(0, track.volume ?? 1)
        pts.push({ t: start + Math.max(0, Math.min(dur, k.time)), v })
      }
    }
    const raw = pts
      .filter((p) => p.t >= start - 0.001 && p.t <= start + dur + 0.001)
      .sort((x, y) => x.t - y.t)
    // two points at the same instant: the later one wins, so an animated volume
    // replaces the clip's static value at its own start time
    const env: typeof raw = []
    for (const p of raw) {
      if (env.length && Math.abs(env[env.length - 1].t - p.t) < 0.0005) env[env.length - 1] = p
      else env.push(p)
    }
    const g = gain.gain
    g.setValueAtTime(env[0]?.v ?? vol, start)
    for (let i = 1; i < env.length; i++) {
      if (env[i].t > env[i - 1].t + 0.0005) g.linearRampToValueAtTime(env[i].v, env[i].t)
    }
    const span = preserve
      ? Math.min(dur, Math.max(0.01, playBuf.duration))
      : Math.min(totalSource, Math.max(0.01, playBuf.duration))
    let offset = preserve ? 0 : clip.inPoint
    if (!preserve && clip.reverse) offset = Math.max(0, playBuf.duration - clip.inPoint - span)
    offset = Math.min(offset, Math.max(0, playBuf.duration - 0.01))
    // voice cleanup sits between the source and the fade gain, so the fades and
    // the ducking still land on top of it, in the preview and in the export alike
    const changer = buildVoiceChanger(ctx, clip.voiceFx)
    const fx = buildVoiceFx(ctx, playBuf, offset, span, clip, Math.max(0, start), dur)
    // the changer sits first so the cleanup and the fades work on what it produced
    let tail: AudioNode = src
    if (changer) {
      tail.connect(changer.input)
      tail = changer.output
    }
    if (fx) {
      tail.connect(fx.input)
      tail = fx.output
    }
    tail.connect(gain)
    gain.connect(chainFor(track.id, track.mix).input)
    try {
      src.start(Math.max(0, start), offset, Math.min(span, playBuf.duration - offset))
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
