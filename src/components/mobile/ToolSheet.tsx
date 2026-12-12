import React from 'react'
import { X, Check } from 'lucide-react'

/**
 * The panel a phone tool opens: a sheet from the bottom, with the tool's own
 * tabs across the top when it has them, and a tick that closes it.
 */
export default function ToolSheet({
  title,
  tabs,
  tab,
  onTab,
  onClose,
  children,
  tall = false,
}: {
  title: string
  tabs?: { id: string; label: string }[]
  tab?: string
  onTab?: (id: string) => void
  onClose: () => void
  children: React.ReactNode
  tall?: boolean
}) {
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/50" onPointerDown={onClose} />
      <div className={`relative ${tall ? 'h-[62vh]' : 'h-[48vh]'} w-full overflow-hidden rounded-t-2xl border-t border-ink-700 bg-ink-900 shadow-2xl`}>
        <div className="flex h-11 items-center gap-1 border-b border-ink-800 px-2">
          <button onClick={onClose} className="rounded p-2 text-neutral-300 active:bg-ink-800" aria-label="close">
            <X size={18} />
          </button>
          {tabs && tabs.length > 0 ? (
            <div className="flex min-w-0 flex-1 items-center gap-3 overflow-x-auto px-1">
              {tabs.map((tb) => (
                <button
                  key={tb.id}
                  onClick={() => onTab?.(tb.id)}
                  className={`shrink-0 whitespace-nowrap px-1 py-2 text-[13px] ${
                    tab === tb.id ? 'font-semibold text-white' : 'text-neutral-400'
                  }`}
                >
                  {tb.label}
                  {tab === tb.id && <span className="mt-1 block h-[2px] rounded bg-accent" />}
                </button>
              ))}
            </div>
          ) : (
            <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-neutral-200">{title}</span>
          )}
          <button onClick={onClose} className="rounded p-2 text-accent active:bg-ink-800" aria-label="done">
            <Check size={18} />
          </button>
        </div>
        <div className="h-[calc(100%-2.75rem)] overflow-y-auto overscroll-contain pb-[calc(env(safe-area-inset-bottom)+4.5rem)]">{children}</div>
      </div>
    </div>
  )
}
