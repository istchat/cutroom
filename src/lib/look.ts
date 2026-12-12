import type { Filters } from '../types'

/** Filters that leave the picture alone: every preset is written as a delta from here. */
export const NEUTRAL_LOOK: Filters = {
  brightness: 1,
  contrast: 1,
  saturation: 1,
  hue: 0,
  blur: 0,
  grayscale: 0,
  sepia: 0,
  bloom: 0,
  lift: 0,
  split: 0,
  splitHue: 195,
  tintAmount: 0,
  tintColor: '#ffffff',
  tintMode: 'multiply',
  tint2Color: '#000000',
  tint2Amount: 0,
  tint2Mode: 'screen',
  vignette: 0,
}

export interface LookPreset {
  id: string
  labelKey: string
  filters: Partial<Filters>
}

/** Starting points for a project-wide grade, not a finished colour science. */
export const LOOK_PRESETS: LookPreset[] = [
  { id: 'none', labelKey: 'look.none', filters: {} },
  {
    id: 'warm',
    labelKey: 'look.warm',
    filters: { brightness: 1.05, saturation: 1.1, split: 0.35, splitHue: 28, tintAmount: 0.16, tintColor: '#ffb46b', tintMode: 'soft-light' },
  },
  {
    id: 'cool',
    labelKey: 'look.cool',
    filters: { brightness: 1.02, saturation: 0.96, split: 0.4, splitHue: 212, tintAmount: 0.18, tintColor: '#6bb8ff', tintMode: 'soft-light' },
  },
  { id: 'mono', labelKey: 'look.mono', filters: { grayscale: 1, contrast: 1.12, lift: 0.12 } },
  { id: 'punch', labelKey: 'look.punch', filters: { contrast: 1.22, saturation: 1.3, bloom: 0.18, vignette: 0.18 } },
  { id: 'film', labelKey: 'look.film', filters: { contrast: 1.08, saturation: 0.88, lift: 0.2, sepia: 0.12, split: 0.3, splitHue: 32, vignette: 0.22 } },
]

export function presetById(id: string): LookPreset {
  return LOOK_PRESETS.find((p) => p.id === id) || LOOK_PRESETS[0]
}

export function filtersForPreset(id: string): Filters {
  return { ...NEUTRAL_LOOK, ...presetById(id).filters }
}

/** How far the frame moves from neutral: 0 leaves it alone, 1 is the preset as written. */
export function blendLook(base: Filters, target: Filters, amount: number): Filters {
  const a = Math.max(0, Math.min(1, amount))
  const mix = (from: number, to: number, neutral: number) => neutral + (to - neutral) * a + (from - neutral) * 0
  const mul = (to: number) => 1 + (to - 1) * a
  return {
    ...target,
    brightness: mul(target.brightness),
    contrast: mul(target.contrast),
    saturation: mul(target.saturation),
    hue: target.hue * a,
    blur: target.blur * a,
    grayscale: target.grayscale * a,
    sepia: target.sepia * a,
    bloom: target.bloom * a,
    lift: target.lift * a,
    split: target.split * a,
    tintAmount: target.tintAmount * a,
    tint2Amount: target.tint2Amount * a,
    vignette: target.vignette * a,
  }
}
