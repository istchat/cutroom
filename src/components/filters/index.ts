import type { FilterPreset, FilterGroup } from './types'
import { SET1 } from './set1'
import { SET2 } from './set2'
import { SET3 } from './set3'

export const FILTER_LIBRARY: FilterPreset[] = [...SET1, ...SET2, ...SET3]

export const FILTER_GROUPS: FilterGroup[] = [
  { key: 'fg.basic', items: FILTER_LIBRARY.filter((p) => p.group === 'fg.basic') },
  { key: 'fg.warm', items: FILTER_LIBRARY.filter((p) => p.group === 'fg.warm') },
  { key: 'fg.cool', items: FILTER_LIBRARY.filter((p) => p.group === 'fg.cool') },
  { key: 'fg.film', items: FILTER_LIBRARY.filter((p) => p.group === 'fg.film') },
  { key: 'fg.vintage', items: FILTER_LIBRARY.filter((p) => p.group === 'fg.vintage') },
  { key: 'fg.mono', items: FILTER_LIBRARY.filter((p) => p.group === 'fg.mono') },
  { key: 'fg.dream', items: FILTER_LIBRARY.filter((p) => p.group === 'fg.dream') },
  { key: 'fg.punch', items: FILTER_LIBRARY.filter((p) => p.group === 'fg.punch') },
  { key: 'fg.neon', items: FILTER_LIBRARY.filter((p) => p.group === 'fg.neon') },
  { key: 'fg.dark', items: FILTER_LIBRARY.filter((p) => p.group === 'fg.dark') },
  { key: 'fg.teal', items: FILTER_LIBRARY.filter((p) => p.group === 'fg.teal') },
  { key: 'fg.gold', items: FILTER_LIBRARY.filter((p) => p.group === 'fg.gold') },
  { key: 'fg.moody', items: FILTER_LIBRARY.filter((p) => p.group === 'fg.moody') },
  { key: 'fg.pastel', items: FILTER_LIBRARY.filter((p) => p.group === 'fg.pastel') },
  { key: 'fg.earth', items: FILTER_LIBRARY.filter((p) => p.group === 'fg.earth') },
  { key: 'fg.highkey', items: FILTER_LIBRARY.filter((p) => p.group === 'fg.highkey') },
  { key: 'fg.duotone', items: FILTER_LIBRARY.filter((p) => p.group === 'fg.duotone') },
]
