import React from 'react'
import { Scissors, Trash2, Copy, Plus, Magnet, Type, Sticker, Camera, Layers, Group as GroupIcon, Ungroup, MousePointerSquareDashed } from 'lucide-react'
import { useEditor } from '../../store'
import { Btn } from '../ui'
import { useT } from '../../i18n'

/**
 * The timeline toolbar. Select mode exists because a phone has no shift key:
 * tapping it turns a clip tap into add-to-selection instead of replace, which is
 * the only way multi-select is reachable without a keyboard.
 */
export default function Toolbar({
  compact,
  selIds,
  dur,
  snapping,
  setSnapping,
  selectMode,
  setSelectMode,
  zoom,
  onFit,
  setZoom,
}: {
  compact: boolean
  selIds: string[]
  dur: number
  snapping: boolean
  setSnapping: (v: boolean) => void
  selectMode: boolean
  setSelectMode: (v: boolean) => void
  zoom: number
  onFit: () => void
  setZoom: (z: number) => void
}) {
  const t = useT()
  const splitAt = useEditor((s) => s.splitAt)
  const freezeFrame = useEditor((s) => s.freezeFrame)
  const addAdjustment = useEditor((s) => s.addAdjustment)
  const deleteClips = useEditor((s) => s.deleteClips)
  const duplicateClips = useEditor((s) => s.duplicateClips)
  const addTrack = useEditor((s) => s.addTrack)
  const groupSelection = useEditor((s) => s.groupSelection)
  const ungroupSelection = useEditor((s) => s.ungroupSelection)
  const grouped = useEditor((s) => s.project.clips.some((c) => c.group && selIds.includes(c.id)))
  const multi = selIds.length > 1

  return (
    <div className="flex min-h-9 shrink-0 flex-wrap items-center gap-1 border-b border-ink-800 px-2 py-1">
      <Btn size="sm" active={selectMode} onClick={() => setSelectMode(!selectMode)} title={t('tl.selectTip')}>
        <MousePointerSquareDashed size={12} /> {t('tl.select')}
      </Btn>
      {multi && (
        <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent" dir="ltr">
          {selIds.length} ×
        </span>
      )}
      <Btn size="sm" disabled={!multi} onClick={groupSelection} title={t('tl.groupTip')}>
        <GroupIcon size={12} /> {t('tl.group')}
      </Btn>
      <Btn size="sm" disabled={!grouped} onClick={ungroupSelection} title={t('tl.ungroupTip')}>
        <Ungroup size={12} /> {t('tl.ungroup')}
      </Btn>
      <div className="h-4 w-px bg-ink-800" />
      <Btn size="sm" onClick={() => addAdjustment(useEditor.getState().time)} title={t('tl.adjustTip')}>
        <Layers size={12} /> {t('tl.adjust')}
      </Btn>
      <Btn size="sm" onClick={() => void freezeFrame(useEditor.getState().time)} title={t('tl.freezeTip')}>
        <Camera size={12} /> {t('tl.freeze')}
      </Btn>
      <Btn size="sm" onClick={() => splitAt(useEditor.getState().time)} title={t('tl.splitTip')}>
        <Scissors size={12} /> {t('tl.split')}
      </Btn>
      <Btn size="sm" disabled={!selIds.length} onClick={() => deleteClips(selIds, false)} title={t('tl.deleteTip')}>
        <Trash2 size={12} /> {t('tl.delete')}
      </Btn>
      <Btn size="sm" disabled={!selIds.length} onClick={() => deleteClips(selIds, true)} title={t('tl.rippleTip')}>
        {t('tl.ripple')}
      </Btn>
      <Btn size="sm" disabled={!selIds.length} onClick={() => duplicateClips(selIds)} title={t('tl.duplicateTip')}>
        <Copy size={12} />
      </Btn>
      <div className="h-4 w-px bg-ink-800" />
      <Btn size="sm" onClick={() => addTrack('video')} title={t('tl.addVideoTrack')}>
        <Plus size={12} /> {t('tl.track')}
      </Btn>
      <Btn size="sm" active={snapping} onClick={() => setSnapping(!snapping)} title={t('tl.snapTip')}>
        <Magnet size={12} /> {t('tl.snap')}
      </Btn>
      <div className="h-4 w-px bg-ink-800" />
      <Btn size="sm" onClick={() => useEditor.getState().addText(useEditor.getState().time)} title={t('insp.text')}>
        <Type size={12} /> {t('insp.text')}
      </Btn>
      <Btn size="sm" onClick={() => useEditor.getState().addSticker('⭐', useEditor.getState().time)} title={t('media.stickers')}>
        <Sticker size={12} />
      </Btn>
      {!compact && (
        {/* the zoom cluster keeps its own direction: in an Arabic interface a mirrored
            minus and plus would swap places and zoom in would shrink */}
        <div dir="ltr" className="ml-auto flex items-center gap-2">
          <span className="text-[10px] text-neutral-500">{dur.toFixed(1)}s</span>
          <Btn size="sm" onClick={() => setZoom(Math.max(8, Math.round(zoom / 1.4)))} title={t('tl.zoomOut')}>
            −
          </Btn>
          <input
            type="range"
            min={8}
            max={400}
            value={zoom}
            onChange={(e) => setZoom(parseInt(e.target.value))}
            className="w-28"
            title={t('tl.zoom')}
          />
          <Btn size="sm" onClick={() => setZoom(Math.min(400, Math.round(zoom * 1.4)))} title={t('tl.zoomIn')}>
            +
          </Btn>
          <Btn size="sm" onClick={onFit}>
            {t('tl.fit')}
          </Btn>
        </div>
      )}
    </div>
  )
}
