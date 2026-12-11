import { transcribeAudio, type CaptionLine } from './whisper'

/** Auto caption check: a real Arabic recording goes through the same path the dialog uses. */

export interface AutoCaptionReport {
  ok: boolean
  model: string
  seconds: number
  chunks: number
  lines: CaptionLine[]
  text: string
  arabic: boolean
  ms: number
  error?: string
}

export async function measureAutoCaptions(): Promise<AutoCaptionReport> {
  const empty: AutoCaptionReport = { ok: false, model: '', seconds: 0, chunks: 0, lines: [], text: '', arabic: false, ms: 0 }
  try {
    const res = await fetch('/samples/ar-greeting.wav')
    if (!res.ok) return { ...empty, error: `sample ${res.status}` }
    const blob = await res.blob()
    const out = await transcribeAudio(blob, { language: 'ar', model: '@cf/openai/whisper-large-v3-turbo' })
    const text = out.lines.map((l) => l.text).join(' ')
    return {
      ok: out.lines.length > 0,
      model: out.model,
      seconds: out.seconds,
      chunks: out.chunks,
      lines: out.lines,
      text,
      arabic: /[\u0600-\u06FF]/.test(text),
      ms: out.ms,
    }
  } catch (e: any) {
    return { ...empty, error: e?.message || 'failed' }
  }
}
