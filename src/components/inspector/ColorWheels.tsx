import React from 'react'
import { RotateCcw } from 'lucide-react'
import { DEFAULT_WHEELS, type Wheel, type Wheels } from '../../lib/grade'
import { colorAt, isAnimated, putKeyframe, valueAt, wheelsAt } from '../../lib/animate'
import type { Clip } from '../../types'
import { useEditor } from '../../store'
import { useT, type StringKey } from '../../i18n'

const ROWS: { key: keyof Wheels; label: StringKey }[] = [
  { key: 'lift', label: 'wheel.lift' },
  { key: 'gamma', label: 'wheel.gamma' },
  { key: 'gain', label: 'wheel.gain' },
]

/**
 * Lift, gamma and gain wheels: a colour and a strength for each tonal range.
 *
 * With a clip in hand each row can carry keyframes, so a grade can drift over
 * the shot; without one (the mobile panels) it stays a plain static control.
 */
export default function ColorWheels({
  value,
  onChange,
  clip,
}: {
  value?: Wheels
  onChange: (w: Wheels) => void
  clip?: Clip
}) {
  const t = useT()
  const time = useEditor((s) => s.time)
  const updateClip = useEditor((s) => s.updateClip)
  const base = value || DEFAULT_WHEELS
  const local = clip ? Math.max(0, Math.min(clip.duration, time - clip.start)) : 0
  const wheels = (clip ? wheelsAt(clip, local) : null) || base
  const any = ROWS.some((r) => (wheels[r.key].strength || 0) > 0)

  const set = (key: keyof Wheels, patch: Partial<Wheel>) => onChange({ ...base, [key]: { ...base[key], ...patch } })

  const cPath = (key: keyof Wheels) => `wheels.${key}.color`
  const sPath = (key: keyof Wheels) => `wheels.${key}.strength`
  const animated = (key: keyof Wheels) => !!clip && (isAnimated(clip, cPath(key)) || isAnimated(clip, sPath(key)))
  const keyed = (key: keyof Wheels) =>
    !!clip && !!clip.anim?.[cPath(key)]?.some((k) => Math.abs(k.time - local) < 0.02)

  const write = (key: keyof Wheels, patch: Partial<Wheel>) => {
    if (!clip || !animated(key)) {
      set(key, patch)
      return
    }
    let anim = clip.anim || {}
    if (patch.color !== undefined) {
      anim = putKeyframe({ ...clip, anim } as Clip, cPath(key), { time: local, value: 0, color: patch.color, ease: 'inOut' })
    }
    if (patch.strength !== undefined) {
      anim = putKeyframe({ ...clip, anim } as Clip, sPath(key), { time: local, value: patch.strength, ease: 'inOut' })
    }
    updateClip(clip.id, { anim })
  }

  const toggleKey = (key: keyof Wheels) => {
    if (!clip) return
    const cur = wheels[key]
    if (keyed(key)) {
      const anim = { ...(clip.anim || {}) }
      for (const p of [cPath(key), sPath(key)]) {
        const next = (anim[p] || []).filter((k) => Math.abs(k.time - local) >= 0.02)
        if (next.length) anim[p] = next
        else delete anim[p]
      }
      updateClip(clip.id, { anim })
      return
    }
    let anim = putKeyframe(clip, cPath(key), { time: local, value: 0, color: cur.color, ease: 'inOut' })
    anim = putKeyframe({ ...clip, anim } as Clip, sPath(key), { time: local, value: cur.strength || 0, ease: 'inOut' })
    // a track on its own does nothing: the grade needs a base object to read from
    updateClip(clip.id, { anim, wheels: clip.wheels || DEFAULT_WHEELS })
  }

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
                onChange={(e) => write(row.key, { color: e.target.value })}
                className="h-6 w-8 cursor-pointer rounded border border-ink-700 bg-transparent"
                aria-label={t(row.label)}
                data-testid={`wheel-colour-${row.key}`}
              />
              <span className="text-[11px] text-neutral-300">{t(row.label)}</span>
              <span className="ml-auto font-mono text-[10px] text-neutral-500" dir="ltr">
                {Math.round((w.strength || 0) * 100)}%
              </span>
              {clip && (
                <button
                  onClick={() => toggleKey(row.key)}
                  title={keyed(row.key) ? 'Remove keyframe' : 'Add keyframe'}
                  aria-label={`${keyed(row.key) ? 'remove' : 'add'}-wheel-keyframe-${row.key}`}
                  data-testid={`wheel-key-${row.key}`}
                  data-keyed={keyed(row.key) ? '1' : '0'}
                  data-animated={animated(row.key) ? '1' : '0'}
                  className={`rounded px-1 text-[10px] ${keyed(row.key) ? 'text-accent' : animated(row.key) ? 'text-neutral-300' : 'text-neutral-600 hover:text-neutral-300'}`}
                >
                  ◆
                </button>
              )}
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={w.strength || 0}
              onChange={(e) => write(row.key, { strength: Number(e.target.value) })}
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
