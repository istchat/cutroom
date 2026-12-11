import React from 'react'
import { useEditor } from '../../store'

/** Thin lines on the ruler where the beat lands, so cuts can be lined up by eye. */
export default function BeatMarkers({ pxPerSecond }: { pxPerSecond: number }) {
  const beats = useEditor((s) => s.project.beats)
  if (!beats || !beats.length) return null
  return (
    <>
      {beats.map((t, i) => (
        <div
          key={i}
          className="pointer-events-none absolute top-0 h-full w-px bg-accent/45"
          style={{ left: `${t * pxPerSecond}px` }}
        />
      ))}
    </>
  )
}
