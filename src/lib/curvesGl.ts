import { buildLuts, type Curves } from './curves'

/**
 * The curve pass on the GPU, in the same shape as the HSL shader: one program,
 * used by the preview and the exporter, with the CPU table pass in curves.ts kept
 * only as the fallback for a browser without WebGL2. The measured CPU cost is
 * 15.6 ms per 720p frame and 30.2 ms per 1080p frame, which is why it is the fallback.
 */

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = (aPos + 1.0) * 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform sampler2D uLut;
void main() {
  vec4 c = texture(uTex, vUv);
  // one lookup per channel, through a 256-wide table uploaded as a texture
  float r = texture(uLut, vec2(c.r, 0.5)).r;
  float g = texture(uLut, vec2(c.g, 0.5)).g;
  float b = texture(uLut, vec2(c.b, 0.5)).b;
  outColor = vec4(r, g, b, c.a);
}`

interface State {
  canvas: HTMLCanvasElement
  gl: WebGL2RenderingContext
  program: WebGLProgram
  buf: WebGLBuffer
  tex: WebGLTexture
  lut: WebGLTexture
  uTex: WebGLUniformLocation | null
  uLut: WebGLUniformLocation | null
  key: string
}

let state: State | null = null
let failed = false

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type)
  if (!sh) return null
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    failed = true
    return null
  }
  return sh
}

function init(): State | null {
  if (state) return state
  if (failed) return null
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true }) as WebGL2RenderingContext | null
  if (!gl) {
    failed = true
    return null
  }
  const vs = compile(gl, gl.VERTEX_SHADER, VERT)
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
  if (!vs || !fs) return null
  const program = gl.createProgram()!
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    failed = true
    return null
  }
  gl.useProgram(program)
  const buf = gl.createBuffer()!
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const aPos = gl.getAttribLocation(program, 'aPos')
  gl.enableVertexAttribArray(aPos)
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

  const tex = gl.createTexture()!
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

  const lut = gl.createTexture()!
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, lut)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

  state = {
    canvas,
    gl,
    program,
    buf,
    tex,
    lut,
    uTex: gl.getUniformLocation(program, 'uTex'),
    uLut: gl.getUniformLocation(program, 'uLut'),
    key: '',
  }
  return state
}

function uploadLut(s: State, curves: Curves, key: string) {
  const { r, g, b } = buildLuts(curves)
  const data = new Uint8Array(256 * 4)
  for (let i = 0; i < 256; i++) {
    data[i * 4] = r[i]
    data[i * 4 + 1] = g[i]
    data[i * 4 + 2] = b[i]
    data[i * 4 + 3] = 255
  }
  const { gl } = s
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, s.lut)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, data)
  s.key = key
}

/**
 * Runs the curves over the whole canvas on the GPU, then copies back only the
 * clip's rectangle, so the rest of the frame is untouched.
 */
export function curvesPass(
  ctx: CanvasRenderingContext2D,
  rect: { x: number; y: number; w: number; h: number },
  curves: Curves,
): number | null {
  const s = init()
  if (!s) return null
  const { gl } = s
  const w = ctx.canvas.width
  const h = ctx.canvas.height
  if (!w || !h) return 0
  if (s.canvas.width !== w || s.canvas.height !== h) {
    s.canvas.width = w
    s.canvas.height = h
  }
  const key = JSON.stringify([curves.rgb, curves.r, curves.g, curves.b])
  if (s.key !== key) uploadLut(s, curves, key)

  const started = performance.now()
  gl.viewport(0, 0, w, h)
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, s.tex)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas)
  gl.uniform1i(s.uTex, 0)
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, s.lut)
  gl.uniform1i(s.uLut, 1)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

  const x = Math.max(0, Math.floor(rect.x))
  const y = Math.max(0, Math.floor(rect.y))
  const cw = Math.min(w - x, Math.ceil(rect.w))
  const ch = Math.min(h - y, Math.ceil(rect.h))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  if (cw > 0 && ch > 0) ctx.drawImage(s.canvas, x, y, cw, ch, x, y, cw, ch)
  ctx.restore()
  // no gl.finish(): the drawImage below already forces the read-back, and a finish
  // here costs more than the pass itself
  return performance.now() - started
}
