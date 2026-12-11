/** Speech to text through the edge worker, chunked and stitched back into timed lines. */

export type WhisperModel = '@cf/openai/whisper' | '@cf/openai/whisper-large-v3-turbo'

export interface CaptionLine {
  text: string
  start: number
  end: number
}

export interface TranscribeResult {
  provider: string
  lines: CaptionLine[]
  seconds: number
  chunks: number
  model: string
  ms: number
}

/** Whisper's own limit is generous, but smaller chunks keep one bad request cheap to retry. */
const CHUNK_SECONDS = 45
const TARGET_RATE = 16000

function wavFrom(buffer: AudioBuffer, from: number, to: number): Blob {
  const rate = TARGET_RATE
  const src = buffer.getChannelData(0)
  const a = Math.max(0, Math.floor(from * buffer.sampleRate))
  const b = Math.min(src.length, Math.floor(to * buffer.sampleRate))
  const step = buffer.sampleRate / rate
  const count = Math.max(1, Math.floor((b - a) / step))
  const bytes = new ArrayBuffer(44 + count * 2)
  const v = new DataView(bytes)
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i))
  }
  str(0, 'RIFF')
  v.setUint32(4, 36 + count * 2, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, count * 2, true)
  for (let i = 0; i < count; i++) {
    const s = Math.max(-1, Math.min(1, src[a + Math.floor(i * step)] || 0))
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return new Blob([bytes], { type: 'audio/wav' })
}

async function decode(blob: Blob): Promise<AudioBuffer> {
  const Ctor: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext
  const ctx = new Ctor()
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer())
    return buf
  } finally {
    void ctx.close()
  }
}

async function sendChunk(
  blob: Blob,
  language: string,
  model: WhisperModel,
): Promise<{ text: string; segments: any[] | null; provider: string }> {
  const form = new FormData()
  form.append('audio', blob, 'chunk.wav')
  form.append('language', language)
  form.append('model', model)
  const res = await fetch('/api/transcribe', { method: 'POST', body: form })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message || data.error || `transcribe failed (${res.status})`)
  return { text: data.text || '', segments: data.segments || null, provider: data.provider || '' }
}

/** Minutes of audio that will be sent, so the cost can be shown before anything runs. */
export async function audioMinutes(blob: Blob): Promise<number> {
  const buf = await decode(blob)
  return Math.round((buf.duration / 60) * 100) / 100
}

export async function transcribeAudio(
  blob: Blob,
  opts: { language: string; model: WhisperModel; onProgress?: (done: number, total: number) => void },
): Promise<TranscribeResult> {
  const started = performance.now()
  let buffer: AudioBuffer
  try {
    buffer = await decode(blob)
  } catch (e) {
    // eslint-disable-next-line no-console
    console.log('WHISPER_DECODE_FAIL ' + JSON.stringify({ size: blob.size, type: blob.type, err: String((e as any)?.message) }))
    throw e
  }
  const total = Math.max(1, Math.ceil(buffer.duration / CHUNK_SECONDS))
  const lines: CaptionLine[] = []
  let provider = ''
  for (let i = 0; i < total; i++) {
    const from = i * CHUNK_SECONDS
    const to = Math.min(buffer.duration, from + CHUNK_SECONDS)
    opts.onProgress?.(i, total)
    const chunk = wavFrom(buffer, from, to)
    const out = await sendChunk(chunk, opts.language, opts.model)
    if (out.provider) provider = out.provider
    if (out.segments?.length) {
      for (const seg of out.segments) {
        const text = String(seg.text || '').trim()
        if (!text) continue
        lines.push({ text, start: from + (seg.start || 0), end: from + (seg.end || seg.start || 0) })
      }
    } else if (out.text.trim()) {
      // no segments: fall back to one line across the chunk rather than losing the words
      lines.push({ text: out.text.trim(), start: from, end: to })
    }
  }
  opts.onProgress?.(total, total)
  return {
    provider,
    lines,
    seconds: Math.round(buffer.duration * 10) / 10,
    chunks: total,
    model: opts.model,
    ms: Math.round(performance.now() - started),
  }
}
