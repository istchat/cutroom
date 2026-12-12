import React from 'react'
import { ChevronLeft } from 'lucide-react'
import { toolsForRow, type ToolRow } from './tools'
import { useT } from '../../i18n'

/**
 * The scrolling tool row at the bottom of the phone editor. The contents follow
 * the context (nothing selected, a clip selected, a tool row opened), and the
 * chevron walks back one level instead of stacking more bars on screen.
 */
export default function ToolDock({
  row,
  active,
  onPick,
  onBack,
  canBack,
}: {
  row: ToolRow
  active: string | null
  onPick: (id: string) => void
  onBack: () => void
  canBack: boolean
}) {
  const t = useT()
  const tools = toolsForRow(row).filter((tool) => tool.status === 'ready')
  if (!tools.length) return null
  return (
    <div className="flex h-[62px] shrink-0 items-stretch border-t border-ink-800 bg-ink-900 pb-[env(safe-area-inset-bottom)]">
      {canBack && (
        <button
          onClick={onBack}
          className="flex w-11 shrink-0 items-center justify-center border-e border-ink-800 text-neutral-300 active:bg-ink-800"
          aria-label={t('mt.back')}
        >
          <ChevronLeft size={20} className="rtl:scale-x-[-1]" />
        </button>
      )}
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tools.map((tool) => {
          const Icon = tool.icon
          const isActive = active === tool.id
          return (
            <button
              key={tool.id}
              onClick={() => onPick(tool.id)}
              aria-label={t(tool.labelKey as any)}
              className="flex w-[62px] shrink-0 flex-col items-center justify-center gap-1 rounded-lg py-1 active:bg-ink-800"
            >
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full ${
                  isActive ? 'bg-accent text-black' : 'bg-ink-800 text-neutral-200'
                }`}
              >
                <Icon size={16} />
              </span>
              <span className={`w-full truncate text-center text-[9.5px] leading-tight ${isActive ? 'text-accent' : 'text-neutral-400'}`}>
                {t(tool.labelKey as any)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
