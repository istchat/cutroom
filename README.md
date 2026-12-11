# Cutroom

A browser video editor. Import clips, cut them on a multi-track timeline, add text, stickers,
filters, speed changes and transitions, then export an MP4 — all on the device, with no server,
no account and no upload.

Graphite UI with an orange accent. Front-end only: React + TypeScript on Vite, Tailwind,
Zustand for editor state, IndexedDB for projects, WebCodecs + mp4-muxer for export with a
MediaRecorder fallback.

## Features

- **Media**: drag and drop or file picker, video / audio / image, thumbnails, audio waveforms.
- **Timeline**: multi-track (video, overlay, text, sticker, audio), drag to move, drag between
  tracks, edge trim, split at playhead, ripple delete, duplicate, snapping, zoom.
- **Preview**: real-time compositing on canvas, scrubbing, frame stepping, aspect ratios
  (16:9, 9:16, 1:1, 4:5, 21:9), solid or blurred-video background.
- **Text**: font, size, weight, colour, stroke, background box, padding, alignment, line height,
  letter spacing, shadow, italic, uppercase, highlight, presets.
- **Stickers**: emoji layer with the same transform and keyframe controls as any clip.
- **Look**: filter presets plus brightness, contrast, saturation, hue, blur, grayscale, sepia,
  vignette; crop, flip, blend modes, chroma key.
- **Motion**: keyframed position, scale, rotation and opacity with smooth interpolation.
- **Sound**: per-clip volume, fade in / out, mute, detach audio to its own track.
- **Speed**: 0.1x-10x and reverse.
- **Transitions**: fade, dissolve, slides, wipes, zoom, blur.
- **Projects**: save and reopen in IndexedDB, autosave, undo / redo, keyboard shortcuts.
- **Export**: MP4 with progress, quality and frame-rate options.

## Keyboard

| Key | Action |
| --- | --- |
| Space | play / pause |
| S | split at playhead |
| Delete | delete clip (Shift deletes and closes the gap) |
| Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z | undo, redo |
| Ctrl/Cmd+D | duplicate clip |
| Ctrl/Cmd+S | save project |
| Ctrl/Cmd+E | export |
| Left / Right | step one frame (Shift: one second) |
| T | add text at playhead |
| + / - | zoom timeline |

## Develop

```bash
npm install
npm run dev
npm run build     # static build in dist/
```

## Deploy

Cloudflare Pages, static build, no functions:

```bash
npx wrangler pages deploy dist --project-name cutroom
```

## Mobile

The build is Capacitor-ready: `base: './'`, relative asset paths, no server calls, no API keys,
and every browser-specific API sits behind a fallback (export tries WebCodecs, then
MediaRecorder). To wrap it:

```bash
npm i -D @capacitor/cli && npm i @capacitor/core
npx cap init Cutroom com.cutroom.app --web-dir=dist
npx cap add ios && npx cap add android
npm run build && npx cap sync
```

For native-quality export on phones, replace the export module behind `src/lib/export.ts` with a
Capacitor plugin; nothing else in the editor touches the encoder.

## Limits worth knowing

- Export runs in the browser, so a very long or 4K timeline can exhaust memory. 1080p timelines
  of normal length are the comfortable range.
- WebCodecs encoding is weakest on iOS Safari; that is where the MediaRecorder fallback and,
  later, the native plugin path matter.
- Encoding through WebCodecs uses the device's hardware encoder: fast, with slightly lower
  quality per bit than x264.
