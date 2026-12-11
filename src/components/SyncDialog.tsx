import React, { useState } from 'react'
import { X, Copy, Check, CloudUpload, CloudDownload, KeyRound } from 'lucide-react'
import { useEditor } from '../store'
import { Btn, Modal, Toggle } from './ui'
import { useT } from '../i18n'
import {
  buildEnvelope,
  formatCode,
  lastSyncAt,
  markSynced,
  newSyncCode,
  normalizeCode,
  pullSlot,
  pushSlot,
  rememberCode,
  savedCode,
  SYNC_LIMITS,
} from '../lib/sync'

export default function SyncDialog({ onClose }: { onClose: () => void }) {
  const t = useT()
  const project = useEditor((s) => s.project)
  const assets = useEditor((s) => s.assets)
  const setProject = useEditor((s) => s.setProject)
  const [code, setCode] = useState<string | null>(savedCode())
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState<'push' | 'pull' | null>(null)
  const [copied, setCopied] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [at, setAt] = useState<number | null>(lastSyncAt())
  const [proxies, setProxies] = useState(true)

  function createCode() {
    const fresh = newSyncCode()
    rememberCode(fresh)
    setCode(fresh)
    setError(null)
  }

  async function copy() {
    if (!code) return
    try {
      await navigator.clipboard.writeText(formatCode(code))
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setError(t('sync.copyFailed'))
    }
  }

  async function push() {
    if (!code) return
    setBusy('push')
    setError(null)
    setNote(null)
    try {
      const built = await buildEnvelope(code, project, assets, {
        proxies,
        onProgress: (done, total) => setNote(t('sync.preparingProxy', { i: done, n: total })),
      })
      const envelope = built.envelope
      const bytes = await pushSlot(code, envelope)
      markSynced()
      setAt(Date.now())
      const skipped = built.meta.mediaSkipped.length
      setNote(
        skipped
          ? t('sync.pushedPartial', {
              mb: (bytes / 1024 / 1024).toFixed(1),
              n: built.meta.mediaIncluded,
              skipped: skipped,
            })
          : t('sync.pushed', { mb: (bytes / 1024 / 1024).toFixed(1), n: built.meta.mediaIncluded }),
      )
    } catch (e: any) {
      setError(t(`sync.err.${e?.message || 'failed'}` as any))
    } finally {
      setBusy(null)
    }
  }

  async function pull() {
    const target = normalizeCode(typed)
    if (!target) {
      setError(t('sync.badCode'))
      return
    }
    setBusy('pull')
    setError(null)
    setNote(null)
    try {
      const pulled = await pullSlot(target)
      setProject(pulled.project, pulled.assets)
      rememberCode(target)
      setCode(target)
      const proxyCount = Object.values(pulled.assets).filter((a) => a.proxy).length
      setNote(
        proxyCount
          ? t('sync.pulledProxy', { name: pulled.meta.name, n: proxyCount })
          : pulled.meta.mediaSkipped.length
            ? t('sync.pulledPartial', { name: pulled.meta.name, skipped: pulled.meta.mediaSkipped.length })
            : t('sync.pulled', { name: pulled.meta.name, n: pulled.meta.mediaIncluded }),
      )
    } catch (e: any) {
      const key = e?.message === 'empty' ? 'sync.err.empty' : 'sync.err.failed'
      setError(t(key as any))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal onClose={busy ? () => {} : onClose} width="max-w-md">
      <div className="flex items-center justify-between border-b border-ink-800 px-4 py-3">
        <div className="text-sm font-semibold text-white">{t('sync.title')}</div>
        <button onClick={onClose} disabled={!!busy} className="text-neutral-500 hover:text-white disabled:opacity-30" aria-label={t('ui.close')}>
          <X size={16} />
        </button>
      </div>

      <div className="space-y-3 px-4 py-3">
        <p className="text-[11px] leading-relaxed text-neutral-400">{t('sync.intro')}</p>

        {!code ? (
          <Btn onClick={createCode} className="!border-accent !bg-accent !text-black">
            <KeyRound size={13} /> {t('sync.create')}
          </Btn>
        ) : (
          <>
            <div className="rounded-lg border border-ink-700 bg-ink-850 p-3">
              <div className="mb-1 text-[10px] uppercase tracking-wide text-neutral-500">{t('sync.code')}</div>
              <div className="flex items-center gap-2">
                <div dir="ltr" className="flex-1 font-mono text-[15px] tracking-widest text-white">
                  {formatCode(code)}
                </div>
                <Btn size="sm" onClick={copy} title={t('sync.copy')}>
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                </Btn>
              </div>
              <div className="mt-1 text-[10px] text-neutral-500">{t('sync.codeHint')}</div>
              {at && (
                <div className="mt-1 text-[10px] text-neutral-500">
                  {t('sync.last')}{' '}
                  <span dir="ltr">
                    {new Date(at).toLocaleDateString()} {new Date(at).toLocaleTimeString()}
                  </span>
                </div>
              )}
            </div>

            <Toggle label={t('sync.proxies')} value={proxies} onChange={setProxies} />
            <p className="text-[10px] leading-relaxed text-neutral-500">{t('sync.proxiesHint')}</p>
            <Btn onClick={push} disabled={!!busy} className="!border-accent !bg-accent !text-black">
              <CloudUpload size={13} /> {busy === 'push' ? t('sync.pushing') : t('sync.push')}
            </Btn>
          </>
        )}

        <div className="rounded-lg border border-ink-800 bg-ink-900 p-3">
          <div className="mb-2 text-[11px] font-semibold text-neutral-300">{t('sync.pullTitle')}</div>
          <div className="flex gap-2">
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="ABCD-EFGH-IJKL-MNOP"
              dir="ltr"
              className="min-w-0 flex-1 rounded border border-ink-700 bg-ink-850 px-2 py-1.5 font-mono text-[12px] uppercase tracking-widest text-neutral-200 outline-none focus:border-accent"
            />
            <Btn size="sm" onClick={pull} disabled={!!busy}>
              <CloudDownload size={13} /> {busy === 'pull' ? t('sync.pulling') : t('sync.pull')}
            </Btn>
          </div>
          <div className="mt-1 text-[10px] text-neutral-500">{t('sync.pullHint')}</div>
        </div>

        <p className="text-[10px] leading-relaxed text-neutral-500">
          {t('sync.limit', { mb: Math.round(SYNC_LIMITS.maxMediaBytes / 1024 / 1024) })}
        </p>

        {note && <div className="rounded border border-accent/40 bg-accent/10 p-2 text-[11px] text-accent">{note}</div>}
        {error && <div className="rounded border border-red-900/60 bg-red-950/40 p-2 text-[11px] text-red-300">{error}</div>}
      </div>

      <div className="flex items-center justify-end border-t border-ink-800 px-4 py-3">
        <Btn onClick={onClose} disabled={!!busy}>{t('ui.close')}</Btn>
      </div>
    </Modal>
  )
}
