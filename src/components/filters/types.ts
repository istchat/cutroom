import type { Filters } from '../../types'
import type { StringKey } from '../../i18n'

export interface FilterPreset {
  /** i18n key for the filter's name */
  key: StringKey
  /** i18n key for the family it sits in */
  group: StringKey
  f: Partial<Filters>
}

export interface FilterGroup {
  key: StringKey
  items: FilterPreset[]
}
