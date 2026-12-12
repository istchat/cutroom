import React from 'react'
import ColorWheels from '../inspector/ColorWheels'
import { useEditor } from '../../store'
import { useT } from '../../i18n'
import type { Clip } from '../../types'

/**
 * Colour wheels on the phone: the same lift/gamma/gain grade the desktop inspector
 * offers, with the same component behind it so a wheel means the same thing on both.
 */
export function WheelsPanel({ clip }: { clip: Clip }) {
  const t = useT()
  const updateClip = useEditor((s) => s.updateClip)
  return (
    <div className="px-3 pb-4 pt-3">
      <div className="pb-2 text-[11px] text-neutral-400">{t('mt.wheelsHint')}</div>
      <div className="rounded-lg bg-ink-900 p-2">
        <ColorWheels value={clip.wheels} onChange={(wheels) => updateClip(clip.id, { wheels })} />
      </div>
    </div>
  )
}
