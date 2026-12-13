import React, { useMemo, useRef, useState } from 'react'
import { Download, X, AlertTriangle, CheckCircle2, Share2 } from 'lucide-react'
import { useEditor, projectDuration } from '../store'
import { frameSize } from '../types'
import { exportVideo, webCodecsAvailable, type ExportNote, type ProgressMessage } from '../lib/export'
import { exportAudio } from '../lib/wavExport'
import { exportGif, DEFAULT_GIF } from '../lib/gifExport'
import { Btn, Modal, Row, Select, Slider, Toggle } from './ui'
import { useT } from '../i18n'

/** a 4 s phone clip is tens of KB, and "0.0 MB" reads like a broken export */
export function fmtSize(bytes: number) {
  if (bytes < 1024 * 100) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** iOS Safari ignores download= on blob URLs, so hand the file to the share
    sheet when the browser says it can take files; the anchor stays as fallback.
    The label names the share sheet, not a save target: what iOS then offers
    (Save to Photos, Save to Files, AirDrop) is the system's choice, not ours. */
export function canShareFile(blob: Blob, name: string) {
  try {
    const f = new File([blob], name, { type: blob.type || 'video/mp4' })
    return typeof navigator !== 'undefined' && !!(navigator as any).canShare?.({ files: [f] })
  } catch {
    return false
  }
}

function even(n: number) {
  return Math.max(2, Math.round(n / 2) * 2)
}

export default function ExportDialog({ onClose }: { onClose: () => void }) {
  const t = useT()
  const project = useEditor((s) => s.project)
  const assets = useEditor((s) => s.assets)
  const base = frameSize(project)
  // the phone's Video quality tool writes these onto the project, so the dialog
  // opens with the choice already made instead of asking twice
  const preset = project.exportQuality
  // last used settings, so the second export of a session does not start from defaults
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem('cutroom.export') || 'null') as
        | { quality: '2160' | '1080' | '720' | '480' | 'source'; fps: string; audio: boolean; bitrate: number }
        | null
    } catch {
      return null
    }
  })()
  const [quality, setQuality] = useState<'2160' | '1080' | '720' | '480' | 'source'>(preset?.quality ?? saved?.quality ?? '1080')
  const [fps, setFps] = useState(String(preset?.fps ?? saved?.fps ?? project.fps))
  const [audio, setAudio] = useState(saved?.audio ?? true)
  const [audioOnly, setAudioOnly] = useState(false)
  const [gif, setGif] = useState(false)
  const [bitrateMbps, setBitrateMbps] = useState(preset?.bitrate ?? saved?.bitrate ?? 12)
  const [progress, setProgress] = useState(0)
  const [message, setMessage] = useState<ProgressMessage | null>(null)
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<{ url: string; blob: Blob; size: number; ext: string; w: number; h: number; backend: string; note?: ExportNote } | null>(null)
  React.useEffect(() => {
    try {
      localStorage.setItem('cutroom.export', JSON.stringify({ quality, fps, audio, bitrate: bitrateMbps }))
    } catch {
      /* private mode: the dialog just starts from defaults next time */
    }
  }, [quality, fps, audio, bitrateMbps])
  const [error, setError] = useState<string | null>(null)
  const [shareFailed, setShareFailed] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const dur = projectDuration(project)
  const shareName = `${project.name.replace(/[^\w\-]+/g, '-') || 'cutroom'}.${result?.ext || 'mp4'}`
  const shareable = !!result && canShareFile(result.blob, shareName)

  const dims = useMemo(() => {
    const long = Math.max(base.w, base.h)
    const short = Math.min(base.w, base.h)
    if (quality === 'source') return { width: even(base.w), height: even(base.h) }
    const targetLong =
      quality === '2160' ? 3840 : quality === '1080' ? 1920 : quality === '720' ? 1280 : 854
    const scale = targetLong / long
    return { width: even(base.w * scale), height: even(base.h * scale) }
  }, [base, quality])

  // rough file size from the bitrate the user picked: video plus 128 kbps of audio
  const estimateMb = useMemo(() => {
    // GIF has no bitrate to estimate from, and an audio-only export has no video stream
    if (gif) return null
    const audioMbps = audio && !audioOnly ? 0.128 : 0
    const videoMbps = audioOnly ? 0 : bitrateMbps
    const total = (videoMbps + audioMbps) * dur
    return Math.max(1, Math.round(total / 8))
  }, [bitrateMbps, dur, audio, gif, audioOnly])
  // what the size is usually worth spending on a bitrate: below this the picture softens
  const recommendedMbps = quality === '2160' ? 35 : quality === '1080' ? 12 : quality === '720' ? 6 : quality === '480' ? 3 : 0
  const lowBitrate = !gif && !audioOnly && recommendedMbps > 0 && bitrateMbps < recommendedMbps
  // what the media itself is made of: a 1080p canvas holding 180p pictures is
  // already being stretched before the export size is even chosen
  const sourceDims = useMemo(() => {
    let w = 0
    let h = 0
    for (const c of project.clips) {
      const a = c.assetId ? assets[c.assetId] : undefined
      if (a?.width && a.width > w) {
        w = a.width
        h = a.height
      }
    }
    return w ? { w, h } : null
  }, [project.clips, assets])
  // stretching the picture softens it, so say so against the media, not the canvas
  const upscaling = quality !== 'source' && !audioOnly && !gif && !!sourceDims && dims.width > sourceDims.w + 1

  async function start() {
    setError(null)
    setResult(null)
    setRunning(true)
    setProgress(0)
    const controller = new AbortController()
    abortRef.current = controller
    try {
      const res = gif
        ? await (async () => {
            const out = await exportGif(project, assets, { ...DEFAULT_GIF, fps: parseInt(fps) >= 24 ? 15 : DEFAULT_GIF.fps }, (f) => setProgress(f))
            setMessage({ key: 'ex.progGif', vars: { n: out.frames, w: out.width, h: out.height } })
            return { blob: out.blob, ext: 'gif', backend: 'gif', note: { key: 'ex.noteFrames', vars: { n: out.frames } } }
          })()
        : audioOnly
        ? await exportAudio({ project, assets })
        : await exportVideo({
        project,
        assets,
        settings: { width: dims.width, height: dims.height, fps: parseInt(fps), bitrate: bitrateMbps * 1_000_000, audio },
        onProgress: (p, m) => {
          setProgress(p)
          setMessage(m)
        },
        signal: controller.signal,
      })
      const url = URL.createObjectURL(res.blob)
      const w = gif || audioOnly ? 0 : dims.width
      const h = gif || audioOnly ? 0 : dims.height
      setResult({ url, blob: res.blob, size: res.blob.size, ext: res.ext, w, h, backend: res.backend, note: res.note })
    } catch (e: any) {
      if (e?.name === 'AbortError') setMessage({ key: 'ex.cancelled' })
      else if (e?.message === 'no-audio-encoder') setError(t('ex.errNoAudio'))
      else setError(e?.message || t('ex.failed'))
    } finally {
      setRunning(false)
    }
  }

  return (
    <Modal onClose={running ? () => {} : onClose} width="max-w-xl">
      <div className="flex items-center justify-between border-b border-ink-800 px-4 py-3">
        <div>
          <div className="text-sm font-semibold text-white">{t('ex.title')}</div>
          <div dir="ltr" className="text-[11px] text-neutral-500">
            {dims.width}×{dims.height} · {fps} fps · {dur.toFixed(1)}s
            {estimateMb !== null && ` · ~${estimateMb} MB`}
          </div>
        </div>
        <button onClick={onClose} disabled={running} className="text-neutral-500 hover:text-white disabled:opacity-30" aria-label={t('ui.close')}>
          <X size={16} />
        </button>
      </div>

      <div className="px-4 py-3">
        {!result && (
          <>
            <Select
              label={t('ex.quality')}
              value={quality}
              onChange={(v) => setQuality(v as any)}
              options={[
                { value: '2160', label: t('ex.q2160') },
                { value: '1080', label: t('ex.q1080') },
                { value: '720', label: t('ex.q720') },
                { value: '480', label: t('ex.q480') },
                { value: 'source', label: t('ex.sourceOption', { w: base.w, h: base.h }) },
              ]}
            />
            <Select
              label={t('ex.frameRate')}
              value={fps}
              onChange={setFps}
              options={['24', '25', '30', '50', '60'].map((f) => ({ value: f, label: `${f} fps` }))}
            />
            <Slider label={t('ex.bitrate')} min={2} max={80} step={1} value={bitrateMbps} onChange={setBitrateMbps} format={(v) => `${v}M`} />
            {lowBitrate && (
              <div className="mt-1 flex items-center gap-2 text-[10px] leading-snug text-neutral-400">
                <span>{t('ex.lowBitrate', { n: recommendedMbps })}</span>
                <button
                  onClick={() => setBitrateMbps(recommendedMbps)}
                  className="shrink-0 rounded border border-ink-600 px-1.5 py-0.5 text-[10px] text-neutral-200 hover:bg-ink-800"
                >
                  {t('ex.useBitrate', { n: recommendedMbps })}
                </button>
              </div>
            )}
            {upscaling && (
              <p className="mt-1 text-[10px] leading-snug text-amber-400/80">
                {t('ex.upscale', { w: sourceDims!.w, h: sourceDims!.h })}
              </p>
            )}
            {quality === '2160' && (
              <p className="mt-1 text-[10px] leading-snug text-neutral-500">{t('ex.uhdNote')}</p>
            )}
            <div className="mt-1">
              <Toggle label={t('ex.gif')} value={gif} onChange={(v) => { setGif(v); if (v) setAudioOnly(false) }} />
              <Toggle label={t('ex.audioOnly')} value={audioOnly} onChange={(v) => { setAudioOnly(v); if (v) setGif(false) }} />
              {!audioOnly && !gif && <Toggle label={t('ex.includeAudio')} value={audio} onChange={setAudio} />}
            </div>
            <div className="mt-3 rounded-md border border-ink-700 bg-ink-850 p-2 text-[10px] leading-relaxed text-neutral-400">
              {webCodecsAvailable()
                ? t('ex.webcodecsNote')
                : t('ex.recorderNote')}
            </div>
            {error && (
              <div className="mt-2 flex items-start gap-1.5 rounded border border-red-900/60 bg-red-950/40 p-2 text-[11px] text-red-300">
                <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {error}
              </div>
            )}
          </>
        )}

        {(running || progress > 0) && !result && (
          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between text-[11px] text-neutral-400">
              <span>{message ? t(message.key as any, message.vars) : ''}</span>
              <span>{Math.round(progress * 100)}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded bg-ink-800">
              <div className="h-full bg-accent transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
          </div>
        )}

        {result && (
          <div className="rounded-lg border border-ink-700 bg-ink-850 p-3">
            <div className="mb-2 flex items-center gap-2 text-[12px] text-green-400">
              <CheckCircle2 size={14} /> {t('ex.ready')} ·{' '}
              <span dir="ltr">
                {result.w > 0 ? `${result.w}×${result.h} · ` : ''}
                {result.ext.toUpperCase()} · {fmtSize(result.size)}
              </span>
            </div>
            <video src={result.url} controls className="mb-2 max-h-56 w-full rounded bg-black" />
            <div className="flex flex-wrap gap-2">
              <a
                href={result.url}
                download={`${project.name.replace(/[^\w\-]+/g, '-') || 'cutroom'}.${result.ext}`}
                className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-black hover:bg-accent-400"
              >
                <Download size={13} /> {t('ex.download', { ext: result.ext.toUpperCase() })}
              </a>
              {shareable && (
                <button
                  onClick={async () => {
                    const file = new File([result.blob], shareName, { type: result.blob.type || 'video/mp4' })
                    setShareFailed(false)
                    try {
                      await (navigator as any).share?.({ files: [file], title: project.name })
                    } catch (e) {
                      // a dismissed sheet is not a failure; anything else means
                      // the phone could not take the file and the download is the way out
                      if ((e as Error)?.name !== 'AbortError') setShareFailed(true)
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-accent/60 px-3 py-1.5 text-xs font-semibold text-accent hover:bg-accent/10"
                  data-testid="export-share"
                >
                  <Share2 size={13} /> {t('ex.shareTo')}
                </button>
              )}
            </div>
            {shareFailed && <div className="mt-2 text-[10px] text-amber-400" data-testid="export-share-failed">{t('ex.shareFailed')}</div>}
            {result.note && <div className="mt-2 text-[10px] text-neutral-400">{t(result.note.key as any, result.note.vars)}</div>}
          </div>
        )}
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-ink-800 px-4 py-3">
        {running ? (
          <Btn onClick={() => abortRef.current?.abort()}>{t('ex.cancel')}</Btn>
        ) : result ? (
          <Btn onClick={onClose}>{t('ex.close')}</Btn>
        ) : (
          <>
            <Btn onClick={onClose}>{t('ex.cancel')}</Btn>
            <Btn onClick={start} className="!border-accent !bg-accent !text-black hover:!bg-accent-400">
              <Download size={13} /> {t('ex.start')}
            </Btn>
          </>
        )}
      </div>
    </Modal>
  )
}
