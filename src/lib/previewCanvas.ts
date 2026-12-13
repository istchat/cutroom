/**
 * The canvas the preview is drawing the picture into. A phone sheet sits outside
 * the preview component, so the scopes reach the live canvas through this one
 * stable reference instead of threading a ref through every layer.
 */
export const previewCanvas: { current: HTMLCanvasElement | null } = { current: null }

export function setPreviewCanvas(el: HTMLCanvasElement | null) {
  previewCanvas.current = el
}
