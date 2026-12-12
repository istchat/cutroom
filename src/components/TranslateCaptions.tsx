import React, { useMemo, useState } from 'react'
import { Languages } from 'lucide-react'
import { useEditor } from '../store'
import { Btn } from './ui'
import { useT } from '../i18n'
import { translateLines, type TransLang } from '../lib/translate'
import { ASPECTS } from '../types'

/**
 * Translate the caption clips already on the timeline into the other language.
 * The translated lines land on a new text track with the same timings, so the
 * original captions stay where they are and either set can be muted or moved.
 */
export default function TranslateCaptions({ onDone }: { onDone?: () => void }) {
  const t = useT()
  const project = useEditor((s) => s.project)
  const addTrack = useEditor((s) => s.addTrack)
  const addTimedCaptions = useEditor((s) => s.addTimedCaptions)
  const updateTransform = useEditor((s) => s.updateTransform)
  const [source, setSource] = useState<TransLang>('ar')
  const [target, setTarget] = useState<TransLang>('en')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const captions = useMemo(
    () =>
      project.clips
        .filter((c) => c.type === 'text' && c.text && !c.text.translated)
        .slice()
        .sort((a, b) => a.start - b.start),
    [project.clips],
  )

  async function run() {
    if (!captions.length || busy) return
    setBusy(true)
    setNote(null)
    try {
      const lines = captions.map((c) => c.text!.content)
      const res = await translateLines(lines, source, target)
      const items = captions.map((c, i) => ({
        text: res.lines[i] || c.text!.content,
        start: c.start,
        end: c.start + c.duration,
      }))
      const trackId = addTrack('text')
      const style = { ...captions[0].text!, translated: true }
      const ids = addTimedCaptions(items, style, trackId)
      // two languages on the same line overlap, so the pair is split: the
      // original moves above the middle and the translation sits below it
      const dy = Math.round(ASPECTS[project.aspect].h * 0.16)
      if (captions.every((c) => c.transform.y === 0)) {
        for (const c of captions) updateTransform(c.id, { y: -dy })
      }
      ids.forEach((id, i) => updateTransform(id, { y: captions[i].transform.y + dy }))
      setNote({ kind: 'ok', text: t('tx.done', { n: items.length }) })
      onDone?.()
    } catch (e) {
      setNote({ kind: 'error', text: t('tx.failed', { msg: String((e as Error)?.message || e) }) })
    } finally {
      setBusy(false)
    }
  }

  const pick = (value: TransLang, set: (l: TransLang) => void) => (
    <select
      value={value}
      onChange={(e) => set(e.target.value as TransLang)}
      className="mt-1 w-full rounded border border-ink-700 bg-ink-850 px-2 py-1.5 text-[12px] text-neutral-100"
    >
      <option value="ar">{t('tx.arabic')}</option>
      <option value="en">{t('tx.english')}</option>
    </select>
  )

  return (
    <div className="mt-4 rounded border border-ink-700 bg-ink-850 p-2">
      <div className="flex items-center gap-1.5 text-[12px] font-semibold text-neutral-200">
        <Languages size={13} className="text-accent" /> {t('tx.title')}
      </div>
      <div className="mt-1 text-[11px] leading-snug text-neutral-500">{t('tx.body')}</div>

      {/* the honesty label is part of the feature: always shown, never softened */}
      <div className="mt-2 rounded border border-amber-600/60 bg-amber-500/10 p-2 text-[11px] leading-snug text-amber-100">
        <div>{t('tx.warn')}</div>
        {source === 'ar' && target === 'en' && (
          <div className="mt-1 font-semibold">{t('tx.warnArEn')}</div>
        )}
      </div>

      {captions.length === 0 ? (
        <div className="mt-2 text-[11px] text-neutral-500">{t('tx.noneFree')}</div>
      ) : (
        <>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div>
              <div className="text-[11px] text-neutral-400">{t('tx.from')}</div>
              {pick(source, setSource)}
            </div>
            <div>
              <div className="text-[11px] text-neutral-400">{t('tx.to')}</div>
              {pick(target, setTarget)}
            </div>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Btn onClick={run} disabled={busy || source === target}>
              <Languages size={13} /> {busy ? t('tx.running') : t('tx.run')}
            </Btn>
            <span dir="ltr" className="text-[10px] text-neutral-500">
              {captions.length} {t('cap.lines')}
            </span>
          </div>
          <div className="mt-1 text-[10px] leading-snug text-neutral-500">{t('tx.note')}</div>
        </>
      )}

      {note && (
        <div className={`mt-2 rounded border p-2 text-[11px] leading-snug ${note.kind === 'ok' ? 'border-accent/50 bg-accent/10 text-accent' : 'border-orange-700/70 text-orange-200'}`}>
          {note.text}
        </div>
      )}
    </div>
  )
}
