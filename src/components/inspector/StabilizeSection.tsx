import React, { useState } from 'react'
import { Gauge, Loader2 } from 'lucide-react'
import type { Clip, MediaAsset } from '../../types'
import { useEditor } from '../../store'
import { Btn } from '../ui'
import { useT } from '../../i18n'
import { measureShake, stabilizePlan } from '../../lib/stabilize'

/**
 * Stabilization: measures the shake and writes counter-motion keyframes, zoomed
 * in just enough to keep the frame covered.
 */
export default function StabilizeSection({ clip, asset }: { clip: Clip; asset?: MediaAsset }) {
  const t = useT()
  const project = useEditor((s) => s.project)
  const updateClip = useEditor((s) => s.updateClip)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)

  if (!asset || (asset.kind !== 'video' && asset.kind !== 'image')) return null

  async function run() {
    if (!asset || busy) return
    setBusy(true)
    setNote(null)
    try {
      const shifts = await measureShake(asset, clip.inPoint, clip.duration)
      if (!shifts.length) {
        setNote({ ok: false, text: t('st.failed') })
        return
      }
      const plan = stabilizePlan(clip, asset, project, shifts)
      updateClip(clip.id, {
        keyframes: plan.keyframes,
        transform: { ...clip.transform, x: 0, y: 0, scale: 1 },
      })
      setNote({
        ok: true,
        text: t('st.done', {
          b: Math.round(plan.shakeBefore * 10) / 10,
          a: Math.round(plan.shakeAfter * 10) / 10,
          s: Math.round(plan.scale * 100) / 100,
        }),
      })
    } catch {
      setNote({ ok: false, text: t('rf.failed') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-2 rounded border border-ink-700 bg-ink-850 p-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1 text-[11px] font-semibold text-neutral-200">
            <Gauge size={12} className="text-accent" /> {t('st.title')}
          </div>
          <div className="mt-0.5 text-[10px] leading-snug text-neutral-500">{t('st.body')}</div>
        </div>
        <Btn size="sm" onClick={() => void run()} disabled={busy}>
          {busy ? <Loader2 size={11} className="animate-spin" /> : null} {busy ? t('st.working') : t('st.run')}
        </Btn>
      </div>
      <div className="mt-1 text-[10px] leading-snug text-neutral-500">{t('st.caveat')}</div>
      {note && (
        <div className={`mt-1.5 text-[10px] leading-snug ${note.ok ? 'text-accent' : 'text-orange-300'}`}>{note.text}</div>
      )}
    </div>
  )
}
