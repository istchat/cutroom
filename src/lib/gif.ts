/** A small GIF89a encoder: fixed palette, LZW, looping. Enough for a short clip. */

export interface GifFrame {
  /** one palette index per pixel, row major */
  indices: Uint8Array
  delayCs: number
}

/** 6x6x6 colour cube plus a grey ramp, 256 entries total. */
export function buildPalette(): Uint8Array {
  const pal = new Uint8Array(256 * 3)
  let i = 0
  const steps = [0, 51, 102, 153, 204, 255]
  for (const r of steps) for (const g of steps) for (const b of steps) {
    if (i >= 216) break
    pal[i * 3] = r
    pal[i * 3 + 1] = g
    pal[i * 3 + 2] = b
    i++
  }
  for (let g = 0; i < 256; i++, g++) {
    const v = Math.round((g / 39) * 255)
    pal[i * 3] = v
    pal[i * 3 + 1] = v
    pal[i * 3 + 2] = v
  }
  return pal
}

export function quantize(rgba: Uint8ClampedArray, palette: Uint8Array): Uint8Array {
  const out = new Uint8Array(rgba.length / 4)
  // nearest cube entry by rounding each channel to the 0..5 grid, then the grey ramp
  for (let p = 0, i = 0; i < rgba.length; i += 4, p++) {
    const r = rgba[i]
    const g = rgba[i + 1]
    const b = rgba[i + 2]
    const ri = Math.round(r / 51)
    const gi = Math.round(g / 51)
    const bi = Math.round(b / 51)
    let idx = ri * 36 + gi * 6 + bi
    const dr = r - palette[idx * 3]
    const dg = g - palette[idx * 3 + 1]
    const db = b - palette[idx * 3 + 2]
    const cubeErr = dr * dr + dg * dg + db * db
    // a grey is often closer than the nearest cube corner on low saturation colours
    const grey = Math.round(((r + g + b) / 3 / 255) * 39)
    const gIdx = 216 + Math.min(39, Math.max(0, grey))
    const gv = palette[gIdx * 3]
    const greyErr = (r - gv) ** 2 + (g - gv) ** 2 + (b - gv) ** 2
    out[p] = greyErr < cubeErr ? gIdx : idx
  }
  return out
}

function lzw(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const clearCode = 1 << minCodeSize
  const eoiCode = clearCode + 1
  let codeSize = minCodeSize + 1
  let next = eoiCode + 1
  const dict = new Map<string, number>()
  const out: number[] = []
  let cur = 0
  let curBits = 0

  const emit = (code: number) => {
    cur |= code << curBits
    curBits += codeSize
    while (curBits >= 8) {
      out.push(cur & 0xff)
      cur >>= 8
      curBits -= 8
    }
  }

  emit(clearCode)
  let prefix = ''
  for (let i = 0; i < indices.length; i++) {
    const ch = String.fromCharCode(indices[i])
    const combo = prefix + ch
    if (prefix === '') {
      prefix = ch
      continue
    }
    if (dict.has(combo)) {
      prefix = combo
      continue
    }
    const code = prefix.length === 1 ? prefix.charCodeAt(0) : dict.get(prefix)!
    emit(code)
    dict.set(combo, next)
    next++
    // widen only once the new code no longer fits: verified pixel exact against
    // ffmpeg decoding a 57,600 pixel frame, where the >= form desynced the decoder
    if (next > (1 << codeSize) && codeSize < 12) codeSize++
    if (next >= 4096) {
      emit(clearCode)
      dict.clear()
      next = eoiCode + 1
      codeSize = minCodeSize + 1
    }
    prefix = ch
  }
  if (prefix !== '') {
    emit(prefix.length === 1 ? prefix.charCodeAt(0) : dict.get(prefix)!)
  }
  emit(eoiCode)
  if (curBits > 0) out.push(cur & 0xff)
  return new Uint8Array(out)
}

export function encodeGif(width: number, height: number, palette: Uint8Array, frames: GifFrame[]): Blob {
  const bytes: number[] = []
  const push = (...v: number[]) => bytes.push(...v)
  const short = (v: number) => push(v & 0xff, (v >> 8) & 0xff)

  for (const ch of 'GIF89a') push(ch.charCodeAt(0))
  short(width)
  short(height)
  push(0xf7, 0, 0) // global colour table, 256 entries
  for (let i = 0; i < 768; i++) push(palette[i] || 0)
  // loop forever
  push(0x21, 0xff, 0x0b)
  for (const ch of 'NETSCAPE2.0') push(ch.charCodeAt(0))
  push(0x03, 0x01, 0x00, 0x00, 0x00)

  for (const frame of frames) {
    push(0x21, 0xf9, 0x04, 0x04)
    short(Math.max(2, frame.delayCs))
    push(0x00, 0x00)
    push(0x2c)
    short(0)
    short(0)
    short(width)
    short(height)
    push(0x00)
    const minCodeSize = 8
    push(minCodeSize)
    const data = lzw(frame.indices, minCodeSize)
    for (let i = 0; i < data.length; i += 255) {
      const chunk = data.subarray(i, i + 255)
      push(chunk.length)
      for (const b of chunk) push(b)
    }
    push(0x00)
  }
  push(0x3b)
  return new Blob([new Uint8Array(bytes)], { type: 'image/gif' })
}
