import { useRef } from 'react'
import { useEditor } from '../../store'
import { useT } from '../../i18n'
import { parseCube } from '../../lib/lut'
import { Btn } from '../ui'
import type { Clip } from '../../types'

/**
 * Loads a .cube LUT from the device and keeps it on the clip. The table is
 * stored with the project, so a reopened project grades the same way offline.
 */
export default function LutRow({ clip }: { clip: Clip }) {
  const t = useT()
  const updateClip = useEditor((s) => s.updateClip)
  const input = useRef<HTMLInputElement>(null)

  const load = async (file: File) => {
    const text = await file.text()
    const lut = parseCube(text)
    if (!lut) return
    updateClip(clip.id, { lut: { name: file.name.replace(/\.cube$/i, ''), size: lut.size, data: Array.from(lut.data), amount: 1 } })
  }

  return (
    <div className="mb-2 flex items-center gap-2 px-1">
      <input
        ref={input}
        type="file"
        accept=".cube,text/plain"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void load(f)
          e.target.value = ''
        }}
      />
      <Btn size="sm" onClick={() => input.current?.click()}>
        {t('lut.load')}
      </Btn>
      {clip.lut ? (
        <>
          <span className="min-w-0 flex-1 truncate text-[10px] text-neutral-400" data-lut={clip.lut.name}>
            {clip.lut.name} · {clip.lut.size}³
          </span>
          <button className="rounded p-1 text-[10px] text-neutral-500 hover:text-red-400" onClick={() => updateClip(clip.id, { lut: undefined })}>
            {t('lut.remove')}
          </button>
        </>
      ) : (
        <span className="text-[10px] text-neutral-600">{t('lut.none')}</span>
      )}
    </div>
  )
}
