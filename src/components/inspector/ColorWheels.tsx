import React from 'react'
import { RotateCcw } from 'lucide-react'
import { DEFAULT_WHEELS, type Wheel, type Wheels } from '../../lib/grade'
import { useT, type StringKey } from '../../i18n'

const ROWS: { key: keyof Wheels; label: StringKey }[] = [
  { key: 'lift', label: 'wheel.lift' },
  { key: 'gamma', label: 'wheel.gamma' },
  { key: 'gain', label: 'wheel.gain' },
]

/** Lift, gamma and gain wheels: a colour and a strength for each tonal range. */
export default function ColorWheels({ value, onChange }: { value?: Wheels; onChange: (w: Wheels) => void }) {
  const t = useT()
  const wheels = value || DEFAULT_WHEELS
  const set = (key: keyof Wheels, patch: Partial<Wheel>) => onChange({ ...wheels, [key]: { ...wheels[key], ...patch } })
  const any = ROWS.some((r) => (wheels[r.key].strength || 0) > 0)

  return (
    <div className="space-y-2">
      {ROWS.map((row) => {
        const w = wheels[row.key]
        return (
          <div key={row.key} className="rounded border border-ink-800 bg-ink-850 p-2">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={w.color}
                onChange={(e) => set(row.key, { color: e.target.value })}
                className="h-6 w-8 cursor-pointer rounded border border-ink-700 bg-transparent"
                aria-label={t(row.label)}
              />
              <span className="text-[11px] text-neutral-300">{t(row.label)}</span>
              <span className="ml-auto font-mono text-[10px] text-neutral-500" dir="ltr">
                {Math.round((w.strength || 0) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={w.strength || 0}
              onChange={(e) => set(row.key, { strength: Number(e.target.value) })}
              className="mt-1 w-full accent-accent"
              aria-label={`${t(row.label)} ${Math.round((w.strength || 0) * 100)}%`}
            />
          </div>
        )
      })}
      <div className="flex items-center gap-2">
        <button
          onClick={() => onChange({ lift: { ...DEFAULT_WHEELS.lift }, gamma: { ...DEFAULT_WHEELS.gamma }, gain: { ...DEFAULT_WHEELS.gain } })}
          disabled={!any}
          className={`inline-flex items-center gap-1 rounded border border-ink-700 bg-ink-800 px-2 py-1 text-[10px] text-neutral-300 ${any ? 'hover:text-white' : 'opacity-40'}`}
        >
          <RotateCcw size={10} /> {t('wheel.reset')}
        </button>
      </div>
    </div>
  )
}
