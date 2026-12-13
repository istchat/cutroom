import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useEditor } from '../store'
import { useT } from '../i18n'
import { meterPeak } from '../lib/trackMix'
import { trackMeters } from '../lib/trackLive'
import { trackTitle } from '../lib/trackNames'
import type { Track, TrackMix } from '../types'

const REST: TrackMix = { low: 0, mid: 0, high: 0, comp: 0, limit: false }

function strip(track: Track): TrackMix {
  return { ...REST, ...(track.mix || {}) }
}

function Meter({ trackId, compact }: { trackId: string; compact?: boolean }) {
  const [level, setLevel] = useState(0)
  const peak = useRef(0)
  useEffect(() => {
    const id = setInterval(() => {
      const v = meterPeak(trackMeters.get(trackId) || null)
      // a meter falls back slowly so a short peak stays readable
      peak.current = Math.max(v, peak.current * 0.86)
      setLevel(peak.current)
    }, 60)
    return () => clearInterval(id)
  }, [trackId])
  const db = level > 0 ? 20 * Math.log10(level) : -60
  const pct = Math.max(0, Math.min(100, ((db + 60) / 60) * 100))
  return (
    <div className={`overflow-hidden rounded bg-ink-850 ${compact ? 'h-1.5' : 'h-2'} w-full`} title={`${db.toFixed(1)} dB`}>
      <div
        className={`h-full ${db > -1 ? 'bg-red-500' : db > -8 ? 'bg-amber-400' : 'bg-emerald-500'}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  suffix,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  suffix?: string
  onChange: (v: number) => void
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-[10px] text-neutral-400">
        <span>{label}</span>
        <span dir="ltr" className="tabular-nums text-neutral-300">
          {value > 0 && min < 0 ? '+' : ''}
          {Number(value.toFixed(2))}
          {suffix ?? ''}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1 w-full accent-accent"
      />
    </label>
  )
}

/** One track's strip: fader, three EQ bands, compressor amount, limiter, meter. */
export function TrackStrip({ track, compact }: { track: Track; compact?: boolean }) {
  const t = useT()
  const updateTrack = useEditor((s) => s.updateTrack)
  const mix = strip(track)
  const set = (patch: Partial<TrackMix>) => updateTrack(track.id, { mix: { ...mix, ...patch } })
  return (
    <div className={`rounded-lg border border-ink-800 bg-ink-900 ${compact ? 'p-2' : 'p-2.5'}`}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="truncate text-[11px] text-neutral-200">{trackTitle(track, t)}</span>
        <span className="shrink-0 text-[9px] uppercase tracking-wide text-neutral-500">{t(`mix.kind.${track.kind}` as never)}</span>
      </div>
      <Meter trackId={track.id} compact={compact} />
      <div className="mt-2 space-y-1.5">
        <Slider
          label={t('mix.level')}
          value={Math.round((track.volume ?? 1) * 100)}
          min={0}
          max={200}
          step={1}
          suffix="%"
          onChange={(v) => updateTrack(track.id, { volume: v / 100 })}
        />
        <Slider label={t('mix.low')} value={mix.low} min={-12} max={12} step={0.5} suffix=" dB" onChange={(v) => set({ low: v })} />
        <Slider label={t('mix.mid')} value={mix.mid} min={-12} max={12} step={0.5} suffix=" dB" onChange={(v) => set({ mid: v })} />
        <Slider label={t('mix.high')} value={mix.high} min={-12} max={12} step={0.5} suffix=" dB" onChange={(v) => set({ high: v })} />
        <Slider label={t('mix.comp')} value={mix.comp} min={0} max={1} step={0.05} onChange={(v) => set({ comp: v })} />
        <label className="flex items-center justify-between pt-0.5 text-[10px] text-neutral-400">
          <span>{t('mix.limit')}</span>
          <input type="checkbox" checked={mix.limit} onChange={(e) => set({ limit: e.target.checked })} className="h-3.5 w-3.5 accent-accent" />
        </label>
      </div>
    </div>
  )
}

/** The strips on their own, for the phone sheet. */
export function MixerStrips({ compact }: { compact?: boolean }) {
  const tracks = useEditor((s) => s.project.tracks)
  const shown = tracks.filter((tr) => tr.kind !== 'text' && tr.kind !== 'sticker')
  return (
    <div className={`grid gap-2 ${compact ? 'grid-cols-1' : 'grid-cols-2 lg:grid-cols-3'}`}>
      {shown.map((tr) => (
        <TrackStrip key={tr.id} track={tr} compact={compact} />
      ))}
    </div>
  )
}

export default function MixerDialog({ onClose }: { onClose: () => void }) {
  const t = useT()
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-3">
      <div className="absolute inset-0 bg-black/60" onPointerDown={onClose} />
      <div className="relative flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-ink-700 bg-ink-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-ink-800 px-3 py-2">
          <span className="text-[13px] font-semibold text-white">{t('mix.title')}</span>
          <button onClick={onClose} aria-label="close" className="rounded p-1.5 text-neutral-400 hover:bg-ink-800 hover:text-white">
            <X size={16} />
          </button>
        </div>
        <div className="overflow-y-auto p-2">
          <MixerStrips />
        </div>
      </div>
    </div>
  )
}
