export type TransLang = 'ar' | 'en'

export interface TranslateResult {
  lines: string[]
  provider: string
  model: string
  ms: number
}

/** Ask the edge worker to translate caption lines, one line per caption. */
export async function translateLines(lines: string[], source: TransLang, target: TransLang): Promise<TranslateResult> {
  const res = await fetch('/api/translate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ lines, source, target }),
  })
  let body: any = null
  try {
    body = await res.json()
  } catch {
    body = null
  }
  if (!res.ok || !body || body.error) {
    const message = (body && (body.message || body.error)) || `HTTP ${res.status}`
    throw new Error(String(message))
  }
  return body as TranslateResult
}
