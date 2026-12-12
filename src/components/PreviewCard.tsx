import React from 'react'

/**
 * The still every preview card animates. A real photograph rather than a colour
 * block, because a slide, a zoom or a wipe only reads as movement when there is
 * something in the frame with edges and detail.
 * Photo: Unsplash via picsum.photos (Unsplash licence, free to use), 480x480.
 */
export const PREVIEW_PHOTO = '/preview-card.jpg'

/** The clip's own frame when there is one, the bundled photograph otherwise. */
export function previewSrc(src?: string | null): string {
  return src && src.length > 0 ? src : PREVIEW_PHOTO
}

/** One card in a preview library: a square picture that moves, and its name under it. */
export function PreviewCard({
  label,
  active,
  onClick,
  children,
  photo,
}: {
  label: string
  active?: boolean
  onClick: () => void
  children?: React.ReactNode
  photo?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full min-w-0 flex-col overflow-hidden rounded-lg border text-start ${
        active ? 'border-accent bg-accent/10' : 'border-ink-700 bg-ink-800'
      }`}
    >
      <span className="relative block aspect-square w-full overflow-hidden bg-black">
        {children ?? (photo ? <img src={photo} alt="" draggable={false} className="h-full w-full object-cover" /> : null)}
      </span>
      <span className={`block w-full truncate px-1 py-[3px] text-[9.5px] leading-tight ${active ? 'text-accent' : 'text-neutral-300'}`} dir="auto">
        {label}
      </span>
    </button>
  )
}

/** A family heading and the three-across grid its cards sit in. */
export function PreviewGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-2 last:mb-0">
      <div className="mb-1 px-0.5 text-[10px] uppercase tracking-wide text-neutral-500">{title}</div>
      <div className="grid grid-cols-3 gap-1.5">{children}</div>
    </div>
  )
}

/** Run a loop only while the card is on screen: a hundred cards must not all move at once. */
export function useOnScreen(ref: React.RefObject<HTMLElement | null>, onVisible: (visible: boolean) => void) {
  const cb = React.useRef(onVisible)
  cb.current = onVisible
  React.useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) cb.current(entry.isIntersecting)
      },
      { threshold: 0.05 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [ref])
}
