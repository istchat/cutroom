import { newProject, mkClip } from '../store/model'
import { useEditor } from '../store'
import { renderMix } from './audio'
import type { MediaAsset, VoicePreset } from '../types'

/** The spoken sample the repo already ships, so the harness needs no upload. */
const SRC = '/samples/ar-greeting.wav'

function pitchOf(buf: AudioBuffer) {
  const sr = buf.sampleRate
  const d = buf.getChannelData(0)
  const N = 2048
  let best = -1
  let bestI = 0
  for (let i = 0; i + N < d.length; i += 512) {
    let e = 0
    for (let k = 0; k < N; k++) e += d[i + k] * d[i + k]
    if (e > best) {
      best = e
      bestI = i
    }
  }
  const w = d.subarray(bestI, bestI + N)
  let bestLag = 0
  let bestCorr = 0
  for (let lag = Math.floor(sr / 400); lag <= Math.floor(sr / 60); lag++) {
    let s = 0
    let n1 = 0
    let n2 = 0
    for (let i = 0; i < N - lag; i++) {
      s += w[i] * w[i + lag]
      n1 += w[i] * w[i]
      n2 += w[i + lag] * w[i + lag]
    }
    const c = s / Math.sqrt(n1 * n2 || 1)
    if (c > bestCorr) {
      bestCorr = c
      bestLag = lag
    }
  }
  return { hz: bestLag ? +(sr / bestLag).toFixed(1) : null, corr: +bestCorr.toFixed(2), at: +(bestI / sr).toFixed(2), dur: +buf.duration.toFixed(2) }
}

/**
 * ?measure=voicefx loads the spoken sample, builds one audio clip with the preset
 * named in `p`, renders it through renderMix (the function the exporter uses to
 * build the file's audio) and reports the pitch with and without the preset.
 */
export async function measureVoiceFx() {
  const p = (new URLSearchParams(window.location.search).get('p') || 'deep') as VoicePreset
  const res = await fetch(SRC)
  const blob = await res.blob()
  const asset: MediaAsset = {
    id: 'greeting',
    name: 'ar-greeting.wav',
    kind: 'audio',
    mime: 'audio/wav',
    duration: 3,
    width: 0,
    height: 0,
    thumbnail: null,
    peaks: [],
    blob,
    url: URL.createObjectURL(blob),
    size: blob.size,
  }
  const project = newProject('voicefx')
  const audioTrack = project.tracks.find((t) => t.kind === 'audio')!
  const clip = mkClip({ trackId: audioTrack.id, type: 'audio', name: 'ar-greeting.wav', assetId: 'greeting', start: 0, duration: 3 })
  clip.voiceFx = { preset: p, amount: 1 }
  project.clips = [clip]
  const assets = { greeting: asset }
  const cleanProject = { ...project, clips: [{ ...clip, voiceFx: { preset: 'none' as VoicePreset, amount: 1 } }] }
  useEditor.getState().setProject(project, assets)
  const withFx = await renderMix(project, assets, 3)
  const clean = await renderMix(cleanProject, assets, 3)
  return { preset: p, withFx: withFx ? pitchOf(withFx) : null, clean: clean ? pitchOf(clean) : null }
}
