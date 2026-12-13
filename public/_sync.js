/**
 * Project sync slots.
 *
 * The browser encrypts the project (and any media small enough to fit) with a
 * key derived from the sync code, so this worker only ever holds ciphertext and
 * never sees the code itself: the KV key is a hash of the code.
 *
 *   PUT /api/sync?code=<16 chars>   body: { v, iv, meta, data }   (max 24 MB)
 *   GET /api/sync?code=<16 chars>   returns the stored envelope
 *
 * Slots expire after 180 quiet days. No account, no email, nothing to sign up for.
 */

const CODE_RE = /^[A-Z0-9]{16}$/
const MAX_BYTES = 24 * 1024 * 1024
const TTL_SECONDS = 180 * 24 * 60 * 60

function jsonOut(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...extraHeaders,
    },
  })
}

async function slotKey(code) {
  const bytes = new TextEncoder().encode('cutroom-sync:' + code)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return 'slot:' + [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function readCode(url) {
  const raw = (url.searchParams.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  return CODE_RE.test(raw) ? raw : null
}

export async function syncRoute(request, env) {
  const kv = env.CUTROOM_SYNC
  if (!kv) return jsonOut({ error: 'sync_unavailable' }, 503)
  const url = new URL(request.url)
  const code = readCode(url)
  if (!code) return jsonOut({ error: 'bad_code' }, 400)
  const key = await slotKey(code)

  if (request.method === 'GET') {
    const stored = await kv.get(key)
    if (!stored) return jsonOut({ error: 'empty' }, 404)
    return new Response(stored, {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    })
  }

  if (request.method !== 'PUT') return jsonOut({ error: 'method' }, 405)

  const declared = Number(request.headers.get('content-length') || 0)
  if (declared > MAX_BYTES) return jsonOut({ error: 'too_large', limit: MAX_BYTES }, 413)
  const body = await request.text()
  if (body.length > MAX_BYTES) return jsonOut({ error: 'too_large', limit: MAX_BYTES }, 413)

  let parsed
  try {
    parsed = JSON.parse(body)
  } catch {
    return jsonOut({ error: 'bad_json' }, 400)
  }
  if (!parsed || parsed.v !== 1 || typeof parsed.iv !== 'string' || typeof parsed.data !== 'string') {
    return jsonOut({ error: 'bad_envelope' }, 400)
  }

  await kv.put(key, body, { expirationTtl: TTL_SECONDS })
  return jsonOut({ ok: true, bytes: body.length, expiresInDays: TTL_SECONDS / 86400 })
}

/**
 * Cloud library index.
 *
 * One small encrypted document lists the projects a device can see. Each entry
 * carries the project's own sync code, so the project bytes keep living in the
 * slot above and this route only ever holds the sealed index.
 *
 *   PUT /api/library?code=<16 chars>   body: { v, iv, data }   (max 256 KB)
 *   GET /api/library?code=<16 chars>   returns the stored index
 *
 * The index expires after 365 quiet days; every push refreshes it.
 */

const LIB_MAX_BYTES = 256 * 1024
const LIB_TTL_SECONDS = 365 * 24 * 60 * 60

async function libKey(code) {
  const bytes = new TextEncoder().encode('cutroom-lib:' + code)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return 'lib:' + [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function libraryRoute(request, env) {
  const kv = env.CUTROOM_SYNC
  if (!kv) return jsonOut({ error: 'sync_unavailable' }, 503)
  const url = new URL(request.url)
  const code = readCode(url)
  if (!code) return jsonOut({ error: 'bad_code' }, 400)
  const key = await libKey(code)

  if (request.method === 'GET') {
    const stored = await kv.get(key)
    if (!stored) return jsonOut({ error: 'empty' }, 404)
    return new Response(stored, {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    })
  }

  if (request.method !== 'PUT') return jsonOut({ error: 'method' }, 405)

  const declared = Number(request.headers.get('content-length') || 0)
  if (declared > LIB_MAX_BYTES) return jsonOut({ error: 'too_large', limit: LIB_MAX_BYTES }, 413)
  const body = await request.text()
  if (body.length > LIB_MAX_BYTES) return jsonOut({ error: 'too_large', limit: LIB_MAX_BYTES }, 413)

  let parsed
  try {
    parsed = JSON.parse(body)
  } catch {
    return jsonOut({ error: 'bad_json' }, 400)
  }
  if (!parsed || parsed.v !== 1 || typeof parsed.iv !== 'string' || typeof parsed.data !== 'string') {
    return jsonOut({ error: 'bad_envelope' }, 400)
  }

  await kv.put(key, body, { expirationTtl: LIB_TTL_SECONDS })
  return jsonOut({ ok: true, bytes: body.length, expiresInDays: LIB_TTL_SECONDS / 86400 })
}
