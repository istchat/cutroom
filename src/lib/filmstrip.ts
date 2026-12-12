import { useEffect, useState } from 'react'
import type { MediaAsset } from '../types'

/**
 * The frames drawn across a clip on the timeline.
 *
 * A single thumbnail repeated along the clip reads as a placeholder; CapCut draws
 * real frames from across the clip. Each video is decoded once, into a handful of
 * small JPEGs, and cached by asset id, so scrolling the timeline costs nothing
 * after the first pass.
 */

const FRAMES = 6
const cache = new Map<string, string[]>()
const pending = new Map<string, Promise<string[]>>()

function seek(v: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      v.removeEventListener('seeked', finish)
      resolve()
    }
    v.addEventListener('seeked', finish)
    // a browser that never fires seeked must not hang the strip forever
    setTimeout(finish, 600)
    try {
      v.currentTime = t
    } catch {
      finish()
    }
  })
}

async function extract(asset: MediaAsset): Promise<string[]> {
  const v = document.createElement('video')
  v.src = asset.url
  v.muted = true
  v.playsInline = true
  v.preload = 'auto'
  v.crossOrigin = 'anonymous'
  await new Promise<void>((resolve, reject) => {
    const ok = () => resolve()
    v.addEventListener('loadeddata', ok, { once: true })
    v.addEventListener('error', () => reject(new Error('decode')), { once: true })
    setTimeout(ok, 4000)
    v.load()
  })
  const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : asset.duration || 1
  const w = 160
  const h = Math.max(1, Math.round(((v.videoHeight || 9) / (v.videoWidth || 16)) * w))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  const out: string[] = []
  if (ctx) {
    for (let i = 0; i < FRAMES; i++) {
      const t = Math.max(0, Math.min(dur - 0.05, (dur * (i + 0.5)) / FRAMES))
      await seek(v, t)
      try {
        ctx.drawImage(v, 0, 0, w, h)
        out.push(c.toDataURL('image/jpeg', 0.55))
      } catch {
        /* a frame that will not draw just leaves a gap */
      }
    }
  }
  v.removeAttribute('src')
  v.load()
  return out
}

/** Frames for this asset, or an empty list until they are ready. */
export function useFilmstrip(asset?: MediaAsset): string[] {
  const id = asset?.id || ''
  const ready = asset ? cache.get(id) : undefined
  const [frames, setFrames] = useState<string[]>(ready || [])

  useEffect(() => {
    if (!asset || asset.kind !== 'video') {
      setFrames([])
      return
    }
    const hit = cache.get(asset.id)
    if (hit) {
      setFrames(hit)
      return
    }
    let alive = true
    let job = pending.get(asset.id)
    if (!job) {
      job = extract(asset).then((f) => {
        cache.set(asset.id, f)
        pending.delete(asset.id)
        return f
      })
      pending.set(asset.id, job)
    }
    void job.then((f) => {
      if (alive) setFrames(f)
    }).catch(() => {
      if (alive) setFrames([])
    })
    return () => {
      alive = false
    }
  }, [asset?.id, asset?.kind, asset?.url])

  return frames
}
