import React, { useEffect, useRef, useState } from 'react'
import { Mic, Square, X, Trash2, Play, Pause, AlertTriangle } from 'lucide-react'
import { useEditor } from '../store'
import { Btn, Modal } from './ui'
import { formatTime, probeFile, decodeAudio } from '../lib/media'
import { VoiceRecorder, takeProblem, type Take } from '../lib/voiceover'
import { useT, format } from '../i18n'

type Phase = 'opening' | 'ready' | 'recording' | 'review' | 'saving'

/** Records a voice-over take and puts it on the audio track, where it can be seen and heard. */
export default function VoiceOverDialog({ onClose, onAdded }: { onClose: () => void; onAdded: (start: number) => void }) {
  const t = useT()
  const addAssets = useEditor((s) => s.addAssets)
  const addClipFromAsset = useEditor((s) => s.addClipFromAsset)
  const updateTrack = useEditor((s) => s.updateTrack)
  const updateClip = useEditor((s) => s.updateClip)
  const setTime = useEditor((s) => s.setTime)
  const rec = useRef<VoiceRecorder | null>(null)
  const [phase, setPhase] = useState<Phase>('opening')
  const [error, setError] = useState<string | null>(null)
  const [take, setTake] = useState<Take | null>(null)
  const [level, setLevel] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [url, setUrl] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  const [slow, setSlow] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  // open the microphone as soon as the dialog appears so a refusal shows up here, not after a take
  useEffect(() => {
    const r = new VoiceRecorder()
    rec.current = r
    let live = true
    const slowTimer = window.setTimeout(() => { if (live) setSlow(true) }, 9000)
    r.open()
      .then(() => {
        window.clearTimeout(slowTimer)
        if (live) setPhase('ready')
      })
      .catch((e: any) => {
        window.clearTimeout(slowTimer)
        if (!live) return
        setError(e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? t('vo.denied') : t('vo.unsupported'))
        setPhase('ready')
      })
    return () => {
      live = false
      window.clearTimeout(slowTimer)
      r.close()
    }
  }, [])

  // meter while recording
  useEffect(() => {
    if (phase !== 'recording') return
    let raf = 0
    const loop = () => {
      const r = rec.current
      if (r) {
        setLevel(r.level())
        setElapsed((performance.now() - startedAt.current) / 1000)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [phase])

  const startedAt = useRef(0)

  function startTake() {
    const r = rec.current
    if (!r) return
    setError(null)
    setTake(null)
    setPlaying(false)
    try {
      r.start()
      startedAt.current = performance.now()
      setElapsed(0)
      setPhase('recording')
    } catch {
      setError(t('vo.unsupported'))
    }
  }

  async function stopTake() {
    const r = rec.current
    if (!r) return
    try {
      const got = await r.stop()
      setTake(got)
      setPhase('review')
      if (url) URL.revokeObjectURL(url)
      setUrl(URL.createObjectURL(got.blob))
      void drawPeaks(got.blob)
    } catch {
      setPhase('ready')
    }
  }

  async function drawPeaks(blob: Blob) {
    const buf = await decodeAudio(blob)
    const c = canvasRef.current
    if (!c || !buf) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = c.clientWidth * dpr
    c.height = c.clientHeight * dpr
    const ctx = c.getContext('2d')
    if (!ctx) return
    const data = buf.getChannelData(0)
    const bars = Math.max(20, Math.floor(c.width / (3 * dpr)))
    const step = Math.max(1, Math.floor(data.length / bars))
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.fillStyle = '#f97316'
    for (let i = 0; i < bars; i++) {
      let peak = 0
      for (let j = 0; j < step; j += 4) peak = Math.max(peak, Math.abs(data[i * step + j] || 0))
      const h = Math.max(2 * dpr, peak * c.height)
      ctx.fillRect(i * 3 * dpr, (c.height - h) / 2, 2 * dpr, h)
    }
  }

  const problem = takeProblem(take)

  async function addToTimeline() {
    if (!take || problem === 'empty') return
    setPhase('saving')
    setError(null)
    try {
      const ext = take.mime.includes('mp4') ? 'm4a' : take.mime.includes('ogg') ? 'ogg' : 'webm'
      const file = new File([take.blob], `voiceover-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.${ext}`, {
        type: take.blob.type || 'audio/webm',
      })
      const asset = await probeFile(file)
      if (!asset.duration || asset.duration < 0.15) {
        setError(t('vo.unreadable'))
        setPhase('review')
        return
      }
      addAssets([asset])
      const track = useEditor.getState().project.tracks.find((x) => x.kind === 'audio')
      // a muted audio track is the classic silent failure: the take is there and nothing plays
      if (track?.muted) updateTrack(track.id, { muted: false })
      const id = addClipFromAsset(asset.id, track?.id, useEditor.getState().time)
      const clip = id ? useEditor.getState().project.clips.find((c) => c.id === id) : null
      if (!clip) {
        setError(t('vo.failed'))
        setPhase('review')
        return
      }
      updateClip(clip.id, { voice: true, duck: 0 })
      setTime(clip.start)
      onAdded(clip.start)
      onClose()
    } catch (e: any) {
      setError(format('vo.failedMsg', { msg: e?.message || 'unknown error' }))
      setPhase('review')
    }
  }

  function discard() {
    if (url) URL.revokeObjectURL(url)
    setUrl(null)
    setTake(null)
    setPlaying(false)
    setError(null)
    setPhase('ready')
  }

  const bars = 24
  const live = Math.min(1, level * 8)

  return (
    <Modal onClose={onClose} width="max-w-md">
      <div className="flex items-center justify-between border-b border-ink-800 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Mic size={15} className="text-accent" /> {t('vo.title')}
        </div>
        <button onClick={onClose} className="text-neutral-500 hover:text-white" aria-label={t('vo.close')}>
          <X size={16} />
        </button>
      </div>

      <div className="p-4">
        <div className="text-[11px] leading-relaxed text-neutral-400">{t('vo.hint')}</div>
        {phase === 'opening' && slow && (
          <div className="mt-2 rounded border border-amber-900/60 bg-amber-950/30 px-2 py-1 text-[10px] leading-relaxed text-amber-300">
            {t('vo.waitingLong')}
          </div>
        )}

        <div className="mt-4 flex h-16 items-center justify-center gap-[3px] rounded border border-ink-800 bg-ink-950 px-3">
          {Array.from({ length: bars }).map((_, i) => {
            const on = phase === 'recording' ? live * bars > i : false
            return (
              <div
                key={i}
                className={`w-full rounded-sm transition-[height] duration-75 ${on ? 'bg-accent' : 'bg-ink-750'}`}
                style={{ height: `${on ? 10 + ((i * 37) % 60) : 6}%` }}
              />
            )
          })}
        </div>

        <div className="mt-2 flex items-center justify-between text-[11px] text-neutral-400" dir="ltr">
          <span className="font-mono">{formatTime(phase === 'review' && take ? take.seconds : elapsed)}</span>
          <span>
            {phase === 'opening' && t('vo.opening')}
            {phase === 'ready' && t('vo.ready')}
            {phase === 'recording' && t('vo.recording')}
            {phase === 'review' && take && `${Math.round(take.blob.size / 1024)} KB`}
            {phase === 'saving' && t('vo.saving')}
          </span>
        </div>

        {phase === 'review' && take && (
          <div className="mt-3 rounded border border-ink-800 bg-ink-850 p-2">
            <canvas ref={canvasRef} className="h-12 w-full" />
            <div className="mt-1 flex items-center gap-1">
              <Btn size="sm" onClick={() => {
                const a = audioRef.current
                if (!a) return
                if (playing) { a.pause(); setPlaying(false) } else { void a.play(); setPlaying(true) }
              }}>
                {playing ? <Pause size={12} /> : <Play size={12} />} {t('vo.listen')}
              </Btn>
              <Btn size="sm" onClick={discard}>
                <Trash2 size={12} /> {t('vo.retake')}
              </Btn>
              <div className="flex-1" />
              <Btn size="sm" onClick={addToTimeline} disabled={problem === 'empty'}>
                {t('vo.add')}
              </Btn>
            </div>
            {url && <audio ref={audioRef} src={url} onEnded={() => setPlaying(false)} className="hidden" />}
            {problem && problem !== 'empty' && (
              <div className="mt-1 flex items-start gap-1 text-[10px] text-amber-400">
                <AlertTriangle size={11} className="mt-[1px] shrink-0" /> {t(problem === 'silent' ? 'vo.silent' : 'vo.short')}
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="mt-3 flex items-start gap-1 rounded border border-red-900/60 bg-red-950/40 p-2 text-[10px] text-red-300">
            <AlertTriangle size={11} className="mt-[1px] shrink-0" /> {error}
          </div>
        )}

        <div className="mt-4 flex items-center gap-2">
          {phase === 'recording' ? (
            <Btn className="flex-1" onClick={stopTake}>
              <Square size={13} /> {t('vo.stop')}
            </Btn>
          ) : (
            <Btn className="flex-1" onClick={startTake} disabled={phase === 'opening' || phase === 'saving'}>
              <Mic size={13} /> {take ? t('vo.again') : t('vo.start')}
            </Btn>
          )}
          <Btn onClick={onClose}>{t('vo.close')}</Btn>
        </div>
      </div>
    </Modal>
  )
}
