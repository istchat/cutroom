/** Microphone recording for voice-over: one take in, one audio asset out. */

export interface Take {
  blob: Blob
  mime: string
  seconds: number
  peak: number
}

const CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']

/** The first container this browser can actually record, or '' to let it choose. */
export function supportedMime(): string {
  const MR: typeof MediaRecorder | undefined = (globalThis as any).MediaRecorder
  if (!MR || typeof MR.isTypeSupported !== 'function') return ''
  for (const m of CANDIDATES) if (MR.isTypeSupported(m)) return m
  return ''
}

export class VoiceRecorder {
  private stream: MediaStream | null = null
  private rec: MediaRecorder | null = null
  private chunks: Blob[] = []
  private ctx: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private samples: Float32Array<ArrayBuffer> | null = null
  private t0 = 0
  peak = 0
  mime = ''

  /** Asks for the microphone and starts the level meter. Throws when it is refused. */
  async open(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('mic-unsupported')
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
    const Ctx: typeof AudioContext | undefined = (window as any).AudioContext || (window as any).webkitAudioContext
    if (Ctx) {
      this.ctx = new Ctx()
      const src = this.ctx.createMediaStreamSource(this.stream)
      this.analyser = this.ctx.createAnalyser()
      this.analyser.fftSize = 1024
      src.connect(this.analyser)
      this.samples = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4))
    }
  }

  start(): void {
    if (!this.stream) throw new Error('mic-closed')
    this.mime = supportedMime()
    this.chunks = []
    this.peak = 0
    this.rec = this.mime ? new MediaRecorder(this.stream, { mimeType: this.mime }) : new MediaRecorder(this.stream)
    this.mime = this.rec.mimeType || this.mime || 'audio/webm'
    this.rec.ondataavailable = (e) => {
      if (e.data && e.data.size) this.chunks.push(e.data)
    }
    this.rec.start(250)
    this.t0 = performance.now()
  }

  /** Current loudness, 0 to about 1. Also keeps the peak for the silent-take check. */
  level(): number {
    if (!this.analyser || !this.samples) return 0
    this.analyser.getFloatTimeDomainData(this.samples)
    let sum = 0
    for (let i = 0; i < this.samples.length; i++) sum += this.samples[i] * this.samples[i]
    const rms = Math.sqrt(sum / this.samples.length)
    if (rms > this.peak) this.peak = rms
    return rms
  }

  async stop(): Promise<Take> {
    const rec = this.rec
    if (!rec) throw new Error('not-recording')
    const seconds = Math.max(0, (performance.now() - this.t0) / 1000)
    await new Promise<void>((resolve) => {
      if (rec.state === 'inactive') return resolve()
      rec.onstop = () => resolve()
      rec.stop()
    })
    this.rec = null
    const blob = new Blob(this.chunks, { type: this.mime.split(';')[0] })
    this.chunks = []
    return { blob, mime: this.mime, seconds, peak: this.peak }
  }

  close(): void {
    try {
      if (this.rec && this.rec.state !== 'inactive') this.rec.stop()
    } catch {
      /* already stopped */
    }
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop())
    if (this.ctx) void this.ctx.close()
    this.rec = null
    this.stream = null
    this.ctx = null
    this.analyser = null
    this.samples = null
  }
}

/** Why a take cannot go on the timeline, or null when it can. */
export function takeProblem(take: Take | null): 'empty' | 'short' | 'silent' | null {
  if (!take || take.blob.size < 512 || take.seconds < 0.15) return 'empty'
  if (take.seconds < 0.4) return 'short'
  if (take.peak < 0.004) return 'silent'
  return null
}
