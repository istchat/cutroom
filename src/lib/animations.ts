import type { AnimSpec, AnimGroup } from './animationTypes'

/**
 * The element animation library.
 *
 * One entry per idea: an earlier build listed every distance and every angle as
 * its own preset, so a third of the library was the same move at a different
 * size. What is left is one preset per direction and one per character, plus
 * the moves that were missing entirely (stamp, spiral, pendulum, tumble,
 * parachute, fling). The distinctness check at ?measure=animations is what keeps
 * it honest: it renders every preset on a clip and refuses near repeats.
 */
export const ANIM_SPECS: AnimSpec[] = [
  // fade: the plain ones, then the ones that travel or grow while they fade
  { id: 'a.fadein', group: 'ag.fade', from: { opacity: 0 }, ease: 'smooth' },
  { id: 'a.fadeinslow', group: 'ag.fade', from: { opacity: 0 }, ease: 'linear' },
  { id: 'a.fadeinsnap', group: 'ag.fade', from: { opacity: 0 }, ease: 'in' },
  { id: 'a.fadeup', group: 'ag.fade', from: { opacity: 0, y: 70 }, ease: 'smooth' },
  { id: 'a.fadedown', group: 'ag.fade', from: { opacity: 0, y: -70 }, ease: 'smooth' },
  { id: 'a.fadedriftleft', group: 'ag.fade', from: { opacity: 0, x: 90 }, ease: 'smooth' },
  { id: 'a.fadedriftright', group: 'ag.fade', from: { opacity: 0, x: -90 }, ease: 'smooth' },
  { id: 'a.fadebloom', group: 'ag.fade', from: { opacity: 0, scale: 1.12 }, ease: 'smooth' },
  { id: 'a.fadeshrink', group: 'ag.fade', from: { opacity: 0, scale: 0.88 }, ease: 'smooth' },

  // slide: one per direction, the two diagonals that read differently, and the far pair
  { id: 'a.slidefromrightnear', group: 'ag.slide', from: { x: 140 }, ease: 'smooth' },
  { id: 'a.slidefromleftnear', group: 'ag.slide', from: { x: -140 }, ease: 'smooth' },
  { id: 'a.slidefrombottomnea', group: 'ag.slide', from: { y: 140 }, ease: 'smooth' },
  { id: 'a.slidefromtopnear', group: 'ag.slide', from: { y: -140 }, ease: 'smooth' },
  { id: 'a.slidefrombottomrig', group: 'ag.slide', from: { x: 140, y: 140 }, ease: 'smooth' },
  { id: 'a.slidefrombottomlef', group: 'ag.slide', from: { x: -140, y: 140 }, ease: 'smooth' },
  { id: 'a.slidefromtoprightn', group: 'ag.slide', from: { x: 140, y: -140 }, ease: 'smooth' },
  { id: 'a.slidefromtopleftne', group: 'ag.slide', from: { x: -140, y: -140 }, ease: 'smooth' },
  { id: 'a.slidefromrightfar', group: 'ag.slide', from: { x: 380 }, ease: 'smooth' },
  { id: 'a.slidefrombottomfar', group: 'ag.slide', from: { y: 380 }, ease: 'smooth' },
  { id: 'a.drift', group: 'ag.slide', from: { x: 240 }, ease: 'linear' },
  { id: 'a.curtain', group: 'ag.slide', from: { y: -300 }, ease: 'linear' },
  { id: 'a.diagonalwhip', group: 'ag.slide', from: { x: 380, y: -380 }, ease: 'in' },

  // zoom: in, out, with a fade, and the two that land with weight
  { id: 'a.zoomfromtiny', group: 'ag.zoom', from: { scale: 0.2 }, ease: 'smooth' },
  { id: 'a.zoomin', group: 'ag.zoom', from: { scale: 0.45 }, ease: 'smooth' },
  { id: 'a.zoomoutsoft', group: 'ag.zoom', from: { scale: 1.35 }, ease: 'smooth' },
  { id: 'a.zoomout', group: 'ag.zoom', from: { scale: 1.7 }, ease: 'smooth' },
  { id: 'a.zoomandfade', group: 'ag.zoom', from: { scale: 0.5, opacity: 0 }, ease: 'smooth' },
  { id: 'a.zoombackfadehard', group: 'ag.zoom', from: { scale: 2.0, opacity: 0 }, ease: 'smooth' },
  { id: 'a.stamp', group: 'ag.zoom', from: { scale: 1.8 }, overshoot: 0.9, ease: 'out' },
  { id: 'a.settle', group: 'ag.zoom', from: { scale: 1.28 }, overshoot: 0.96, ease: 'smooth' },
  { id: 'a.zoomspinout', group: 'ag.zoom', from: { scale: 2.2, rotation: 40, opacity: 0 }, ease: 'smooth' },

  // spin: a turn in place, then the ones that travel while they turn
  { id: 'a.rotatein', group: 'ag.spin', from: { rotation: 25 }, ease: 'smooth' },
  { id: 'a.rotateinback', group: 'ag.spin', from: { rotation: -25 }, ease: 'smooth' },
  { id: 'a.quarterturn', group: 'ag.spin', from: { rotation: 90 }, ease: 'smooth' },
  { id: 'a.halfturn', group: 'ag.spin', from: { rotation: 180 }, ease: 'smooth' },
  { id: 'a.fullspin', group: 'ag.spin', from: { rotation: 360 }, ease: 'smooth' },
  { id: 'a.spinzoom', group: 'ag.spin', from: { rotation: 45, scale: 0.6 }, ease: 'smooth' },
  { id: 'a.spiral', group: 'ag.spin', from: { rotation: 200, scale: 0.25, opacity: 0 }, ease: 'out' },
  { id: 'a.tumble', group: 'ag.spin', from: { rotation: 360, x: 200 }, ease: 'smooth' },
  { id: 'a.rollin', group: 'ag.spin', from: { rotation: 90, x: -200, opacity: 0 }, ease: 'smooth' },

  // pop: soft, normal, hard, and the two that pop from a corner
  { id: 'a.popsoft', group: 'ag.pop', from: { scale: 0.6 }, overshoot: 1.15, ease: 'out' },
  { id: 'a.pop', group: 'ag.pop', from: { scale: 0.4 }, overshoot: 1.12, ease: 'out' },
  { id: 'a.pophard', group: 'ag.pop', from: { scale: 0.3 }, overshoot: 1.25, ease: 'out' },
  { id: 'a.popcorner', group: 'ag.pop', from: { x: 200, y: 200, scale: 0.4 }, overshoot: 1.18, ease: 'out' },
  { id: 'a.popdrop', group: 'ag.pop', from: { y: -160, scale: 0.5 }, overshoot: 1.15, ease: 'out' },

  // wobble: the sustained shakes, one per character
  { id: 'a.wobble', group: 'ag.wobble', osc: { axis: 'rotation', amp: 12, cycles: 2 } },
  { id: 'a.wobblefast', group: 'ag.wobble', osc: { axis: 'rotation', amp: 10, cycles: 4 } },
  { id: 'a.shakex', group: 'ag.wobble', osc: { axis: 'x', amp: 10, cycles: 3 } },
  { id: 'a.shakey', group: 'ag.wobble', osc: { axis: 'y', amp: 10, cycles: 3 } },
  { id: 'a.pulse', group: 'ag.wobble', osc: { axis: 'scale', amp: 0.08, cycles: 2 } },
  { id: 'a.pendulum', group: 'ag.wobble', osc: { axis: 'rotation', amp: 22, cycles: 1.5 } },
  { id: 'a.vibrate', group: 'ag.wobble', osc: { axis: 'x', amp: 4, cycles: 8 } },
  { id: 'a.heartbeat', group: 'ag.wobble', osc: { axis: 'scale', amp: 0.13, cycles: 3 } },

  // bounce: arrive and settle
  { id: 'a.bounceup', group: 'ag.bounce', from: { y: 140 }, osc: { axis: 'y', amp: 18, cycles: 2 }, ease: 'out' },
  { id: 'a.bounce', group: 'ag.bounce', from: { y: 260 }, osc: { axis: 'y', amp: 18, cycles: 2 }, ease: 'out' },
  { id: 'a.dropbounce', group: 'ag.bounce', from: { y: -140 }, osc: { axis: 'y', amp: 18, cycles: 2 }, ease: 'out' },
  { id: 'a.landbounce', group: 'ag.bounce', from: { y: 160 }, overshoot: 0.94, osc: { axis: 'y', amp: 10, cycles: 3 }, ease: 'out' },
  { id: 'a.hop', group: 'ag.bounce', from: { y: 200 }, osc: { axis: 'y', amp: 34, cycles: 2 }, ease: 'out' },
  { id: 'a.thud', group: 'ag.bounce', from: { y: -60 }, overshoot: 0.9, osc: { axis: 'y', amp: 14, cycles: 2 }, ease: 'in' },

  // swing: hinged arrival
  { id: 'a.swingin', group: 'ag.swing', from: { rotation: 20, x: 60 }, ease: 'smooth' },
  { id: 'a.swinginback', group: 'ag.swing', from: { rotation: -20, x: 60 }, ease: 'smooth' },
  { id: 'a.swingwide', group: 'ag.swing', from: { rotation: 40, x: 140 }, ease: 'smooth' },
  { id: 'a.swingwideback', group: 'ag.swing', from: { rotation: -40, x: 140 }, ease: 'smooth' },
  { id: 'a.swingdiag', group: 'ag.swing', from: { rotation: 30, x: -120, y: 80 }, ease: 'smooth' },
  { id: 'a.swoop', group: 'ag.swing', from: { rotation: 25, x: -300, y: -120, scale: 0.6 }, ease: 'smooth' },

  // combo: two things happening at once
  { id: 'a.riseandfade', group: 'ag.combo', from: { y: 180, opacity: 0 }, ease: 'smooth' },
  { id: 'a.sinkandfade', group: 'ag.combo', from: { y: -180, opacity: 0 }, ease: 'smooth' },
  { id: 'a.slideandspin', group: 'ag.combo', from: { x: 200, rotation: 35 }, ease: 'smooth' },
  { id: 'a.slideandspinback', group: 'ag.combo', from: { x: -200, rotation: -35 }, ease: 'smooth' },
  { id: 'a.zoomandtilt', group: 'ag.combo', from: { scale: 0.55, rotation: -18 }, ease: 'smooth' },
  { id: 'a.zoomandtiltback', group: 'ag.combo', from: { scale: 1.8, rotation: 18 }, ease: 'smooth' },
  { id: 'a.driftandshrink', group: 'ag.combo', from: { x: 140, scale: 0.7 }, ease: 'smooth' },
  { id: 'a.driftandgrow', group: 'ag.combo', from: { x: -140, scale: 1.3 }, ease: 'smooth' },
  { id: 'a.cornerfling', group: 'ag.combo', from: { x: -260, y: 260, rotation: -60 }, ease: 'out' },
  { id: 'a.parachute', group: 'ag.combo', from: { y: -260, scale: 1.6 }, ease: 'out' },
  { id: 'a.driftfade', group: 'ag.combo', from: { x: 200, opacity: 0 }, ease: 'linear' },
  { id: 'a.jitterin', group: 'ag.combo', from: { x: 60 }, osc: { axis: 'x', amp: 20, cycles: 4 }, ease: 'out' },
]

export const ANIM_GROUPS: AnimGroup[] = [
  { key: 'ag.fade', items: ANIM_SPECS.filter((a) => a.group === 'ag.fade') },
  { key: 'ag.slide', items: ANIM_SPECS.filter((a) => a.group === 'ag.slide') },
  { key: 'ag.zoom', items: ANIM_SPECS.filter((a) => a.group === 'ag.zoom') },
  { key: 'ag.spin', items: ANIM_SPECS.filter((a) => a.group === 'ag.spin') },
  { key: 'ag.pop', items: ANIM_SPECS.filter((a) => a.group === 'ag.pop') },
  { key: 'ag.wobble', items: ANIM_SPECS.filter((a) => a.group === 'ag.wobble') },
  { key: 'ag.bounce', items: ANIM_SPECS.filter((a) => a.group === 'ag.bounce') },
  { key: 'ag.swing', items: ANIM_SPECS.filter((a) => a.group === 'ag.swing') },
  { key: 'ag.combo', items: ANIM_SPECS.filter((a) => a.group === 'ag.combo') },
]

export const ANIM_BY_ID: Map<string, AnimSpec> = new Map(ANIM_SPECS.map((a) => [a.id, a]))
