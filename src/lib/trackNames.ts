import type { Track, TrackKind } from '../types'

/**
 * The names a track starts life with. A track the user has not renamed should
 * read in the app's own language, not in whatever language it was created in,
 * so a project made in English still shows صوت inside an Arabic UI.
 */
const DEFAULT_NAMES: Record<TrackKind, string> = {
  video: 'Video',
  audio: 'Audio',
  overlay: 'Overlay',
  text: 'Text',
  sticker: 'Stickers',
}

/** The label to show for a track: its own name if the user gave it one, else the translated kind. */
export function trackTitle(track: Track, t: (key: `track.${TrackKind}`) => string): string {
  const base = DEFAULT_NAMES[track.kind]
  const numbered = new RegExp(`^${base} \\d+$`)
  const untouched = track.name === base || numbered.test(track.name)
  return untouched ? t(`track.${track.kind}`) : track.name
}
