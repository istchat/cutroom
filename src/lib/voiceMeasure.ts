import { useEditor } from '../store'
import { probeFile } from './media'
import { renderMix } from './audio'
import { takeProblem, supportedMime } from './voiceover'

/** Voice-over check: does a take reach the audio track, and is it audible in the export mix? */

function wav(buf: AudioBuffer): Blob {
  const ch = buf.getChannelData(0)
  const rate = buf.sampleRate
  const bytes = new ArrayBuffer(44 + ch.length * 2)
  const v = new DataView(bytes)
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + ch.length * 2, true); str(8, 'WAVE')
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, ch.length * 2, true)
  for (let i = 0; i < ch.length; i++) {
    const s = Math.max(-1, Math.min(1, ch[i]))
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return new Blob([bytes], { type: 'audio/wav' })
}

/** A tone rendered offline, so the check has a signal without needing a microphone. */
async function tone(seconds: number): Promise<Blob> {
  const Ctor: any = (globalThis as any).OfflineAudioContext
  const ctx = new Ctor(1, Math.ceil(seconds * 48000), 48000)
  const osc = ctx.createOscillator()
  osc.frequency.value = 440
  const g = ctx.createGain()
  g.gain.value = 0.4
  osc.connect(g)
  g.connect(ctx.destination)
  osc.start(0)
  osc.stop(seconds)
  return wav(await ctx.startRendering())
}

function rms(buf: AudioBuffer, from: number, to: number): number {
  const d = buf.getChannelData(0)
  const a = Math.max(0, Math.floor(from * buf.sampleRate))
  const b = Math.min(d.length, Math.floor(to * buf.sampleRate))
  if (b <= a) return 0
  let sum = 0
  for (let i = a; i < b; i++) sum += d[i] * d[i]
  return Math.sqrt(sum / (b - a))
}

/** Runs the browser's own recorder against a synthetic tone, then decodes what came out. */
const withTimeout = <T,>(p: Promise<T>, ms: number, fallback: T): Promise<T> =>
  Promise.race([p, new Promise<T>((res) => setTimeout(() => res(fallback), ms))])

async function recorderCheck(): Promise<{ mime: string; blobBytes: number; decodedSeconds: number; peak: number }> {
  const out = { mime: '', blobBytes: 0, decodedSeconds: 0, peak: 0 }
  try {
    const Ctx: any = (window as any).AudioContext
    const ctx = new Ctx()
    await withTimeout(ctx.resume().catch(() => undefined), 2000, undefined)
    out.mime = 'ctx:' + ctx.state
    const dest = ctx.createMediaStreamDestination()
    const osc = ctx.createOscillator()
    osc.frequency.value = 520
    const g = ctx.createGain()
    g.gain.value = 0.5
    osc.connect(g)
    g.connect(dest)
    osc.start()
    const mime = supportedMime()
    const rec = mime ? new MediaRecorder(dest.stream, { mimeType: mime }) : new MediaRecorder(dest.stream)
    const chunks: Blob[] = []
    rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data) }
    const done = new Promise<void>((res) => { rec.onstop = () => res() })
    rec.start(100)
    await new Promise((r) => setTimeout(r, 1200))
    rec.stop()
    await done
    osc.stop()
    void ctx.close()
    const blob = new Blob(chunks, { type: (rec.mimeType || mime || 'audio/webm').split(';')[0] })
    out.mime = rec.mimeType || mime
    out.blobBytes = blob.size
    const AC: any = (window as any).AudioContext
    const dec: AudioBuffer | null = await withTimeout(
      new AC().decodeAudioData(await blob.arrayBuffer()),
      3000,
      null as AudioBuffer | null,
    )
    if (dec) {
      out.decodedSeconds = Math.round(dec.duration * 1000) / 1000
      out.peak = Math.round(rms(dec, 0, dec.duration) * 1000) / 1000
    }
  } catch {
    /* reported by the zeros */
  }
  return out
}

export interface VoiceReport {
  mic: string
  recorder: { mime: string; blobBytes: number; decodedSeconds: number; peak: number }
  asset: { duration: number; peaks: number }
  clip: { track: string; type: string; start: number; duration: number } | null
  audioTrackMuted: boolean | null
  mixRmsOnTake: number
  mixRmsOffTake: number
  silentGuard: string
}

export async function measureVoiceOver(): Promise<VoiceReport> {
  const report: VoiceReport = {
    mic: 'unsupported',
    recorder: { mime: '', blobBytes: 0, decodedSeconds: 0, peak: 0 },
    asset: { duration: 0, peaks: 0 },
    clip: null,
    audioTrackMuted: null,
    mixRmsOnTake: 0,
    mixRmsOffTake: 0,
    silentGuard: takeProblem({ blob: new Blob([new Uint8Array(2048)]), mime: 'audio/wav', seconds: 2, peak: 0 }) || 'none',
  }

  const mark = (p: string) => { (window as any).__voicePhase = p }

  // 1. what the browser does when a page asks for the microphone
  mark('mic')
  try {
    const stream = await Promise.race([
      navigator.mediaDevices.getUserMedia({ audio: true }),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000)),
    ])
    report.mic = 'granted'
    stream.getTracks().forEach((t) => t.stop())
  } catch (e: any) {
    report.mic = 'denied:' + (e?.message === 'timeout' ? 'timeout' : e?.name || 'unknown')
  }

  // 2. the recorder path, on a tone the page generates itself
  mark('recorder')
  ;(window as any).__voiceRecordRetry = async () => {
    const r = await withTimeout(recorderCheck(), 12000, report.recorder)
    report.recorder = r
    ;(window as any).__voiceReport = report
    return r
  }
  report.recorder = await withTimeout(recorderCheck(), 9000, report.recorder)

  // 3. the take becoming an asset and a clip on the audio track
  mark('asset')
  const blob = await tone(1.6)
  const file = new File([blob], 'voiceover-measure.wav', { type: 'audio/wav' })
  const asset = await probeFile(file)
  report.asset = { duration: Math.round(asset.duration * 1000) / 1000, peaks: asset.peaks.length }

  const st = useEditor.getState()
  st.addAssets([asset])
  const track = useEditor.getState().project.tracks.find((x) => x.kind === 'audio')
  const id = useEditor.getState().addClipFromAsset(asset.id, track?.id, 0)
  const after = useEditor.getState()
  const clip = id ? after.project.clips.find((c) => c.id === id) : null
  const audioTrack = after.project.tracks.find((x) => x.kind === 'audio')
  report.audioTrackMuted = audioTrack ? !!audioTrack.muted : null
  if (clip) {
    report.clip = {
      track: audioTrack?.kind || 'none',
      type: clip.type,
      start: Math.round(clip.start * 1000) / 1000,
      duration: Math.round(clip.duration * 1000) / 1000,
    }
  }

  // 4. the export mix, inside the take and outside it
  mark('mix')
  const dur = Math.max(3, (clip?.start || 0) + (clip?.duration || 0) + 1)
  const mix = await withTimeout(renderMix(after.project, after.assets, dur), 9000, null)
  if (mix) {
    report.mixRmsOnTake = Math.round(rms(mix, clip?.start || 0, (clip?.start || 0) + 1.2) * 1000) / 1000
    report.mixRmsOffTake = Math.round(rms(mix, dur - 0.6, dur) * 1000) / 1000
  }
  mark('done')
  return report
}
