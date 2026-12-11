/** Onset detection: where the beat lands, and the tempo it implies. */

export interface Beats {
  times: number[]
  bpm: number
}

const FRAME = 1024

export function detectBeats(buffer: AudioBuffer, sensitivity = 1.6): Beats {
  const rate = buffer.sampleRate
  const data = buffer.getChannelData(0)
  const frames = Math.floor(data.length / FRAME)
  if (frames < 4) return { times: [], bpm: 0 }

  // energy per frame, then the rise from one frame to the next
  const energy = new Float32Array(frames)
  for (let f = 0; f < frames; f++) {
    let sum = 0
    const start = f * FRAME
    for (let i = 0; i < FRAME; i += 4) sum += data[start + i] * data[start + i]
    energy[f] = Math.sqrt(sum / (FRAME / 4))
  }
  const flux = new Float32Array(frames)
  let mean = 0
  // the first frame is measured against silence, so a beat on the very first
  // sample is not lost
  flux[0] = energy[0]
  for (let f = 1; f < frames; f++) {
    flux[f] = Math.max(0, energy[f] - energy[f - 1])
    mean += flux[f]
  }
  mean /= Math.max(1, frames)
  const threshold = mean * sensitivity

  const times: number[] = []
  const minGap = 0.16
  for (let f = 0; f < frames - 1; f++) {
    if (flux[f] < threshold) continue
    if (flux[f] < flux[f - 1] || flux[f] < flux[f + 1]) continue
    const t = (f * FRAME) / rate
    if (times.length && t - times[times.length - 1] < minGap) continue
    times.push(Math.round(t * 1000) / 1000)
  }

  // tempo from the whole span divided by the beats found: a single dropped beat
  // shifts this a little, a quantised gap would shift it more
  let bpm = 0
  if (times.length > 2) {
    const span = times[times.length - 1] - times[0]
    const perBeat = span / (times.length - 1)
    if (perBeat > 0.2) bpm = Math.round(60 / perBeat)
  }
  return { times, bpm }
}
