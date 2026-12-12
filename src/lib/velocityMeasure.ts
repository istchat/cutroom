import { newProject, mkClip } from '../store/model'
import { useEditor } from '../store'
import { VELOCITY_PRESETS, beatOffsetMs } from './velocity'

/**
 * ?measure=velocity puts a known beat grid in a project, runs every velocity
 * preset through the same store action the phone button calls, and reports the
 * speed, the curve and how far the ramp's turn sits from the nearest beat.
 */
export async function measureVelocity() {
  const beats = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]
  const rows: any[] = []
  for (const p of VELOCITY_PRESETS) {
    const project = newProject('velocity')
    const track = project.tracks.find((t) => t.kind === 'video')!
    // 1.6 s long so its midpoint, 0.8 s, sits between two beats and the snap has to move it
    const clip = mkClip({ trackId: track.id, type: 'image', name: 'test', start: 0, duration: 1.6 })
    project.clips = [clip]
    project.beats = beats
    useEditor.getState().setProject(project, {})
    const before = beatOffsetMs(clip, beats)
    const r = useEditor.getState().applyVelocity(clip.id, p.id)
    const after = useEditor.getState().project.clips.find((c) => c.id === clip.id)!
    rows.push({
      preset: p.id,
      speed: after.speed,
      curve: after.speedCurve,
      amount: after.curveAmount,
      startBefore: 0,
      startAfter: after.start,
      turn: +(after.start + after.duration / 2).toFixed(3),
      offsetBeforeMs: before,
      offsetAfterMs: r?.offsetMs ?? null,
    })
  }
  return { beats, rows }
}
