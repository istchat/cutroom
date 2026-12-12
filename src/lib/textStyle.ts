import type { Clip } from '../types'
import type { StringKey } from '../i18n'

/** The fonts a text clip can use, shared by the desktop inspector and the phone sheet. */
export const FONT_OPTIONS = [
  { value: 'Inter, system-ui, sans-serif', label: 'Inter' },
  { value: 'Arial, Helvetica, sans-serif', label: 'Arial' },
  { value: 'Georgia, serif', label: 'Georgia' },
  { value: '"Times New Roman", serif', label: 'Times' },
  { value: 'Impact, Charcoal, sans-serif', label: 'Impact' },
  { value: '"Courier New", monospace', label: 'Courier' },
  { value: 'Verdana, Geneva, sans-serif', label: 'Verdana' },
  { value: '"Trebuchet MS", sans-serif', label: 'Trebuchet' },
  { value: '"Comic Sans MS", cursive', label: 'Comic' },
  { value: '"Brush Script MT", cursive', label: 'Script' },
]

/** One-tap looks, so a caption can be styled the way the phone app does it. */
export const TEXT_PRESETS: { name: StringKey; patch: Partial<NonNullable<Clip['text']>> }[] = [
  { name: 'tp.boldWhite', patch: { color: '#ffffff', fontWeight: 900, strokeWidth: 0, backgroundColor: 'transparent', shadow: true } },
  { name: 'tp.captionBar', patch: { color: '#ffffff', fontWeight: 700, backgroundColor: '#000000', strokeWidth: 0, shadow: false } },
  { name: 'tp.accentPop', patch: { color: '#ff6b1a', fontWeight: 900, strokeWidth: 0, backgroundColor: 'transparent', shadow: true } },
  { name: 'tp.outline', patch: { color: '#ffffff', strokeColor: '#000000', strokeWidth: 8, backgroundColor: 'transparent', shadow: false } },
  { name: 'tp.neon', patch: { color: '#7cf9ff', strokeColor: '#003b47', strokeWidth: 4, shadow: true, backgroundColor: 'transparent' } },
]
