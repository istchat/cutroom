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

const MEDIA_HOSTS = new Set(['images.pexels.com', 'videos.pexels.com'])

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

const WHISPER_MODELS = new Set(['@cf/openai/whisper', '@cf/openai/whisper-large-v3-turbo'])

/**
 * Speech to text through Workers AI, so the model never runs in the browser and
 * the account stays server side. One chunk of audio per request.
 *
 *   POST /api/transcribe   form-data: audio (file), language, model
 */
async function transcribe(request, env) {
  if (request.method !== 'POST') return json({ error: 'method-not-allowed' }, 405)
  if (!env.AI) return json({ error: 'ai-binding-missing' }, 503)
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
  // the model takes the bytes as an array of integers or as binary, never a string
  const mode = new URL(request.url).searchParams.get('mode') || 'base64'
  let audio
  if (mode === 'binary') audio = bytes.buffer
  else if (mode === 'base64') {
    let bin = ''
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192))
    audio = btoa(bin)
  } else audio = [...bytes]
  const input = { audio }
  if (language && language !== 'auto') input.language = language
  const started = Date.now()
  try {
    const out = await env.AI.run(model, input)
    return new Response(
      JSON.stringify({
        model,
        text: (out && out.text) || '',
        segments: (out && out.segments) || null,
        words: (out && out.words) || null,
        bytes: bytes.length,
        ms: Date.now() - started,
      }),
      { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } },
    )
  } catch (e) {
    return json({
      error: 'ai-failed',
      message: String((e && e.message) || e),
      diag: { mode, isArray: Array.isArray(input.audio), kind: Object.prototype.toString.call(input.audio), len: bytes.length },
    }, 502)
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (pathname === '/api/pexels') return search(request, env)
    if (pathname === '/api/pexels/media') return media(request)
    if (pathname === '/api/transcribe') return transcribe(request, env)
    return serveAsset(request, env)
  },
}
