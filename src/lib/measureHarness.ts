import { useEffect } from 'react'

/**
 * The development harnesses behind the ?measure= query strings.
 *
 * Each one loads only when its own flag is present, so the shipped bundle never
 * pulls them in. They live here rather than in App so the shell stays readable;
 * the behaviour is unchanged, they are the same effects in the same order.
 */
export function useMeasureHarness() {
  // ?measure=effects reports how far each clip effect moves the frame
  useEffect(() => {
    if (!window.location.search.includes('measure=effects')) return
    void (async () => {
      const { measureEffects } = await import('./effectMeasure')
      const report = await measureEffects()
      ;(window as unknown as Record<string, unknown>).__effectReport = report
      // eslint-disable-next-line no-console
      console.log('EFFECT_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=export proves the exported file carries the frames we drew
  useEffect(() => {
    if (!window.location.search.includes('measure=export')) return
    void (async () => {
      const { measureExportExactness } = await import('./exportMeasure')
      const report = await measureExportExactness()
      ;(window as unknown as Record<string, unknown>).__exportReport = report
      // eslint-disable-next-line no-console
      console.log('EXPORT_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=track follows a known path and reports how far the tracker drifted
  useEffect(() => {
    if (!window.location.search.includes('measure=track')) return
    void (async () => {
      const { measureTrack } = await import('./trackerMeasure')
      const report = await measureTrack()
      ;(window as unknown as Record<string, unknown>).__trackReport = report
      // eslint-disable-next-line no-console
      console.log('TRACK_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=mixer proves each stage of the track strip on its own
  useEffect(() => {
    if (!window.location.search.includes('measure=mixer')) return
    void (async () => {
      const { measureMixer } = await import('./mixerMeasure')
      const report = await measureMixer()
      ;(window as unknown as Record<string, unknown>).__mixerReport = report
      // eslint-disable-next-line no-console
      console.log('MIXER_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=beats runs the detector on a click track at a known tempo
  useEffect(() => {
    if (!window.location.search.includes('measure=beats')) return
    void (async () => {
      const { measureBeats } = await import('./beatsMeasure')
      const report = await measureBeats()
      ;(window as unknown as Record<string, unknown>).__beatsReport = report
    })()
  }, [])

  // ?measure=tracks puts two clips on top of each other for the tool-sheet target test
  useEffect(() => {
    if (!window.location.search.includes('measure=tracks')) return
    void (async () => {
      const { measureTracks } = await import('./tracksMeasure')
      const report = await measureTracks()
      ;(window as unknown as Record<string, unknown>).__tracksReport = report
    })()
  }, [])

  // ?measure=voiceover proves a recorded take reaches the audio track and the export mix
  useEffect(() => {
    if (!window.location.search.includes('measure=voiceover')) return
    void (async () => {
      const { measureVoiceOver } = await import('./voiceMeasure')
      const report = await measureVoiceOver()
      ;(window as unknown as Record<string, unknown>).__voiceReport = report
      // eslint-disable-next-line no-console
      console.log('VOICE_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=ducking proves music drops under a voice clip, and only there
  useEffect(() => {
    if (!window.location.search.includes('measure=ducking')) return
    void (async () => {
      const { measureDucking } = await import('./voiceMeasure')
      const report = await measureDucking()
      ;(window as unknown as Record<string, unknown>).__duckReport = report
      // eslint-disable-next-line no-console
      console.log('DUCK_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=freeze proves a frozen clip is the exact frame it was taken from
  useEffect(() => {
    if (!window.location.search.includes('measure=freeze')) return
    void (async () => {
      const { measureFreeze } = await import('./freezeMeasure')
      const report = await measureFreeze()
      ;(window as unknown as Record<string, unknown>).__freezeReport = report
      // eslint-disable-next-line no-console
      console.log('FREEZE_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=fadeaudio puts a tone on the audio track and exposes a decoder, so a fade
  // dragged on the clip is measured in the exported WAV rather than in the DOM
  useEffect(() => {
    if (!window.location.search.includes('measure=fadeaudio')) return
    void (async () => {
      const { seedFadeAudio } = await import('./fadeAudioMeasure')
      seedFadeAudio()
    })()
  }, [])

  // ?measure=speedcurve proves a speed curve changes source timing and the rendered frame
  useEffect(() => {
    if (!window.location.search.includes('measure=speedcurve')) return
    void (async () => {
      const { measureSpeedCurve } = await import('./speedCurveMeasure')
      const report = await measureSpeedCurve()
      ;(window as unknown as Record<string, unknown>).__speedCurveReport = report
      // eslint-disable-next-line no-console
      console.log('SPEEDCURVE_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=hsl proves the HSL shader shifts the colour it claims and costs what it costs at 4K
  useEffect(() => {
    if (!window.location.search.includes('measure=hsl')) return
    void (async () => {
      const { runHslMeasure } = await import('./hslMeasure')
      const report = await runHslMeasure()
      // eslint-disable-next-line no-console
      console.log('HSL_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=adjustment proves an adjustment layer grades the picture beneath it
  useEffect(() => {
    if (!window.location.search.includes('measure=adjustment')) return
    void (async () => {
      const { measureAdjustment } = await import('./adjustmentMeasure')
      const report = await measureAdjustment()
      ;(window as unknown as Record<string, unknown>).__adjustReport = report
      // eslint-disable-next-line no-console
      console.log('ADJUST_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=colormatch fits a sampled grade from one clip onto another
  useEffect(() => {
    if (!window.location.search.includes('measure=colormatch')) return
    void (async () => {
      const { measureColourMatch } = await import('./colourMatchMeasure')
      const report = await measureColourMatch()
      ;(window as unknown as Record<string, unknown>).__colourMatchReport = report
      // eslint-disable-next-line no-console
      console.log('COLORMATCH_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=capscope leaves a graded clip at the end of the timeline for the preview-size check
  useEffect(() => {
    if (!window.location.search.includes('measure=capscope')) return
    void (async () => {
      const { measureCapScope } = await import('./capScopeMeasure')
      await measureCapScope()
    })()
  }, [])

  // ?measure=speedaudio proves the exported sound follows an animated speed
  useEffect(() => {
    if (!window.location.search.includes('measure=speedaudio')) return
    void (async () => {
      const { measureSpeedAudio } = await import('./speedAudioMeasure')
      await measureSpeedAudio()
    })()
  }, [])

  // ?measure=volanim proves an animated volume reaches the exported audio
  useEffect(() => {
    if (!window.location.search.includes('measure=volanim')) return
    void (async () => {
      const { measureVolAnim } = await import('./volAnimMeasure')
      await measureVolAnim()
    })()
  }, [])

  // ?measure=hslanim proves an animated HSL range on an adjustment layer moves the colour
  useEffect(() => {
    if (!window.location.search.includes('measure=hslanim')) return
    void (async () => {
      const { measureHslAnim } = await import('./hslAnimMeasure')
      await measureHslAnim()
    })()
  }, [])

  // ?measure=mediaperf measures what a large still costs on import
  useEffect(() => {
    if (!window.location.search.includes('measure=mediaperf')) return
    void (async () => {
      const { measureMediaPerf } = await import('./mediaPerfMeasure')
      await measureMediaPerf()
    })()
  }, [])

  // ?measure=scopes proves the waveform, parade and vectorscope maths
  useEffect(() => {
    if (!window.location.search.includes('measure=scopes')) return
    void (async () => {
      const { measureScopes } = await import('./scopeMeasure')
      await measureScopes()
    })()
  }, [])

  // ?measure=lut proves the .cube parser and the trilinear lookup
  useEffect(() => {
    if (!window.location.search.includes('measure=lut')) return
    void (async () => {
      const { measureLut } = await import('./lutMeasure')
      await measureLut()
    })()
  }, [])

  // ?measure=kfcompat proves a project saved before property animation still animates
  useEffect(() => {
    if (!window.location.search.includes('measure=kfcompat')) return
    void (async () => {
      const { measureKfCompat } = await import('./kfCompatMeasure')
      await measureKfCompat()
    })()
  }, [])

  // ?select=<clip name> selects that clip once a harness project is on screen, so a
  // UI proof starts from a known selection instead of a guessed click
  useEffect(() => {
    const m = window.location.search.match(/[?&]select=([^&]+)/)
    if (!m) return
    const want = decodeURIComponent(m[1])
    const timer = window.setTimeout(async () => {
      const { useEditor } = await import('../store')
      const st = useEditor.getState()
      const clip = st.project.clips.find((c) => c.name === want)
      if (clip) st.setSelected(clip.id)
    }, 2500)
    return () => window.clearTimeout(timer)
  }, [])

  // ?measure=previewcost times the preview draw path at the normal cap and the graded cap
  useEffect(() => {
    if (!window.location.search.includes('measure=previewcost')) return
    void (async () => {
      const { measurePreviewCost } = await import('./previewCostMeasure')
      const report = await measurePreviewCost()
      ;(window as unknown as Record<string, unknown>).__previewCostReport = report
      // eslint-disable-next-line no-console
      console.log('PREVIEW_COST ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=glparity proves the GL present path matches the 2D path frame for frame
  useEffect(() => {
    if (!window.location.search.includes('measure=glparity')) return
    void (async () => {
      const { measureGlParity } = await import('./glParityMeasure')
      const report = await measureGlParity()
      ;(window as unknown as Record<string, unknown>).__glParityReport = report
      // eslint-disable-next-line no-console
      console.log('GLPARITY_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=curves times drawFrame with and without per-channel curves
  useEffect(() => {
    if (!window.location.search.includes('measure=curves')) return
    void (async () => {
      const { measureCurves } = await import('./curvesMeasure')
      const report = await measureCurves()
      ;(window as unknown as Record<string, unknown>).__curvesReport = report
      // eslint-disable-next-line no-console
      console.log('CURVES_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=velocity runs every velocity preset against a known beat grid
  useEffect(() => {
    if (!window.location.search.includes('measure=velocity')) return
    void (async () => {
      const { measureVelocity } = await import('./velocityMeasure')
      const report = await measureVelocity()
      ;(window as unknown as Record<string, unknown>).__velocityReport = report
      // eslint-disable-next-line no-console
      console.log('VELOCITY_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=voice renders the spoken sample through the export mix with and without a voice preset
  useEffect(() => {
    if (!window.location.search.includes('measure=voice')) return
    void (async () => {
      const { measureVoiceFx } = await import('./voiceFxMeasure')
      const report = await measureVoiceFx()
      ;(window as unknown as Record<string, unknown>).__voiceReport = report
      // eslint-disable-next-line no-console
      console.log('VOICE_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=easing proves each keyframe ease produces a different motion curve
  useEffect(() => {
    if (!window.location.search.includes('measure=easing')) return
    void (async () => {
      const { measureEasing } = await import('./easeMeasure')
      const report = await measureEasing()
      ;(window as unknown as Record<string, unknown>).__easeReport = report
      // eslint-disable-next-line no-console
      console.log('EASE_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=wheels reports the cost per frame and what each wheel actually moves
  useEffect(() => {
    if (!window.location.search.includes('measure=wheels')) return
    void (async () => {
      const { measureWheels } = await import('./wheelMeasure')
      const report = await measureWheels()
      ;(window as unknown as Record<string, unknown>).__wheelReport = report
      // eslint-disable-next-line no-console
      console.log('WHEEL_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=autocaptions runs a real Arabic clip through the transcription path
  useEffect(() => {
    if (!window.location.search.includes('measure=autocaptions')) return
    void (async () => {
      const { measureAutoCaptions } = await import('./autoCaptionMeasure')
      const report = await measureAutoCaptions()
      ;(window as unknown as Record<string, unknown>).__autoCaptionReport = report
      // eslint-disable-next-line no-console
      console.log('AUTOCAPTION_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=pitch proves keep-pitch holds the tone while the clip speeds up
  useEffect(() => {
    if (!window.location.search.includes('measure=pitch')) return
    void (async () => {
      const { measurePitch } = await import('./pitchMeasure')
      const report = await measurePitch()
      ;(window as unknown as Record<string, unknown>).__pitchReport = report
      // eslint-disable-next-line no-console
      console.log('PITCH_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=audioexport checks the WAV export really contains the mix
  useEffect(() => {
    if (!window.location.search.includes('measure=audioexport')) return
    void (async () => {
      const { measureAudioExport } = await import('./audioExportMeasure')
      const report = await measureAudioExport()
      ;(window as unknown as Record<string, unknown>).__audioExportReport = report
      // eslint-disable-next-line no-console
      console.log('AUDIOEXPORT_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=stabilize checks the motion estimator and how much shake the plan removes
  useEffect(() => {
    if (!window.location.search.includes('measure=stabilize')) return
    void (async () => {
      const { measureStabilize } = await import('./stabilizeMeasure')
      const report = await measureStabilize()
      ;(window as unknown as Record<string, unknown>).__stabilizeReport = report
      // eslint-disable-next-line no-console
      console.log('STABILIZE_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=reframe checks the tracker finds a known subject and the plan keeps the frame covered
  useEffect(() => {
    if (!window.location.search.includes('measure=reframe')) return
    void (async () => {
      const { measureReframe } = await import('./reframeMeasure')
      const report = await measureReframe()
      ;(window as unknown as Record<string, unknown>).__reframeReport = report
      // eslint-disable-next-line no-console
      console.log('REFRAME_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=voicefx checks noise reduction lowers the floor without eating the words
  useEffect(() => {
    if (!window.location.search.includes('measure=voicefx')) return
    void (async () => {
      const { measureVoiceFx } = await import('./voiceFxMeasure')
      const report = await measureVoiceFx()
      ;(window as unknown as Record<string, unknown>).__voiceFxReport = report
      // eslint-disable-next-line no-console
      console.log('VOICEFX_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=beats checks beat detection against a click track of known tempo
  useEffect(() => {
    if (!window.location.search.includes('measure=beats')) return
    void (async () => {
      const { measureBeats } = await import('./beatMeasure')
      const report = await measureBeats()
      ;(window as unknown as Record<string, unknown>).__beatReport = report
      // eslint-disable-next-line no-console
      console.log('BEAT_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=templates checks Arabic fits in every template and that they differ
  useEffect(() => {
    if (!window.location.search.includes('measure=templates')) return
    void (async () => {
      const { measureTemplates } = await import('./templateMeasure')
      const report = await measureTemplates()
      ;(window as unknown as Record<string, unknown>).__templateReport = report
      // eslint-disable-next-line no-console
      console.log('TEMPLATE_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=shapes checks every shape sticker draws and they are all different
  useEffect(() => {
    if (!window.location.search.includes('measure=shapes')) return
    void (async () => {
      const { measureShapes } = await import('./shapeMeasure')
      const report = await measureShapes()
      ;(window as unknown as Record<string, unknown>).__shapeReport = report
      // eslint-disable-next-line no-console
      console.log('SHAPE_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=gifplay checks an animated GIF decodes to frames and renders by clip time
  useEffect(() => {
    if (!window.location.search.includes('measure=gifplay')) return
    void (async () => {
      const { measureGif } = await import('./gifMeasure')
      const report = await measureGif()
      ;(window as unknown as Record<string, unknown>).__gifReport = report
      // eslint-disable-next-line no-console
      console.log('GIF_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=gifexport writes a GIF and decodes it back to check it is valid
  useEffect(() => {
    if (!window.location.search.includes('measure=gifexport')) return
    void (async () => {
      const { measureGifExport } = await import('./gifExportMeasure')
      const report = await measureGifExport()
      ;(window as unknown as Record<string, unknown>).__gifExportReport = report
      // eslint-disable-next-line no-console
      console.log('GIFEXPORT_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=chroma checks the key removes the screen, keeps the subject and cleans spill
  useEffect(() => {
    if (!window.location.search.includes('measure=chroma')) return
    void (async () => {
      const { measureChroma } = await import('./chromaMeasure')
      const report = await measureChroma()
      ;(window as unknown as Record<string, unknown>).__chromaReport = report
      // eslint-disable-next-line no-console
      console.log('CHROMA_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=masks reports how much of the frame each mask shape actually covers
  useEffect(() => {
    if (!window.location.search.includes('measure=masks')) return
    void (async () => {
      const { measureMasks } = await import('./maskMeasure')
      const report = await measureMasks()
      ;(window as unknown as Record<string, unknown>).__maskReport = report
      // eslint-disable-next-line no-console
      console.log('MASK_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=animations runs the element animation distinctness check
  useEffect(() => {
    if (!window.location.search.includes('measure=animations')) return
    void (async () => {
      const { measureAnimations } = await import('./animationMeasure')
      const report = await measureAnimations()
      ;(window as unknown as Record<string, unknown>).__animationReport = report
      // eslint-disable-next-line no-console
      console.log('ANIMATION_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=transitions runs the transition library's distinctness check
  useEffect(() => {
    if (!window.location.search.includes('measure=transitions')) return
    void (async () => {
      const { measureTransitions } = await import('./transitionMeasure')
      const report = await measureTransitions()
      ;(window as unknown as Record<string, unknown>).__transitionReport = report
      // eslint-disable-next-line no-console
      console.log('TRANSITION_REPORT ' + JSON.stringify(report))
    })()
  }, [])

  // ?measure=filters runs the look library's distinctness check on this build
  useEffect(() => {
    if (!window.location.search.includes('measure=filters')) return
    void (async () => {
      const { measureFilters } = await import('./filterMeasure')
      const report = await measureFilters()
      ;(window as unknown as Record<string, unknown>).__filterReport = report
      // eslint-disable-next-line no-console
      console.log('FILTER_REPORT ' + JSON.stringify(report))
    })()
  }, [])

}
