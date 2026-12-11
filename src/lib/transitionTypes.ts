import type { StringKey } from '../i18n'

export type TransitionKind =
  | 'fade'
  | 'slide'
  | 'push'
  | 'whip'
  | 'wipe'
  | 'zoom'
  | 'blur'
  | 'rotate'
  | 'flip'
  | 'iris'
  | 'clock'
  | 'blinds'
  | 'split'
  | 'checker'
  | 'glitch'
  | 'stretch'
  | 'swing'
  | 'drop'

export type TransitionEase = 'smooth' | 'linear' | 'in' | 'out'

/** One transition in the library: a primitive plus the numbers that make it its own thing. */
export interface TransitionSpec {
  id: string
  group: StringKey
  kind: TransitionKind
  ease?: TransitionEase
  /** degrees; the direction the incoming clip comes from */
  angle?: number
  blur?: number
  strength?: number
  dir?: 'in' | 'out' | 'cw' | 'ccw'
  mode?: 'open' | 'close'
  start?: number
  axis?: 'x' | 'y'
  count?: number
  slices?: number
  feather?: number
  /** shifts the start of a wipe along its axis, -1..1 */
  offset?: number
}

export interface TransitionGroup {
  key: StringKey
  items: TransitionSpec[]
}

export function easeValue(p: number, ease: TransitionEase = 'smooth'): number {
  const x = Math.max(0, Math.min(1, p))
  switch (ease) {
    case 'linear':
      return x
    case 'in':
      return x * x
    case 'out':
      return 1 - (1 - x) * (1 - x)
    default:
      return x * x * (3 - 2 * x)
  }
}
