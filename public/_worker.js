/**
 * Cutroom edge worker (Pages advanced mode).
 *
 * Serves the static editor, plus a Pexels proxy so the stock API key stays on
 * the server: the key is a Pages secret (PEXELS_API_KEY) and never appears in
 * the browser bundle.
 *
 *   GET /api/pexels?type=photos|videos&q=term&page=1&per=24&orientation=portrait
 *   GET /api/pexels/media?u=<encoded images.pexels.com or videos.pexels.com url>
 */

import { libraryRoute, syncRoute } from './_sync.js'

const MEDIA_HOSTS = new Set(['images.pexels.com', 'videos.pexels.com'])

// stock audio: Internet Archive for music, Wikimedia Commons for effects.
// Both are keyless and neither rate limits by address the way Openverse does.
const AUDIO_HOSTS = new Set(['ccmixter.org'])
const AUDIO_HOST_SUFFIX = '.ccmixter.org'
const UA = 'CutroomEditor/1.0 (https://cutroom-6u0.pages.dev)'

// Only licences that keep his video his. ShareAlike is deliberately excluded:
// synching music with a video makes an adaptation of the music in every CC
// version (https://wiki.creativecommons.org/License_Versions), so BY-SA would
// attach its conditions to the finished video. Anything unrecognised is out.
const VIDEO_SAFE = /^(cc0|cc-0|pdm|public domain|attribution( \(|$)|cc by( \(|$)|by( \(|$))/
const VIDEO_UNSAFE = /(share-?alike|\bsa\b|non-?commercial|\bnc\b|sampling|no-?deriv|\bnd\b)/i

export function licenceAllowsVideo(name) {
  const n = String(name || '').toLowerCase().replace(/\s+/g, ' ').trim()
  if (!n) return false
  if (VIDEO_UNSAFE.test(n)) return false
  return VIDEO_SAFE.test(n)
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=300',
    },
  })
}

function trimPhoto(p) {
  return {
    id: p.id,
    type: 'photo',
    width: p.width,
    height: p.height,
    color: p.avg_color || '#111111',
    credit: p.photographer || 'Pexels',
    creditUrl: p.photographer_url || 'https://www.pexels.com',
    page: p.url,
    thumb: p.src?.medium || p.src?.large || p.src?.original,
    file: p.src?.large2x || p.src?.original || p.src?.large,
    mime: 'image/jpeg',
  }
}

function trimVideo(v) {
  const files = (v.video_files || []).filter((f) => f.link)
  // prefer a browser-friendly file: closest to 1280 wide, never the 4K master
  const ranked = [...files].sort(
    (a, b) => Math.abs((a.width || 0) - 1280) - Math.abs((b.width || 0) - 1280),
  )
  const pick = ranked[0]
  return {
    id: v.id,
    type: 'video',
    width: v.width,
    height: v.height,
    duration: v.duration,
    color: '#111111',
    credit: v.user?.name || 'Pexels',
    creditUrl: v.user?.url || 'https://www.pexels.com',
    page: v.url,
    thumb: v.image,
    file: pick ? pick.link : null,
    fileWidth: pick?.width || v.width,
    fileHeight: pick?.height || v.height,
    mime: 'video/mp4',
  }
}

async function search(request, env) {
  const key = env.PEXELS_API_KEY
  if (!key) return json({ error: 'pexels_key_missing' }, 501)

  const url = new URL(request.url)
  const type = url.searchParams.get('type') === 'videos' ? 'videos' : 'photos'
  const q = (url.searchParams.get('q') || '').trim().slice(0, 80)
  const page = Math.min(60, Math.max(1, Number(url.searchParams.get('page')) || 1))
  const per = Math.min(40, Math.max(4, Number(url.searchParams.get('per')) || 24))
  const orientation = url.searchParams.get('orientation') || ''

  const path = type === 'videos' ? (q ? 'videos/search' : 'videos/popular') : q ? 'v1/search' : 'v1/curated'
  const api = new URL(`https://api.pexels.com/${path}`)
  if (q) api.searchParams.set('query', q)
  api.searchParams.set('per_page', String(per))
  api.searchParams.set('page', String(page))
  if (orientation) api.searchParams.set('orientation', orientation)

  let res
  try {
    res = await fetch(api.toString(), { headers: { Authorization: key, Accept: 'application/json' } })
  } catch {
    return json({ error: 'pexels_unreachable' }, 502)
  }
  if (!res.ok) {
    const error = res.status === 401 || res.status === 403 ? 'pexels_key_rejected' : 'pexels_error'
    return json({ error, status: res.status }, 502)
  }
  const data = await res.json()
  const raw = type === 'videos' ? data.videos || [] : data.photos || []
  const items = raw.map((it) => (type === 'videos' ? trimVideo(it) : trimPhoto(it)))
  return json({
    type,
    page,
    per,
    total: data.total_results || 0,
    nextPage: data.next_page || null,
    credit: 'Photos and videos provided by Pexels',
    creditUrl: 'https://www.pexels.com',
    items,
  })
}

function audioHostOk(host) {
  return AUDIO_HOSTS.has(host) || host.endsWith(AUDIO_HOST_SUFFIX)
}

/** Music: ccMixter's query API, filtered to licences that allow commercial use. */
async function ccmixterMusic(q, page) {
  const api = new URL('https://ccmixter.org/api/query')
  api.searchParams.set('f', 'json')
  // "open" is ccMixter's word for the licences that allow commercial use; it still
  // includes ShareAlike, so every item is checked against the allowlist below
  api.searchParams.set('lic', 'open')
  api.searchParams.set('limit', '24')
  api.searchParams.set('offset', String((page - 1) * 24))
  if (q) api.searchParams.set('search', q)
  api.searchParams.set('dataview', 'default')
  const res = await fetch(api.toString(), { headers: { 'User-Agent': UA, Accept: 'application/json' } })
  if (!res.ok) throw new Error(`ccmixter_${res.status}`)
  const data = await res.json()
  const out = []
  for (const it of Array.isArray(data) ? data : []) {
    const file = (it.files || []).find((f) => /mp3$/i.test(String(f.file_name || '')) && Number(f.file_rawsize || 0) < 15 * 1024 * 1024)
    if (!file || !file.download_url) continue
    const ps = String((file.file_format_info && file.file_format_info.ps) || '')
    const parts = ps.split(':').map((n) => Number(n))
    const seconds = parts.length === 2 ? parts[0] * 60 + parts[1] : parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : 0
    if (!licenceAllowsVideo(it.license_name)) continue
    const author = it.user_real_name || it.user_name || ''
    out.push({
      id: String(it.upload_id),
      title: String(it.upload_name || 'untitled').slice(0, 120),
      creator: String(author).slice(0, 80),
      license: String(it.license_name || '').slice(0, 60),
      licenseUrl: String(it.license_url || ''),
      page: String(it.file_page_url || ''),
      provider: 'ccMixter',
      duration: Math.round(seconds * 10) / 10,
      file: String(file.download_url),
      attribution: `"${it.upload_name}" by ${author} is licensed under CC ${it.license_name} ${it.license_url}`,
    })
  }
  return out
}

async function stockAudio(request) {
  const url = new URL(request.url)
  const kind = 'music'
  const q = (url.searchParams.get('q') || '').trim().slice(0, 80)
  const page = Math.min(20, Math.max(1, Number(url.searchParams.get('page')) || 1))
  try {
    const items = await ccmixterMusic(q, page)
    return json({
      kind,
      page,
      items,
      credit: 'Music from ccMixter, CC0 and CC BY only',
    })
  } catch (e) {
    return json({ error: 'stock_error', detail: String(e && e.message || e) }, 502)
  }
}

async function audioFile(request) {
  const raw = new URL(request.url).searchParams.get('u') || ''
  let target
  try {
    target = new URL(raw)
  } catch {
    return new Response('bad url', { status: 400 })
  }
  if (target.protocol !== 'https:' || !audioHostOk(target.hostname)) {
    return new Response('host not allowed', { status: 403 })
  }
  const headers = { Accept: '*/*', 'User-Agent': UA }
  // ccMixter refuses a hotlink without a referer from its own site
  if (target.hostname.endsWith('ccmixter.org')) headers.Referer = 'https://ccmixter.org/'
  const range = request.headers.get('range')
  if (range) headers.Range = range
  let res
  try {
    res = await fetch(target.toString(), { headers })
  } catch {
    return new Response('upstream unreachable', { status: 502 })
  }
  if (!res.ok && res.status !== 206) return new Response(`upstream ${res.status}`, { status: 502 })
  const out = new Headers()
  const type = res.headers.get('content-type') || ''
  out.set('content-type', type.startsWith('audio/') ? type : 'audio/mpeg')
  out.set('cache-control', 'public, max-age=86400')
  out.set('accept-ranges', 'bytes')
  const len = res.headers.get('content-length')
  if (len) out.set('content-length', len)
  const cr = res.headers.get('content-range')
  if (cr) out.set('content-range', cr)
  return new Response(res.body, { status: res.status, headers: out })
}

async function media(request) {
  const raw = new URL(request.url).searchParams.get('u') || ''
  let target
  try {
    target = new URL(raw)
  } catch {
    return new Response('bad url', { status: 400 })
  }
  if (target.protocol !== 'https:' || !MEDIA_HOSTS.has(target.hostname)) {
    return new Response('host not allowed', { status: 403 })
  }
  const headers = { Accept: '*/*' }
  const range = request.headers.get('range')
  if (range) headers.Range = range

  let res
  try {
    res = await fetch(target.toString(), { headers })
  } catch {
    return new Response('upstream unreachable', { status: 502 })
  }
  if (!res.ok && res.status !== 206) return new Response(`upstream ${res.status}`, { status: 502 })

  const out = new Headers()
  out.set('content-type', res.headers.get('content-type') || 'application/octet-stream')
  out.set('cache-control', 'public, max-age=86400')
  out.set('accept-ranges', 'bytes')
  const len = res.headers.get('content-length')
  if (len) out.set('content-length', len)
  const cr = res.headers.get('content-range')
  if (cr) out.set('content-range', cr)
  return new Response(res.body, { status: res.status, headers: out })
}

async function serveAsset(request, env) {
  const url = new URL(request.url)
  // asset lookup ignores the query string: ?measure=filters and friends are
  // read by the app itself, and a query would otherwise miss index.html
  const plain = new URL(url.pathname, url.origin).toString()
  const res = await env.ASSETS.fetch(new Request(plain, request))
  if (res.status === 404 && !/\.[a-z0-9]+$/i.test(url.pathname)) {
    return env.ASSETS.fetch(new Request(new URL('/index.html', url.origin).toString(), request))
  }
  return res
}

const WHISPER_MODELS = new Set(['@cf/openai/whisper-large-v3-turbo'])

/** A provider that answers 429, 402, 403 or 5xx is out of allowance or down: try the next one. */
function nextProvider(status) {
  return status === 429 || status === 402 || status === 403 || status === 401 || status >= 500
}

async function viaGroq(bytes, language) {
  const key = env.GROQ_API_KEY
  if (!key) return null
  const form = new FormData()
  form.append('file', new Blob([bytes], { type: 'audio/wav' }), 'audio.wav')
  form.append('model', 'whisper-large-v3')
  form.append('response_format', 'verbose_json')
  form.append('timestamp_granularities[]', 'segment')
  if (language && language !== 'auto') form.append('language', language)
  const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}` },
    body: form,
  })
  if (!res.ok) return { error: res.status, message: (await res.text()).slice(0, 300) }
  const data = await res.json()
  const segments = (data.segments || []).map((s) => ({ start: s.start, end: s.end, text: s.text }))
  return { text: data.text || '', segments }
}

async function viaDeepgram(bytes, language) {
  const key = env.DEEPGRAM_API_KEY
  if (!key) return null
  const q = new URLSearchParams({ model: 'nova-3', smart_format: 'true', utterances: 'true' })
  if (language && language !== 'auto') q.set('language', language)
  const res = await fetch(`https://api.deepgram.com/v1/listen?${q.toString()}`, {
    method: 'POST',
    headers: { authorization: `Token ${key}`, 'content-type': 'audio/wav' },
    body: bytes,
  })
  if (!res.ok) return { error: res.status, message: (await res.text()).slice(0, 300) }
  const data = await res.json()
  const alt = data?.results?.channels?.[0]?.alternatives?.[0]
  const words = alt?.words || []
  const segments = []
  let line = null
  for (const w of words) {
    if (!line || w.start - line.end > 0.6 || line.text.split(' ').length >= 9) {
      if (line) segments.push(line)
      line = { start: w.start, end: w.end, text: w.punctuated_word || w.word }
    } else {
      line.text += ' ' + (w.punctuated_word || w.word)
      line.end = w.end
    }
  }
  if (line) segments.push(line)
  return { text: alt?.transcript || '', segments }
}

async function viaWorkersAI(bytes, language, model) {
  if (!env.AI) return null
  let bin = ''
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192))
  const input = { audio: btoa(bin) }
  if (language && language !== 'auto') input.language = language
  const out = await env.AI.run(model, input)
  return { text: (out && out.text) || '', segments: (out && out.segments) || null }
}

/**
 * Speech to text, trying each configured provider in order. A provider that is
 * out of allowance, rate limited or down hands the same audio to the next one,
 * so the user never retypes anything.
 *
 *   POST /api/transcribe   form-data: audio (file), language, model
 */
async function transcribe(request, env0) {
  env = env0
  if (request.method !== 'POST') return json({ error: 'method-not-allowed' }, 405)
  let form
  try {
    form = await request.formData()
  } catch {
    return json({ error: 'bad-form' }, 400)
  }
  const file = form.get('audio')
  if (!file || typeof file === 'string') return json({ error: 'audio-missing' }, 400)
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!bytes.length) return json({ error: 'audio-empty' }, 400)
  if (bytes.length > 12 * 1024 * 1024) return json({ error: 'audio-too-large' }, 413)
  const requested = String(form.get('model') || '')
  const model = WHISPER_MODELS.has(requested) ? requested : '@cf/openai/whisper-large-v3-turbo'
  const language = String(form.get('language') || '')
  const chain = [['groq', viaGroq], ['deepgram', viaDeepgram], ['workers-ai', viaWorkersAI]]
  const attempts = []
  for (const [id, run] of chain) {
    const started = Date.now()
    try {
      const out = await run(bytes, language, model)
      if (!out) {
        attempts.push({ id, skipped: 'no key' })
        continue
      }
      if (out.error) {
        attempts.push({ id, status: out.error, ms: Date.now() - started })
        if (nextProvider(out.error)) continue
        return json({ error: 'provider-failed', provider: id, status: out.error, message: out.message, attempts }, 502)
      }
      attempts.push({ id, ms: Date.now() - started })
      return new Response(
        JSON.stringify({
          provider: id,
          model: id === 'workers-ai' ? model : id === 'groq' ? 'whisper-large-v3' : 'nova-3',
          text: out.text || '',
          segments: out.segments || null,
          bytes: bytes.length,
          attempts,
        }),
        { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } },
      )
    } catch (e) {
      attempts.push({ id, error: String((e && e.message) || e) })
    }
  }
  return json({ error: 'all-providers-failed', attempts }, 502)
}

/**
 * Translate caption lines between Arabic and English.
 *
 *   POST /api/translate   JSON: { lines: string[], source: 'ar'|'en', target: 'ar'|'en' }
 *
 * Runs on Workers AI's M2M100 model, which is inside the same free daily
 * allowance as the transcriber, so translation costs nothing until the whole
 * allowance is gone. Lines are translated one at a time: the model takes a
 * single string, and a caption line is the unit the editor works in.
 */
const TRANSLATE_MODEL = '@cf/meta/m2m100-1.2b'
const LANG_NAMES = { ar: 'arabic', en: 'english' }

async function translateOne(text, source, target) {
  const out = await env.AI.run(TRANSLATE_MODEL, {
    text,
    source_lang: LANG_NAMES[source] || source,
    target_lang: LANG_NAMES[target] || target,
  })
  const line = (out && (out.translated_text || out.text)) || ''
  return String(line).trim()
}

async function translate(request, env0) {
  env = env0
  if (request.method !== 'POST') return json({ error: 'method-not-allowed' }, 405)
  if (!env.AI) return json({ error: 'no-model', message: 'translation model is not bound' }, 503)
  let body
  try {
    body = await request.json()
  } catch {
    return json({ error: 'bad-json' }, 400)
  }
  const lines = Array.isArray(body && body.lines) ? body.lines : []
  const source = String((body && body.source) || '')
  const target = String((body && body.target) || '')
  if (!lines.length) return json({ error: 'lines-missing' }, 400)
  if (lines.length > 200) return json({ error: 'too-many-lines', limit: 200 }, 413)
  if (!LANG_NAMES[source] || !LANG_NAMES[target] || source === target) {
    return json({ error: 'bad-languages' }, 400)
  }
  const out = []
  const started = Date.now()
  for (const line of lines) {
    const text = String(line || '').trim()
    if (!text) {
      out.push('')
      continue
    }
    try {
      out.push(await translateOne(text, source, target))
    } catch (e) {
      return json({ error: 'model-failed', message: String((e && e.message) || e), done: out }, 502)
    }
  }
  return json({ provider: 'workers-ai', model: TRANSLATE_MODEL, lines: out, ms: Date.now() - started })
}

let env = {}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (pathname === '/api/pexels') return search(request, env)
    if (pathname === '/api/pexels/media') return media(request)
    if (pathname === '/api/stock/audio') return stockAudio(request)
    if (pathname === '/api/stock/audio/file') return audioFile(request)
    if (pathname === '/api/transcribe') return transcribe(request, env)
    if (pathname === '/api/translate') return translate(request, env)
    if (pathname === '/api/sync') return syncRoute(request, env)
    if (pathname === '/api/library') return libraryRoute(request, env)
    return serveAsset(request, env)
  },
}
