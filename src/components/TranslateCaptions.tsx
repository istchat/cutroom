import React, { useMemo, useState } from 'react'
import { Languages } from 'lucide-react'
import { useEditor } from '../store'
import { Btn } from './ui'
import { useT } from '../i18n'
import { translateLines, type TransLang } from '../lib/translate'
import { transcribeAudio } from '../lib/whisper'
import { captionStyle } from '../lib/captions'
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
  const assets = useEditor((s) => s.assets)
  const [source, setSource] = useState<TransLang>('ar')
  const [target, setTarget] = useState<TransLang>('en')
  const [busy, setBusy] = useState(false)
  const [speechBusy, setSpeechBusy] = useState(false)
  const [note, setNote] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const captions = useMemo(
    () =>
      project.clips
        .filter((c) => c.type === 'text' && c.text && !c.text.translated)
        .slice()
        .sort((a, b) => a.start - b.start),
    [project.clips],
  )

  /**
   * The other half of the translator: listen to the sound in the project, write
   * what is said as timed lines, translate those lines, and lay the translation
   * on its own text track. Nothing is invented: the lines are what the speech
   * model heard, and the timings are where it heard them.
   */
  async function runSpeech() {
    if (speechBusy) return
    const source_asset = Object.values(assets)
      .filter((a) => a.kind === 'audio' || a.kind === 'video')
      .sort((a, b) => b.duration - a.duration)[0]
    if (!source_asset) {
      setNote({ kind: 'error', text: t('tx.speechNoSource') })
      return
    }
    setSpeechBusy(true)
    setNote(null)
    try {
      const heard = await transcribeAudio(source_asset.blob, {
        language: source,
        model: '@cf/openai/whisper-large-v3-turbo',
      })
      if (!heard.lines.length) {
        setNote({ kind: 'error', text: t('tx.speechEmpty') })
        return
      }
      const res = await translateLines(
        heard.lines.map((l) => l.text),
        source,
        target,
      )
      const items = heard.lines.map((l, i) => ({
        text: res.lines[i] || l.text,
        start: l.start,
        end: l.end,
      }))
      const trackId = addTrack('text')
      addTimedCaptions(items, { ...captionStyle('bold'), translated: true }, trackId)
      setNote({ kind: 'ok', text: t('tx.speechDone', { n: items.length }) })
      onDone?.()
    } catch (e) {
      setNote({ kind: 'error', text: t('tx.speechFailed', { msg: String((e as Error)?.message || e) }) })
    } finally {
      setSpeechBusy(false)
    }
  }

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

      {/* the translator does the other half too: hear the speech, then translate it */}
      <div className="mt-3 border-t border-ink-700 pt-2">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="text-[11px] text-neutral-400">{t('tx.from')}</div>
            {pick(source, setSource)}
          </div>
          <div>
            <div className="text-[11px] text-neutral-400">{t('tx.to')}</div>
            {pick(target, setTarget)}
          </div>
        </div>
        <div className="mt-2">
          <Btn onClick={runSpeech} disabled={speechBusy || source === target}>
            <Languages size={13} /> {speechBusy ? t('tx.speechRunning') : t('tx.speechRun')}
          </Btn>
        </div>
        <div className="mt-1 text-[10px] leading-snug text-neutral-500">{t('tx.speechNote')}</div>
      </div>

      {note && (
        <div className={`mt-2 rounded border p-2 text-[11px] leading-snug ${note.kind === 'ok' ? 'border-accent/50 bg-accent/10 text-accent' : 'border-orange-700/70 text-orange-200'}`}>
          {note.text}
        </div>
      )}
    </div>
  )
}
