import React, { useEffect } from 'react'
import { X } from 'lucide-react'

/** Bottom sheet for phones: slides over the editor, closes on backdrop or the grabber. */
export default function Sheet({
  open,
  title,
  onClose,
  children,
  height = 'h-[62vh]',
  closeLabel,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: React.ReactNode
  height?: string
  closeLabel: string
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/60" onPointerDown={onClose} />
      <div className={`relative ${height} w-full overflow-hidden rounded-t-2xl border-t border-ink-700 bg-ink-900 shadow-2xl`}>
        <div className="flex h-11 items-center gap-2 border-b border-ink-800 px-4">
          <button onClick={onClose} className="rounded p-2 text-neutral-400 active:bg-ink-800" aria-label={closeLabel}>
            <X size={18} />
          </button>
          <span className="text-[13px] font-semibold text-neutral-200">{title}</span>
          <span className="ms-auto h-1 w-10 rounded-full bg-ink-600" />
        </div>
        <div className="h-[calc(100%-2.75rem)] overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>
  )
}
