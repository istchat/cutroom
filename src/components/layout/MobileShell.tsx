import React, { useEffect, useRef, useState } from 'react'
import { Film, Type, Sticker, SlidersHorizontal, Download } from 'lucide-react'
import TopBar from '../TopBar'
import Preview from '../Preview'
import Timeline from '../Timeline'
import MediaPanel from '../MediaPanel'
import Inspector from '../Inspector'
import Sheet from './Sheet'
import { useEditor } from '../../store'
import { useT } from '../../i18n'

type SheetKey = 'media' | 'stickers' | 'inspect' | 'project' | null

/** Phone layout: preview and transport on top, a thumb-sized timeline, panels as sheets. */
export default function MobileShell({
  onSave,
  onOpenProjects,
  onExport,
  saving,
  saved,
}: {
  onSave: () => void
  onOpenProjects: () => void
  onExport: () => void
  saving: boolean
  saved: boolean
}) {
  const t = useT()
  const [sheet, setSheet] = useState<SheetKey>(null)
  const addText = useEditor((s) => s.addText)
  const trackCount = useEditor((s) => s.project.tracks.length)
  const clipCount = useEditor((s) => s.project.clips.length)
  const tlRef = useRef<HTMLDivElement>(null)

  /** The timeline hugs its content; it only takes the capped height (and scrolls inside) when the tracks outgrow it. */
  useEffect(() => {
    const wrap = tlRef.current
    if (!wrap) return
    const apply = () => {
      wrap.style.height = 'auto'
      const natural = wrap.scrollHeight
      const max = Math.round(window.innerHeight * 0.46)
      wrap.style.height = `${Math.min(natural, max)}px`
    }
    apply()
    window.addEventListener('resize', apply)
    return () => window.removeEventListener('resize', apply)
  }, [trackCount, clipCount])
  const time = useEditor((s) => s.time)
  const selectedId = useEditor((s) => s.selectedId)

  const tab = (key: SheetKey, icon: React.ReactNode, label: string) => (
    <button
      onClick={() => setSheet(key)}
      className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1 text-[10px] leading-tight text-neutral-400 active:text-accent"
    >
      {icon}
      <span className="w-full truncate text-center">{label}</span>
    </button>
  )

  return (
    <div className="flex h-full flex-col overflow-x-hidden overflow-y-hidden bg-ink-950">
      <TopBar onSave={onSave} onOpenProjects={onOpenProjects} onExport={onExport} saving={saving} saved={saved} compact />
      <div className="min-h-0 flex-1">
        <Preview />
      </div>
      <div ref={tlRef} className="shrink-0 overflow-hidden border-t border-ink-800" dir="ltr">
        <Timeline compact />
      </div>
      <nav className="flex h-14 shrink-0 items-stretch border-t border-ink-800 bg-ink-900 pb-[env(safe-area-inset-bottom)]">
        {tab('media', <Film size={19} />, t('media.media'))}
        <button
          onClick={() => {
            addText(time)
            setSheet('inspect')
          }}
          className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1 text-[10px] leading-tight text-neutral-400 active:text-accent"
        >
          <Type size={19} />
          <span className="w-full truncate text-center">{t('insp.text')}</span>
        </button>
        {tab('stickers', <Sticker size={19} />, t('media.stickers'))}
        {tab('inspect', <SlidersHorizontal size={19} />, selectedId ? t('insp.transform') : t('insp.project'))}
        <button
          onClick={onExport}
          className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1 text-[10px] leading-tight text-accent active:opacity-70"
        >
          <Download size={19} />
          <span className="w-full truncate text-center">{t('top.export')}</span>
        </button>
      </nav>

      <Sheet open={sheet === 'media'} title={t('media.media')} onClose={() => setSheet(null)} height="h-[70vh]">
        <div className="h-full">
          <MediaPanel />
        </div>
      </Sheet>
      <Sheet open={sheet === 'stickers'} title={t('media.stickers')} onClose={() => setSheet(null)} height="h-[55vh]">
        <div className="h-full">
          <MediaPanel initialTab="stickers" />
        </div>
      </Sheet>
      <Sheet open={sheet === 'inspect'} title={selectedId ? t('insp.transform') : t('insp.project')} onClose={() => setSheet(null)} height="h-[72vh]">
        <Inspector />
      </Sheet>
      <Sheet open={sheet === 'project'} title={t('insp.project')} onClose={() => setSheet(null)} height="h-[62vh]">
        <Inspector forceProject />
      </Sheet>
    </div>
  )
}
