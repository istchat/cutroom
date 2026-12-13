import type { TextProps } from '../types'

export type CaptionStyleId = 'bold' | 'bar' | 'orange' | 'outline' | 'ayah'

export interface CaptionStyle {
  id: CaptionStyleId
  patch: Partial<TextProps>
  /** where the block sits, as a fraction of frame height below centre */
  y?: number
  /** type size as a fraction of frame width, so a vertical frame is not set in landscape type */
  fontScale?: number
}

const BASE: Partial<TextProps> = {
  fontFamily: 'Inter, system-ui, sans-serif',
  align: 'center',
  lineHeight: 1.15,
  letterSpacing: 0,
  italic: false,
  uppercase: false,
}

export const CAPTION_STYLES: CaptionStyle[] = [
  {
    id: 'bold',
    patch: { ...BASE, fontWeight: 900, fontSize: 64, color: '#ffffff', strokeColor: '#000000', strokeWidth: 6, backgroundColor: 'transparent', shadow: true },
  },
  {
    id: 'bar',
    patch: { ...BASE, fontWeight: 800, fontSize: 52, color: '#ffffff', strokeWidth: 0, backgroundColor: '#000000', padding: 18, shadow: false },
  },
  {
    id: 'orange',
    patch: { ...BASE, fontWeight: 800, fontSize: 54, color: '#101014', strokeWidth: 0, backgroundColor: '#ff6b1a', padding: 16, shadow: false },
  },
  {
    // the Quran shape: small, no box, low in the frame, with room for the ayah number
    id: 'ayah',
    y: 0.34,
    fontScale: 0.055,
    patch: { ...BASE, fontFamily: "'Amiri Quran', 'Inter', serif", fontWeight: 400, fontSize: 44, color: '#ffffff', strokeColor: '#000000', strokeWidth: 0, backgroundColor: 'transparent', padding: 0, shadow: true },
  },
  {
    id: 'outline',
    patch: { ...BASE, fontWeight: 900, fontSize: 68, color: '#ffffff', strokeColor: '#101014', strokeWidth: 10, backgroundColor: 'transparent', shadow: false },
  },
]

export function captionStyle(id: CaptionStyleId): CaptionStyle {
  return CAPTION_STYLES.find((s) => s.id === id) || CAPTION_STYLES[0]
}

/**
 * Turn a pasted script into caption lines. Existing line breaks are respected,
 * long lines are wrapped at word boundaries, and a line that is far shorter
 * than the limit is merged with the next one so captions do not flash.
 */
export function splitScript(text: string, maxChars = 30): string[] {
  const out: string[] = []
  const paragraphs = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  for (const para of paragraphs) {
    const words = para.split(/\s+/)
    let line = ''
    for (const word of words) {
      const next = line ? `${line} ${word}` : word
      if (next.length <= maxChars) {
        line = next
        continue
      }
      if (line) out.push(line)
      if (word.length > maxChars) {
        // a single very long word: hard break it rather than overflow the frame
        let rest = word
        while (rest.length > maxChars) {
          out.push(rest.slice(0, maxChars))
          rest = rest.slice(maxChars)
        }
        line = rest
      } else {
        line = word
      }
    }
    if (line) out.push(line)
  }

  // merge crumbs into the line before them
  const merged: string[] = []
  for (const line of out) {
    const prev = merged[merged.length - 1]
    if (prev && (line.length < 4 || prev.length + line.length + 1 <= maxChars * 0.55)) {
      merged[merged.length - 1] = `${prev} ${line}`
    } else {
      merged.push(line)
    }
  }
  return merged
}

export function captionTiming(count: number, from: number, duration: number): { start: number; duration: number }[] {
  const total = duration > 0 ? duration : count * 2.5
  const each = total / Math.max(1, count)
  return Array.from({ length: count }, (_, i) => ({ start: from + i * each, duration: each }))
}
