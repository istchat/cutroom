import React, { useMemo, useState } from 'react'
import { X, Sparkles, AlertTriangle, Wand2 } from 'lucide-react'
import { useEditor } from '../store'
import { Btn, Modal } from './ui'
import { formatTime } from '../lib/media'
import { frameSize } from '../types'
import { captionStyle, CAPTION_STYLES, type CaptionStyleId } from '../lib/captions'
import { alignAyahs, fetchRange } from '../lib/quran'
import { transcribeAudio, type CaptionLine, type WhisperModel } from '../lib/whisper'
import { useT } from '../i18n'

const PER_MINUTE_USD = 0.0005

const PROVIDER_NAMES: Record<string, string> = {
  groq: 'Groq',
  deepgram: 'Deepgram',
  'workers-ai': 'Cloudflare Workers AI',
}

function providerName(id: string): string {
  return PROVIDER_NAMES[id] || id
}
/** 10,000 free Neurons a day at 46.63 Neurons per audio minute on large-v3-turbo */
const FREE_MINUTES_PER_DAY = 214

type Phase = 'setup' | 'running' | 'review'

/** Speech to captions through Workers AI. Runs only when the button is pressed. */
export default function AutoCaptionsDialog({ onClose }: { onClose: () => void }) {
  const t = useT()
  const assets = useEditor((s) => s.assets)
  const selectedId = useEditor((s) => s.selectedId)
  const clips = useEditor((s) => s.project.clips)
  const project = useEditor((s) => s.project)
  const addTimedCaptions = useEditor((s) => s.addTimedCaptions)
  const updateText = useEditor((s) => s.updateText)

  const candidates = useMemo(
    () =>
      Object.values(assets)
        .filter((a) => a.kind === 'audio' || a.kind === 'video')
        .sort((a, b) => b.duration - a.duration),
    [assets],
  )
  // only audio and video can be transcribed: a selected photo must not become the source
  const selectedAsset = clips.find((c) => c.id === selectedId)?.assetId
  const selectedAssetId = candidates.some((a) => a.id === selectedAsset) ? selectedAsset : undefined
  const [assetId, setAssetId] = useState<string>(selectedAssetId || candidates[0]?.id || '')
  const [language, setLanguage] = useState('auto')
  const [model, setModel] = useState<WhisperModel>('@cf/openai/whisper-large-v3-turbo')
  const [phase, setPhase] = useState<Phase>('setup')
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [error, setError] = useState<string | null>(null)
  const [lines, setLines] = useState<CaptionLine[]>([])
  const [style, setStyle] = useState<CaptionStyleId>('bold')
  const [joinGaps, setJoinGaps] = useState(false)
  const [numbered, setNumbered] = useState(false)
  const [quranMode, setQuranMode] = useState(false)
  const [surah, setSurah] = useState(1)
  const [firstAyah, setFirstAyah] = useState(1)
  const [lastAyah, setLastAyah] = useState(3)
  const [badges, setBadges] = useState<string[]>([])
  const [spent, setSpent] = useState<{ seconds: number; ms: number; provider: string } | null>(null)

  const asset = assets[assetId]
  const minutes = asset ? Math.max(0.01, Math.round((asset.duration / 60) * 100) / 100) : 0
  const usd = Math.round(minutes * PER_MINUTE_USD * 10000) / 10000
  const overFree = minutes > FREE_MINUTES_PER_DAY

  async function run() {
    if (!asset) return
    setPhase('running')
    setError(null)
    setLines([])
    try {
      const out = await transcribeAudio(asset.blob, {
        language,
        model,
        onProgress: (done, total) => setProgress({ done, total }),
      })
      setBadges([])
      if (quranMode) {
        // the file supplies the words, the transcription supplies the clock
        const ayahs = await fetchRange(surah, firstAyah, lastAyah)
        const placed = alignAyahs(ayahs, out.lines)
        setLines(placed)
        setBadges(ayahs.map((a) => String(a.id)))
        setSpent({ seconds: out.seconds, ms: out.ms, provider: out.provider })
        setPhase('review')
        if (!placed.length) setError(t('auto.noSpeech'))
        return
      }
      setLines(out.lines)
      setSpent({ seconds: out.seconds, ms: out.ms, provider: out.provider })
      setPhase('review')
      if (!out.lines.length) setError(t('auto.empty'))
    } catch (e: any) {
      setError(e?.message || t('auto.failed'))
      setPhase('setup')
    }
  }

  function apply() {
    if (!lines.length) return
    const picked = captionStyle(style)
    const frame = frameSize(project)
    // the ayah style sizes itself off the frame width so a 9:16 reel is not set in landscape type
    const sized = picked.fontScale ? { ...picked.patch, fontSize: Math.round(frame.w * picked.fontScale) } : picked.patch
    const timed = lines.map((line, i) => ({
      ...line,
      // joining turns the pause between phrases into held caption, so playback reads as one piece
      end: joinGaps && i < lines.length - 1 ? Math.max(line.end, lines[i + 1].start) : line.end,
    }))
    const ids = addTimedCaptions(
      timed,
      sized,
      undefined,
      // transform y is in frame pixels, so a style that names a fraction converts here
      picked.y !== undefined ? { y: Math.round(picked.y * frame.h) } : undefined,
    )
    if (numbered) {
      ids.forEach((id, i) => updateText(id, { badge: badges[i] || String(i + 1) }))
    }
    onClose()
  }

  return (
    <Modal onClose={onClose} width="max-w-lg">
      <div className="flex items-center justify-between border-b border-ink-800 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Wand2 size={15} className="text-accent" /> {t('auto.title')}
        </div>
        <button onClick={onClose} className="text-neutral-500 hover:text-white" aria-label={t('vo.close')}>
          <X size={16} />
        </button>
      </div>

      <div className="max-h-[70vh] overflow-y-auto p-4">
        <p className="text-[11px] leading-relaxed text-neutral-400">{t('auto.hint')}</p>

        {phase === 'setup' && (
          <>
            <label className="mt-3 flex items-center gap-2 text-[11px] text-neutral-300">
              <input type="checkbox" checked={quranMode} onChange={(e) => setQuranMode(e.target.checked)} data-testid="auto-quran" />
              {t('auto.quran')}
            </label>
            {quranMode && (
              <div className="mt-2 grid grid-cols-3 gap-2">
                <label className="text-[10px] text-neutral-500">
                  {t('auto.surah')}
                  <input
                    type="number"
                    min={1}
                    max={114}
                    value={surah}
                    onChange={(e) => setSurah(Math.max(1, Math.min(114, Number(e.target.value) || 1)))}
                    className="mt-1 w-full rounded border border-ink-700 bg-ink-850 px-2 py-1 text-[11px] text-neutral-100"
                    data-testid="auto-surah"
                  />
                </label>
                <label className="text-[10px] text-neutral-500">
                  {t('auto.from')}
                  <input
                    type="number"
                    min={1}
                    value={firstAyah}
                    onChange={(e) => setFirstAyah(Math.max(1, Number(e.target.value) || 1))}
                    className="mt-1 w-full rounded border border-ink-700 bg-ink-850 px-2 py-1 text-[11px] text-neutral-100"
                    data-testid="auto-from"
                  />
                </label>
                <label className="text-[10px] text-neutral-500">
                  {t('auto.to')}
                  <input
                    type="number"
                    min={1}
                    value={lastAyah}
                    onChange={(e) => setLastAyah(Math.max(1, Number(e.target.value) || 1))}
                    className="mt-1 w-full rounded border border-ink-700 bg-ink-850 px-2 py-1 text-[11px] text-neutral-100"
                    data-testid="auto-to"
                  />
                </label>
              </div>
            )}
            <div className="mt-3 text-[11px] text-neutral-400">{t('auto.source')}</div>
            <select
              value={assetId}
              onChange={(e) => setAssetId(e.target.value)}
              className="mt-1 w-full rounded border border-ink-700 bg-ink-850 px-2 py-1.5 text-[12px] text-neutral-100"
            >
              {!candidates.length && <option value="">{t('auto.noMedia')}</option>}
              {candidates.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {formatTime(a.duration, false)}
                </option>
              ))}
            </select>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div>
                <div className="text-[11px] text-neutral-400">{t('auto.language')}</div>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="mt-1 w-full rounded border border-ink-700 bg-ink-850 px-2 py-1.5 text-[12px] text-neutral-100"
                >
                  <option value="auto">{t('auto.langAuto')}</option>
                  <option value="ar">العربية</option>
                  <option value="en">English</option>
                </select>
              </div>
              <div>
                <div className="text-[11px] text-neutral-400">{t('auto.model')}</div>
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value as WhisperModel)}
                  className="mt-1 w-full rounded border border-ink-700 bg-ink-850 px-2 py-1.5 text-[12px] text-neutral-100"
                >
                  <option value="@cf/openai/whisper-large-v3-turbo">{t('auto.modelTurbo')}</option>
                </select>
                <div className="mt-1 text-[11px] leading-snug text-neutral-500">{t('auto.modelNote')}</div>
              </div>
            </div>

            <div className="mt-3 rounded border border-ink-800 bg-ink-850 p-2 text-[11px] text-neutral-300">
              <div className="flex items-center justify-between" dir="ltr">
                <span>{t('auto.estimate')}</span>
                <span className="font-mono">{minutes.toFixed(2)} min · ${usd.toFixed(4)}</span>
              </div>
              <div className="mt-1 text-[10px] leading-relaxed text-neutral-500">{t('auto.freeNote', { m: FREE_MINUTES_PER_DAY })}</div>
            </div>

            {overFree && (
              <div className="mt-2 flex items-start gap-1 rounded border border-amber-900/60 bg-amber-950/30 p-2 text-[10px] text-amber-300">
                <AlertTriangle size={11} className="mt-[1px] shrink-0" /> {t('auto.overFree', { m: FREE_MINUTES_PER_DAY })}
              </div>
            )}
          </>
        )}

        {phase === 'running' && (
          <div className="mt-4">
            <div className="h-1.5 w-full overflow-hidden rounded bg-ink-750">
              <div
                className="h-full bg-accent transition-all"
                style={{ width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 4}%` }}
              />
            </div>
            <div className="mt-2 text-[11px] text-neutral-400" dir="ltr">
              {t('auto.progress', { d: progress.done, t: progress.total })}
            </div>
          </div>
        )}

        {phase === 'review' && (
          <>
            <div className="mt-3 flex items-center gap-2 text-[11px] text-neutral-400" dir="ltr">
              <Sparkles size={12} className="text-accent" />
              {lines.length} {t('auto.lines')}
              {spent?.provider && <span className="text-neutral-500">· {t('auto.by', { p: providerName(spent.provider) })}</span>}
              {spent && <span className="ml-auto font-mono text-[10px]">{spent.seconds.toFixed(1)}s audio · {(spent.ms / 1000).toFixed(1)}s</span>}
            </div>
            <div className="mt-3 space-y-1.5">
              <div className="text-[10px] text-neutral-500">{t('auto.style')}</div>
              <div className="flex flex-wrap gap-1.5">
                {CAPTION_STYLES.map((st) => (
                  <button
                    key={st.id}
                    onClick={() => setStyle(st.id)}
                    data-testid={`auto-style-${st.id}`}
                    className={`rounded border px-2 py-1 text-[10px] ${style === st.id ? 'border-accent bg-accent/15 text-accent-300' : 'border-ink-700 bg-ink-800 text-neutral-300'}`}
                  >
                    {t(('auto.st.' + st.id) as any)}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-[10px] text-neutral-400">
                <input type="checkbox" checked={joinGaps} onChange={(e) => setJoinGaps(e.target.checked)} data-testid="auto-join" />
                {t('auto.join')}
              </label>
              <label className="flex items-center gap-2 text-[10px] text-neutral-400">
                <input type="checkbox" checked={numbered} onChange={(e) => setNumbered(e.target.checked)} data-testid="auto-number" />
                {t('auto.number')}
              </label>
            </div>
            <div className="mt-2 max-h-56 space-y-1 overflow-y-auto">
              {lines.map((line, i) => (
                <div key={i} className="rounded bg-ink-850 px-2 py-1 text-[11px] text-neutral-200">
                  <span className="mr-2 font-mono text-[9px] text-neutral-500" dir="ltr">
                    {formatTime(line.start, false)}
                  </span>
                  <span dir="auto">{line.text}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {error && (
          <div className="mt-3 flex items-start gap-1 rounded border border-red-900/60 bg-red-950/40 p-2 text-[10px] text-red-300">
            <AlertTriangle size={11} className="mt-[1px] shrink-0" /> {error}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-ink-800 p-3">
        {phase === 'review' ? (
          <>
            <Btn className="flex-1" active onClick={apply} disabled={!lines.length}>
              {t('auto.add', { n: lines.length })}
            </Btn>
            <Btn onClick={() => setPhase('setup')}>{t('auto.again')}</Btn>
          </>
        ) : (
          <Btn className="flex-1" active onClick={run} disabled={!asset || phase === 'running'}>
            {phase === 'running' ? t('auto.running') : t('auto.start')}
          </Btn>
        )}
        <Btn onClick={onClose}>{t('vo.close')}</Btn>
      </div>
    </Modal>
  )
}
