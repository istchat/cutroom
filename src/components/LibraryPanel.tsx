import React, { useEffect, useState } from 'react'
import { Cloud, CloudUpload, Copy, Check, RefreshCw, Trash2, FolderOpen, KeyRound } from 'lucide-react'
import { useEditor } from '../store'
import { saveProject } from '../lib/db'
import { formatCode, normalizeCode, newSyncCode } from '../lib/sync'
import {
  fetchLibrary,
  lastLibraryAt,
  libraryCode,
  libraryOn,
  openFromLibrary,
  removeFromLibrary,
  rememberLibraryCode,
  saveToLibrary,
  setLibraryOn,
  type LibraryEntry,
} from '../lib/library'
import { Btn, Toggle } from './ui'
import { useT } from '../i18n'

/**
 * Cloud library panel, inside the projects dialog.
 *
 * Off until he turns it on. With it on, saving here lists the project on every
 * device that holds the same library code, and opening one pulls it down.
 */
export default function LibraryPanel() {
  const t = useT()
  const project = useEditor((s) => s.project)
  const assets = useEditor((s) => s.assets)
  const setProject = useEditor((s) => s.setProject)
  const [on, setOn] = useState(libraryOn())
  const [code, setCode] = useState<string | null>(libraryCode())
  const [typed, setTyped] = useState('')
  const [entries, setEntries] = useState<LibraryEntry[]>([])
  const [busy, setBusy] = useState<'save' | 'open' | 'list' | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null)
  const [pulling, setPulling] = useState<{ id: string; pct: number } | null>(null)
  const [at, setAt] = useState<number | null>(lastLibraryAt())

  useEffect(() => {
    if (on && code) void refresh(code)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, code])

  function toggle(next: boolean) {
    setOn(next)
    setLibraryOn(next)
    setNote(null)
    setError(null)
  }

  function createCode() {
    const fresh = newSyncCode()
    rememberLibraryCode(fresh)
    setCode(fresh)
    setEntries([])
    setNote(t('lib.created'))
    setError(null)
  }

  function useTyped() {
    const clean = normalizeCode(typed)
    if (!clean) {
      setError(t('lib.badCode'))
      return
    }
    rememberLibraryCode(clean)
    setCode(clean)
    setTyped('')
    setError(null)
    setNote(t('lib.joined'))
  }

  async function refresh(use?: string) {
    const c = use || code
    if (!c) return
    setBusy('list')
    setError(null)
    try {
      const doc = await fetchLibrary(c)
      setEntries(doc?.entries || [])
      setAt(lastLibraryAt())
      if (!doc) setNote(t('lib.emptyIndex'))
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setBusy(null)
    }
  }

  async function saveCurrent() {
    if (!code) return
    setBusy('save')
    setError(null)
    setNote(null)
    setProgress({ done: 0, total: 1 })
    try {
      const res = await saveToLibrary(code, project, assets, (done, total) => setProgress({ done, total }))
      setEntries(res.doc.entries)
      setAt(lastLibraryAt())
      setNote(
        res.meta.mediaSkipped.length
          ? t('lib.savedSkipped', { n: res.meta.mediaSkipped.length })
          : t('lib.saved', { name: project.name }),
      )
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setBusy(null)
      setProgress(null)
    }
  }

  async function openEntry(entry: LibraryEntry) {
    setBusy('open')
    setError(null)
    setPulling({ id: entry.id, pct: 0 })
    try {
      const pulled = await openFromLibrary(entry, (loaded, total) =>
        setPulling({ id: entry.id, pct: Math.min(99, Math.round((loaded / Math.max(1, total)) * 100)) }),
      )
      setProject(pulled.project, pulled.assets)
      await saveProject(pulled.project, pulled.assets, null)
      setNote(t('lib.opened', { name: pulled.project.name }))
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setBusy(null)
      setPulling(null)
    }
  }

  async function remove(id: string) {
    if (!code) return
    setConfirmRemove(null)
    setBusy('list')
    try {
      const doc = await removeFromLibrary(code, id)
      setEntries(doc.entries)
      setNote(t('lib.removed'))
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setBusy(null)
    }
  }

  function copyCode() {
    if (!code) return
    navigator.clipboard
      ?.writeText(formatCode(code))
      .then(() => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1500)
      })
      .catch(() => setError(t('sync.copyFailed')))
  }

  const size = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`

  return (
    <div className="mt-3 rounded-lg border border-ink-700 bg-ink-900 p-2" data-testid="library-panel">
      <div className="flex items-center gap-2">
        <Cloud size={13} className="text-neutral-400" />
        <div className="flex-1 text-[12px] font-semibold text-neutral-200">{t('lib.title')}</div>
      </div>
      <div className="mt-1 text-[10px] leading-relaxed text-neutral-500">{t('lib.intro')}</div>
      <div className="mt-2">
        <Toggle label={t('lib.on')} value={on} onChange={toggle} />
      </div>

      {on && (
        <div className="mt-2 space-y-2">
          {!code ? (
            <div className="rounded border border-ink-700 bg-ink-850 p-2">
              <div className="text-[11px] text-neutral-300">{t('lib.noCode')}</div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <Btn size="sm" onClick={createCode}>
                  <KeyRound size={12} /> {t('lib.create')}
                </Btn>
                <input
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder={t('lib.codePlaceholder')}
                  className="min-w-0 flex-1 rounded border border-ink-600 bg-ink-900 px-1.5 py-1 text-[11px] text-white outline-none"
                  dir="ltr"
                />
                <Btn size="sm" onClick={useTyped} disabled={!typed.trim()}>
                  {t('lib.useCode')}
                </Btn>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-1.5 rounded border border-ink-700 bg-ink-850 p-2">
                <span className="text-[10px] text-neutral-500">{t('lib.code')}</span>
                <code className="text-[11px] tracking-wider text-accent-300" dir="ltr" data-testid="library-code">
                  {formatCode(code)}
                </code>
                <button onClick={copyCode} className="rounded p-1 text-neutral-500 hover:text-white" aria-label={t('sync.copy')}>
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                </button>
                <div className="flex-1" />
                <Btn size="sm" onClick={() => refresh()} disabled={busy !== null}>
                  <RefreshCw size={12} /> {t('lib.refresh')}
                </Btn>
                <Btn size="sm" onClick={saveCurrent} disabled={busy !== null}>
                  <CloudUpload size={12} /> {progress ? `${progress.done}/${progress.total}` : t('lib.save')}
                </Btn>
              </div>
              {at && <div className="text-[10px] text-neutral-600">{t('lib.last', { date: new Date(at).toLocaleString() })}</div>}
              {!entries.length && !busy && <div className="py-2 text-center text-[11px] text-neutral-500">{t('lib.emptyList')}</div>}
              <div className="space-y-1.5">
                {entries.map((e) => (
                  <div key={e.id} className="flex items-center gap-2 rounded border border-ink-800 bg-ink-850 p-2" data-testid="library-entry">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] text-neutral-200">{e.name}</div>
                      <div className="text-[10px] text-neutral-500">
                        {t('lib.entry', { n: e.clipCount, size: size(e.bytes), date: new Date(e.updatedAt).toLocaleString() })}
                      </div>
                    </div>
                    <Btn size="sm" onClick={() => openEntry(e)} disabled={busy !== null}>
                      <FolderOpen size={12} />{' '}
                      {pulling?.id === e.id ? t('lib.pulling', { p: pulling.pct }) : t('lib.open')}
                    </Btn>
                    {confirmRemove === e.id ? (
                      <>
                        <Btn size="sm" onClick={() => remove(e.id)} disabled={busy !== null}>
                          {t('pr.deleteYes')}
                        </Btn>
                        <Btn size="sm" onClick={() => setConfirmRemove(null)}>
                          {t('pr.cleanNo')}
                        </Btn>
                      </>
                    ) : (
                      <button
                        className="rounded p-1 text-neutral-500 hover:text-red-400"
                        onClick={() => setConfirmRemove(e.id)}
                        aria-label={t('lib.remove')}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="text-[10px] text-neutral-600">{t('lib.expiry')}</div>
            </>
          )}
          {note && <div className="text-[10px] text-accent-300" data-testid="library-note">{note}</div>}
          {error && <div className="text-[10px] text-red-400" data-testid="library-error">{error}</div>}
        </div>
      )}
    </div>
  )
}
