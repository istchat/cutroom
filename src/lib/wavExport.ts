import { renderMix } from './audio'
import { projectDuration } from '../store'
import type { MediaAsset, Project } from '../types'

/** The mix on its own, as a WAV file. No video track, no re-encode of the audio. */

export function wavFromBuffer(buffer: AudioBuffer): Blob {
  const channels = Math.min(2, buffer.numberOfChannels)
  const frames = buffer.length
  const bytes = new ArrayBuffer(44 + frames * channels * 2)
  const v = new DataView(bytes)
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i))
  }
  str(0, 'RIFF')
  v.setUint32(4, 36 + frames * channels * 2, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, channels, true)
  v.setUint32(24, buffer.sampleRate, true)
  v.setUint32(28, buffer.sampleRate * channels * 2, true)
  v.setUint16(32, channels * 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, frames * channels * 2, true)
  const data: Float32Array[] = []
  for (let c = 0; c < channels; c++) data.push(buffer.getChannelData(c))
  let o = 44
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < channels; c++) {
      const s = Math.max(-1, Math.min(1, data[c][i]))
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true)
      o += 2
    }
  }
  return new Blob([bytes], { type: 'audio/wav' })
}

export interface AudioExport {
  blob: Blob
  ext: string
  backend: string
  note?: { key: string; vars?: Record<string, string | number> }
}

export async function exportAudio({ project, assets }: { project: Project; assets: Record<string, MediaAsset> }): Promise<AudioExport> {
  const duration = projectDuration(project)
  if (duration <= 0) throw new Error('Nothing on the timeline to export yet.')
  const mix = await renderMix(project, assets, duration)
  if (!mix) throw new Error('This project has no audible clips.')
  return {
    blob: wavFromBuffer(mix),
    ext: 'wav',
    backend: 'wav',
    note: { key: 'ex.noteAudio', vars: { hz: mix.sampleRate, ch: mix.numberOfChannels } },
  }
}
