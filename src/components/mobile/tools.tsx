import React from 'react'
import {
  Scissors, Music, Type, Sparkles, Layers, Captions, SlidersHorizontal, Volume2, Wand2, Trash2,
  Maximize2, Crop, Gauge, Copy, Repeat, EyeOff, Mic, Download, AudioLines, Disc3, Square,
  Contrast, Droplet, Sun, Palette, RotateCw, Eraser, Film, Image as ImageIcon, Users, ArrowLeftRight, Aperture, Zap, Activity,
  Snowflake, Unlink, ScanFace, Waves, SplitSquareHorizontal, ImagePlus, Wind, Blend, Diamond, Frame,
} from 'lucide-react'

/**
 * The tool catalogue behind the phone dock. Every entry the user can see in the
 * CapCut reference is listed, with a status:
 *   ready  built, opens its own panel or runs its action
 *   todo   real tool, not built yet (kept out of the dock until it is)
 *   ai     needs a paid model service we do not have; built around, reported by name
 * A tool appears in the dock only when it can do something, so no button is dead.
 */
export type ToolStatus = 'ready' | 'todo' | 'ai'

export interface Tool {
  id: string
  labelKey: string
  icon: React.ComponentType<{ size?: number | string; className?: string }>
  status: ToolStatus
  /** which dock row shows it */
  row: ToolRow
  /** a paid-service note, shown in the report rather than the UI */
  blockedBy?: string
}

export type ToolRow = 'main' | 'clip' | 'edit' | 'adjust' | 'ai' | 'audio' | 'effects' | 'text'

export const TOOLS: Tool[] = [
  // main row, nothing selected
  { id: 'edit', labelKey: 'mt.edit', icon: Scissors, status: 'ready', row: 'main' },
  { id: 'audio', labelKey: 'mt.audio', icon: Music, status: 'ready', row: 'main' },
  { id: 'text', labelKey: 'mt.text', icon: Type, status: 'ready', row: 'main' },
  { id: 'effects', labelKey: 'mt.effects', icon: Sparkles, status: 'ready', row: 'main' },
  { id: 'overlay', labelKey: 'mt.overlay', icon: Layers, status: 'ready', row: 'main' },
  { id: 'captions', labelKey: 'mt.captions', icon: Captions, status: 'ready', row: 'main' },
  { id: 'filters', labelKey: 'mt.filters', icon: SlidersHorizontal, status: 'ready', row: 'main' },
  { id: 'canvas', labelKey: 'mt.canvas', icon: Frame, status: 'ready', row: 'main' },

  // clip selected, first row
  { id: 'split', labelKey: 'mt.split', icon: SplitSquareHorizontal, status: 'ready', row: 'clip' },
  { id: 'volume', labelKey: 'mt.volume', icon: Volume2, status: 'ready', row: 'clip' },
  { id: 'keyframes', labelKey: 'mt.keyframes', icon: Diamond, status: 'ready', row: 'clip' },
  { id: 'textStyle', labelKey: 'mt.textStyle', icon: Type, status: 'ready', row: 'clip' },
  { id: 'animations', labelKey: 'mt.animations', icon: Wand2, status: 'ready', row: 'clip' },
  { id: 'transitions', labelKey: 'mt.transitions', icon: Blend, status: 'ready', row: 'clip' },
  { id: 'clipEffects', labelKey: 'mt.effects', icon: Sparkles, status: 'ready', row: 'clip' },
  { id: 'delete', labelKey: 'mt.delete', icon: Trash2, status: 'ready', row: 'clip' },
  { id: 'aiVideo', labelKey: 'mt.aiVideo', icon: Sparkles, status: 'ai', row: 'clip', blockedBy: 'paid generative video model' },

  // row switchers: the clip row is a menu of tool groups, the way the phone app works
  { id: 'toEdit', labelKey: 'mt.edit', icon: SlidersHorizontal, status: 'ready', row: 'clip' },
  { id: 'toAdjust', labelKey: 'mt.adjust', icon: Contrast, status: 'ready', row: 'clip' },

  // edit row
  { id: 'scopes', labelKey: 'mt.scopes', icon: Activity, status: 'ready', row: 'edit' },
  { id: 'transform', labelKey: 'mt.transform', icon: Maximize2, status: 'ready', row: 'edit' },
  { id: 'reframe', labelKey: 'mt.autoReframe', icon: Crop, status: 'ready', row: 'edit' },
  { id: 'stabilize', labelKey: 'mt.stabilize', icon: Gauge, status: 'ready', row: 'edit' },
  { id: 'cameraTrack', labelKey: 'mt.cameraTracking', icon: ScanFace, status: 'ready', row: 'edit' },
  { id: 'audioGen', labelKey: 'mt.audioGenerator', icon: AudioLines, status: 'ai', row: 'edit', blockedBy: 'paid text-to-music model' },
  { id: 'extractAudio', labelKey: 'mt.extractAudio', icon: Download, status: 'ready', row: 'edit' },
  { id: 'enhanceVoice', labelKey: 'mt.enhanceVoice', icon: Waves, status: 'ready', row: 'edit' },
  { id: 'translator', labelKey: 'mt.videoTranslator', icon: ArrowLeftRight, status: 'ready', row: 'edit' },
  { id: 'freeze', labelKey: 'mt.freeze', icon: Snowflake, status: 'ready', row: 'edit' },
  { id: 'reverse', labelKey: 'mt.reverse', icon: RotateCw, status: 'ready', row: 'edit' },
  { id: 'mask', labelKey: 'mt.mask', icon: Square, status: 'ready', row: 'edit' },
  { id: 'chroma', labelKey: 'mt.chroma', icon: Eraser, status: 'ready', row: 'edit' },
  { id: 'unlink', labelKey: 'mt.unlink', icon: Unlink, status: 'ready', row: 'edit' },

  // adjust row
  { id: 'adjust', labelKey: 'mt.adjust', icon: Contrast, status: 'ready', row: 'adjust' },
  { id: 'light', labelKey: 'mt.light', icon: Sun, status: 'ready', row: 'adjust' },
  { id: 'wheels', labelKey: 'mt.wheels', icon: Palette, status: 'ready', row: 'adjust' },
  { id: 'opacity', labelKey: 'mt.opacity', icon: Droplet, status: 'ready', row: 'adjust' },
  { id: 'motionBlur', labelKey: 'mt.motionBlur', icon: Wind, status: 'ready', row: 'adjust' },
  { id: 'retouch', labelKey: 'mt.retouch', icon: Palette, status: 'ready', row: 'adjust' },
  { id: 'quality', labelKey: 'mt.videoQuality', icon: Film, status: 'ready', row: 'adjust' },
  { id: 'curves', labelKey: 'mt.curves', icon: Activity, status: 'ready', row: 'adjust' },
  { id: 'velocity', labelKey: 'mt.velocity', icon: Zap, status: 'ready', row: 'adjust' },
  { id: 'speed', labelKey: 'mt.speed', icon: Gauge, status: 'ready', row: 'adjust' },
  { id: 'look', labelKey: 'mt.look', icon: Aperture, status: 'ready', row: 'adjust' },
  { id: 'adjustLayer', labelKey: 'mt.adjustLayer', icon: SlidersHorizontal, status: 'ready', row: 'main' },
  { id: 'voiceFx', labelKey: 'mt.voiceFx', icon: AudioLines, status: 'ready', row: 'audio' },
  { id: 'beats', labelKey: 'mt.beats', icon: Disc3, status: 'ready', row: 'adjust' },
  { id: 'crop', labelKey: 'mt.crop', icon: Crop, status: 'ready', row: 'adjust' },
  { id: 'duplicate', labelKey: 'mt.duplicate', icon: Copy, status: 'ready', row: 'adjust' },
  { id: 'replace', labelKey: 'mt.replace', icon: ImagePlus, status: 'ready', row: 'adjust' },
  { id: 'overlayClip', labelKey: 'mt.overlay', icon: Layers, status: 'ready', row: 'adjust' },

  // ai row: real CapCut tools that need a paid model service
  { id: 'aiRemove', labelKey: 'mt.aiRemove', icon: Eraser, status: 'ai', row: 'ai', blockedBy: 'paid inpainting model' },
  { id: 'aiExpand', labelKey: 'mt.aiExpand', icon: Maximize2, status: 'ai', row: 'ai', blockedBy: 'paid outpainting model' },
  { id: 'aiRemix', labelKey: 'mt.aiRemix', icon: Repeat, status: 'ai', row: 'ai', blockedBy: 'paid generative video model' },
  { id: 'aiExtend', labelKey: 'mt.aiExtend', icon: Repeat, status: 'ai', row: 'ai', blockedBy: 'paid generative video model' },
  { id: 'eyeContact', labelKey: 'mt.eyeContact', icon: EyeOff, status: 'ai', row: 'ai', blockedBy: 'paid face-reenactment model' },
  { id: 'relight', labelKey: 'mt.relight', icon: Sun, status: 'ai', row: 'ai', blockedBy: 'paid relighting model' },
  { id: 'lipSync', labelKey: 'mt.lipSync', icon: Mic, status: 'ai', row: 'ai', blockedBy: 'paid lip-sync model' },
  { id: 'mimicMotion', labelKey: 'mt.mimicMotion', icon: Users, status: 'ai', row: 'ai', blockedBy: 'paid motion-transfer model' },
  { id: 'expressions', labelKey: 'mt.expressions', icon: ScanFace, status: 'ai', row: 'ai', blockedBy: 'paid face model' },
  { id: 'removeBg', labelKey: 'mt.remove', icon: Eraser, status: 'ai', row: 'ai', blockedBy: 'paid segmentation model' },

  // audio row
  { id: 'mixer', labelKey: 'mt.mixer', icon: SlidersHorizontal, status: 'ready', row: 'audio' },
  { id: 'sounds', labelKey: 'mt.sounds', icon: Music, status: 'ready', row: 'audio' },
  { id: 'soundFx', labelKey: 'mt.soundFx', icon: AudioLines, status: 'ready', row: 'audio' },
  { id: 'record', labelKey: 'mt.record', icon: Mic, status: 'ready', row: 'audio' },
  { id: 'textToAudio', labelKey: 'mt.textToAudio', icon: AudioLines, status: 'ai', row: 'audio', blockedBy: 'paid text-to-speech model' },
]

export const ROWS: Record<ToolRow, string[]> = {
  main: ['edit', 'audio', 'text', 'adjustLayer', 'effects', 'overlay', 'captions', 'filters', 'canvas'],
  clip: ['split', 'volume', 'toEdit', 'toAdjust', 'textStyle', 'keyframes', 'animations', 'transitions', 'clipEffects', 'delete'],
  edit: ['scopes', 'transform', 'reframe', 'stabilize', 'cameraTrack', 'extractAudio', 'enhanceVoice', 'translator', 'freeze', 'reverse', 'mask', 'chroma', 'unlink'],
  adjust: ['adjust', 'light', 'wheels', 'look', 'curves', 'velocity', 'opacity', 'motionBlur', 'retouch', 'quality', 'speed', 'crop', 'replace', 'duplicate', 'overlayClip'],
  ai: [],
  audio: ['mixer', 'sounds', 'soundFx', 'record', 'voiceFx', 'beats'],
  effects: [],
  text: [],
}

export function toolById(id: string): Tool | undefined {
  return TOOLS.find((t) => t.id === id)
}

export function toolsForRow(row: ToolRow): Tool[] {
  return ROWS[row].map(toolById).filter((t): t is Tool => !!t)
}
