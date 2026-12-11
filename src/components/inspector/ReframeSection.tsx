import React, { useState } from 'react'
import { Crop, Loader2 } from 'lucide-react'
import type { Clip, MediaAsset } from '../../types'
import { useEditor } from '../../store'
import { Btn } from '../ui'
import { useT } from '../../i18n'
import { reframePlan, trackSubject } from '../../lib/reframe'

/**
 * Auto reframe: follow the subject and keep it centred when the clip does not
 * match the project frame. Saliency, not faces, so it works on products and
 * hands as well; the keyframes it writes are ordinary ones he can adjust.
 */
export default function ReframeSection({ clip, asset }: { clip: Clip; asset?: MediaAsset }) {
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
      const points = await trackSubject(asset, clip.inPoint, clip.duration)
      if (!points.length) {
        setNote({ ok: false, text: t('rf.failed') })
        return
      }
      const plan = reframePlan(clip, asset, project, points)
      updateClip(clip.id, {
        keyframes: plan.keyframes,
        transform: { ...clip.transform, x: 0, y: 0, scale: 1 },
      })
      setNote({
        ok: true,
        text: t('rf.done', {
          n: plan.keyframes.length,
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
            <Crop size={12} className="text-accent" /> {t('rf.title')}
          </div>
          <div className="mt-0.5 text-[10px] leading-snug text-neutral-500">{t('rf.body')}</div>
        </div>
        <Btn size="sm" onClick={() => void run()} disabled={busy}>
          {busy ? <Loader2 size={11} className="animate-spin" /> : null} {busy ? t('rf.working') : t('rf.run')}
        </Btn>
      </div>
      {note && (
        <div className={`mt-1.5 text-[10px] leading-snug ${note.ok ? 'text-accent' : 'text-orange-300'}`}>{note.text}</div>
      )}
    </div>
  )
}
