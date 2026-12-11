import React, { useMemo, useState } from 'react'
import { X, Captions } from 'lucide-react'
import { projectDuration, useEditor } from '../store'
import { Btn, Modal, Slider } from './ui'
import { CAPTION_STYLES, captionStyle, captionTiming, splitScript, type CaptionStyleId } from '../lib/captions'
import { useT, type StringKey } from '../i18n'
import TranslateCaptions from './TranslateCaptions'

const SAMPLE = 'Paste your script here.\nEach line becomes a caption clip you can edit, retime or restyle.'

/** Script to timed caption clips, with a style and a line length, no model involved. */
export default function CaptionsDialog({ onClose }: { onClose: () => void }) {
  const t = useT()
  const project = useEditor((s) => s.project)
  const addCaptions = useEditor((s) => s.addCaptions)
  const setTime = useEditor((s) => s.setTime)
  const [script, setScript] = useState('')
  const [chars, setChars] = useState(30)
  const [styleId, setStyleId] = useState<CaptionStyleId>('bold')

  const lines = useMemo(() => splitScript(script, chars), [script, chars])
  const total = projectDuration(project)
  const timing = useMemo(() => captionTiming(lines.length, 0, total), [lines.length, total])

  function apply() {
    if (!lines.length) return
    const style = captionStyle(styleId)
    const perLine = timing[0]?.duration || 2.5
    addCaptions(lines, style.patch, perLine)
    setTime(0)
    onClose()
  }

  return (
    <Modal onClose={onClose} width="max-w-xl">
      <div className="flex items-center justify-between border-b border-ink-800 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Captions size={15} className="text-accent" /> {t('cap.title')}
        </div>
        <button onClick={onClose} className="text-neutral-500 hover:text-white" aria-label={t('ui.close')}>
          <X size={16} />
        </button>
      </div>

      <div className="max-h-[70vh] overflow-y-auto p-3">
        <TranslateCaptions />
        <textarea
          dir="auto"
          value={script}
          onChange={(e) => setScript(e.target.value)}
          placeholder={t('cap.placeholder')}
          rows={5}
          className="w-full resize-y rounded border border-ink-700 bg-ink-850 p-2 text-[12px] leading-relaxed text-neutral-100 placeholder:text-neutral-500 focus:border-accent focus:outline-none"
        />

        <div className="mt-3 text-[11px] text-neutral-400">{t('cap.style')}</div>
        <div className="mt-1 flex flex-wrap gap-1">
          {CAPTION_STYLES.map((style) => (
            <button
              key={style.id}
              onClick={() => setStyleId(style.id)}
              className={`rounded border px-2 py-1 text-[10px] ${styleId === style.id ? 'border-accent bg-accent/15 text-accent' : 'border-ink-700 bg-ink-800 text-neutral-300'}`}
            >
              {t(`cap.style.${style.id}` as StringKey)}
            </button>
          ))}
        </div>

        <div className="mt-3">
          <Slider label={t('cap.chars')} min={16} max={48} step={1} value={chars} onChange={setChars} />
        </div>

        <div className="mt-2 rounded border border-ink-700 bg-ink-850 p-2">
          <div className="mb-1 flex items-center justify-between text-[10px] text-neutral-500">
            <span>{t('cap.preview')}</span>
            <span dir="ltr">
              {lines.length} {t('cap.lines')} · {(timing[0]?.duration || 0).toFixed(2)}s
            </span>
          </div>
          <div className="max-h-32 overflow-y-auto">
            {lines.length === 0 && <div className="py-2 text-[11px] text-neutral-500">{t('cap.empty')}</div>}
            {lines.slice(0, 40).map((line, i) => (
              <div key={`${i}-${line}`} className="flex items-baseline gap-2 border-b border-ink-800 py-0.5 last:border-0">
                <span dir="ltr" className="w-12 shrink-0 text-[9px] text-neutral-600">
                  {timing[i] ? `${timing[i].start.toFixed(1)}s` : '0.0s'}
                </span>
                <span className="min-w-0 flex-1 truncate text-[11px] text-neutral-200">{line}</span>
              </div>
            ))}
          </div>
        </div>

        {total === 0 && <div className="mt-2 text-[10px] text-neutral-500">{t('cap.noTimeline')}</div>}
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-ink-800 px-4 py-3">
        <Btn size="sm" onClick={onClose}>
          {t('cap.cancel')}
        </Btn>
        <Btn size="sm" onClick={apply} disabled={!lines.length}>
          {t('cap.apply')}
        </Btn>
      </div>
    </Modal>
  )
}
