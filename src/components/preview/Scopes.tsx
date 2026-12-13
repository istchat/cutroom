import { useEffect, useRef } from 'react'
import { parade, vectorscope, waveform, type ScopeData } from '../../lib/scopes'
import { useT } from '../../i18n'

/** Paint one scope: brightness of a cell is how much of the picture landed there. */
function paint(el: HTMLCanvasElement | null, data: ScopeData, tint: [number, number, number]) {
  if (!el) return
  if (el.width !== data.width || el.height !== data.height) {
    el.width = data.width
    el.height = data.height
  }
  const ctx = el.getContext('2d')
  if (!ctx) return
  const img = ctx.createImageData(data.width, data.height)
  for (let i = 0; i < data.cells.length; i++) {
    // a square root keeps the faint trails visible next to the bright core
    const v = Math.min(1, Math.sqrt(data.cells[i]))
    const o = i * 4
    img.data[o] = tint[0] * v
    img.data[o + 1] = tint[1] * v
    img.data[o + 2] = tint[2] * v
    img.data[o + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
}

/** A plain canvas holder, so both a React ref and a module-level one fit. */
export type CanvasRef = { current: HTMLCanvasElement | null }

export interface ScopeRefs {
  waveRef: CanvasRef
  parRef: CanvasRef
  vecRef: CanvasRef
}

/**
 * Read the frame the preview is drawing and keep three scopes up to date while
 * `active`. The picture is copied into a small scratch canvas first, so reading
 * it back never touches the canvas the renderer draws into.
 */
export function useScopes(source: CanvasRef, active: boolean): ScopeRefs {
  const waveRef = useRef<HTMLCanvasElement>(null)
  const parRef = useRef<HTMLCanvasElement>(null)
  const vecRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!active) return
    const scratch = document.createElement('canvas')
    let raf = 0
    let last = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      // ten reads a second is enough to read a scope and cheap next to the render
      if (now - last < 100) return
      last = now
      const src = source.current
      if (!src || !src.width || !src.height) return
      const scale = Math.min(1, 320 / src.width)
      const sw = Math.max(2, Math.round(src.width * scale))
      const sh = Math.max(2, Math.round(src.height * scale))
      if (scratch.width !== sw || scratch.height !== sh) {
        scratch.width = sw
        scratch.height = sh
      }
      const sctx = scratch.getContext('2d', { willReadFrequently: true })
      if (!sctx) return
      sctx.drawImage(src, 0, 0, sw, sh)
      const img = sctx.getImageData(0, 0, sw, sh)
      paint(waveRef.current, waveform(img), [90, 255, 140])
      paint(parRef.current, parade(img), [90, 255, 140])
      paint(vecRef.current, vectorscope(img), [255, 225, 120])
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active, source])
  return { waveRef, parRef, vecRef }
}

/** The three scope canvases and their labels, sized to whatever holds them. */
export function ScopeStack({ refs, vectorWidth }: { refs: ScopeRefs; vectorWidth?: string }) {
  const t = useT()
  return (
    <>
      <canvas ref={refs.waveRef as React.Ref<HTMLCanvasElement>} className="mb-1 block w-full rounded bg-black" style={{ imageRendering: 'pixelated' }} />
      <canvas ref={refs.parRef as React.Ref<HTMLCanvasElement>} className="mb-1 block w-full rounded bg-black" style={{ imageRendering: 'pixelated' }} />
      <canvas
        ref={refs.vecRef as React.Ref<HTMLCanvasElement>}
        className={`mx-auto block rounded-full bg-black ${vectorWidth ?? 'w-[66px] sm:w-[110px]'}`}
        style={{ imageRendering: 'pixelated' }}
      />
      <div className="mt-0.5 flex justify-between gap-1 text-center text-[7px] leading-tight text-neutral-400 sm:mt-1 sm:text-[8px]">
        <span>{t('scopes.wave')}</span>
        <span>{t('scopes.parade')}</span>
        <span>{t('scopes.vector')}</span>
      </div>
    </>
  )
}

interface Props {
  /** the canvas the editor is drawing the picture into */
  source: CanvasRef
  open: boolean
  onClose: () => void
}

/** The desktop overlay: the same three scopes, pinned over the top corner of the picture. */
export function Scopes({ source, open, onClose }: Props) {
  const t = useT()
  const refs = useScopes(source, open)
  if (!open) return null
  return (
    <div className="absolute end-1 top-1 z-30 w-[118px] rounded-lg border border-ink-700 bg-black/95 p-1 shadow-xl backdrop-blur-sm sm:end-2 sm:top-2 sm:w-[188px] sm:p-1.5">
      <div className="mb-0.5 flex items-center justify-between sm:mb-1">
        <span className="text-[9px] uppercase tracking-wide text-neutral-400">{t('scopes.title')}</span>
        <button onClick={onClose} className="rounded px-1 text-[10px] text-neutral-500 hover:text-white">
          ✕
        </button>
      </div>
      <ScopeStack refs={refs} />
    </div>
  )
}
