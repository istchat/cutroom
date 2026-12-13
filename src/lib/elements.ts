import type { MediaAsset } from '../types'

/** Keeps one decoding element per asset alive so scrubbing and playback stay smooth. */
export class ElementPool {
  private videos = new Map<string, HTMLVideoElement>()
  private audios = new Map<string, HTMLAudioElement>()
  private images = new Map<string, HTMLImageElement>()

  constructor(public audioEnabled = true, public fullQuality = false) {}

  video(asset: MediaAsset): HTMLVideoElement {
    // the editor plays the small proxy; the export asks for full quality and gets the original
    const src = !this.fullQuality && asset.proxyUrl ? asset.proxyUrl : asset.url
    const key = src === asset.url ? asset.id : `${asset.id}:proxy`
    let el = this.videos.get(key)
    if (!el) {
      el = document.createElement('video')
      el.src = src
      el.preload = 'auto'
      el.playsInline = true
      el.muted = !this.audioEnabled
      el.crossOrigin = 'anonymous'
      el.load()
      this.videos.set(key, el)
    }
    el.muted = !this.audioEnabled
    return el
  }

  audio(asset: MediaAsset): HTMLAudioElement {
    let el = this.audios.get(asset.id)
    if (!el) {
      el = document.createElement('audio')
      el.src = asset.url
      el.preload = 'auto'
      el.muted = !this.audioEnabled
      this.audios.set(asset.id, el)
    }
    el.muted = !this.audioEnabled
    return el
  }

  image(asset: MediaAsset): HTMLImageElement {
    // the editor draws the downscaled copy when there is one; the export asks for
    // full quality and gets the original, so the file it writes is unchanged
    const src = !this.fullQuality && asset.previewUrl ? asset.previewUrl : asset.url
    const key = src === asset.url ? asset.id : `${asset.id}:preview`
    let el = this.images.get(key)
    if (!el) {
      el = new Image()
      el.src = src
      this.images.set(key, el)
    }
    return el
  }

  ready(asset: MediaAsset): boolean {
    if (asset.kind === 'image') {
      const key = !this.fullQuality && asset.previewUrl ? `${asset.id}:preview` : asset.id
      const img = this.images.get(key)
      return !!img && img.complete && img.naturalWidth > 0
    }
    if (asset.kind === 'audio') return true
    const v = this.videos.get(!this.fullQuality && asset.proxyUrl ? `${asset.id}:proxy` : asset.id)
    return !!v && v.readyState >= 2
  }

  dispose() {
    this.videos.forEach((v) => { v.pause(); v.removeAttribute('src'); v.load() })
    this.audios.forEach((a) => { a.pause(); a.removeAttribute('src'); a.load() })
    this.videos.clear()
    this.audios.clear()
    this.images.clear()
  }
}

export function seekElement(el: HTMLMediaElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    if (Math.abs(el.currentTime - time) < 0.005 && el.readyState >= 2) return resolve()
    let settled = false
    const done = () => {
      if (settled) return
      settled = true
      el.removeEventListener('seeked', done)
      resolve()
    }
    el.addEventListener('seeked', done)
    try {
      el.currentTime = Math.max(0, time)
    } catch {
      done()
    }
    setTimeout(done, 500)
  })
}

export function waitReady(el: HTMLMediaElement | HTMLImageElement, timeout = 8000): Promise<void> {
  return new Promise((resolve) => {
    let settled = false
    const done = () => {
      if (settled) return
      settled = true
      resolve()
    }
    const event = el instanceof HTMLImageElement ? 'load' : 'loadeddata'
    el.addEventListener(event, done, { once: true })
    el.addEventListener('error', done, { once: true })
    setTimeout(done, timeout)
  })
}
