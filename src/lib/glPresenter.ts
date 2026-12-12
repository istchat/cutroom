import { buildLuts, curvesActive, type Curves } from './curves'

/**
 * The GL-backed present path: the frame is still drawn with the 2D renderer into
 * an offscreen canvas, then uploaded once and presented by a GL canvas with the
 * grade passes done in the shader. The point is that the visible surface is the
 * GL canvas, so nothing is ever copied back to a 2D canvas - that copy is what
 * made the first attempt at GPU curves slower than the CPU tables.
 *
 * It sits behind a switch: the 2D canvas stays the default and the fallback.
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
uniform float uCurves;
void main() {
  vec4 c = texture(uTex, vUv);
  if (uCurves > 0.5) {
    c.r = texture(uLut, vec2(c.r, 0.5)).r;
    c.g = texture(uLut, vec2(c.g, 0.5)).g;
    c.b = texture(uLut, vec2(c.b, 0.5)).b;
  }
  outColor = c;
}`

export class GlPresenter {
  readonly canvas: HTMLCanvasElement
  readonly source: HTMLCanvasElement
  private gl: WebGL2RenderingContext | null = null
  private program: WebGLProgram | null = null
  private tex: WebGLTexture | null = null
  private lut: WebGLTexture | null = null
  private uTex: WebGLUniformLocation | null = null
  private uLut: WebGLUniformLocation | null = null
  private uCurves: WebGLUniformLocation | null = null
  private lutKey = ''
  private ok = false

  constructor(width: number, height: number) {
    this.canvas = document.createElement('canvas')
    this.source = document.createElement('canvas')
    this.resize(width, height)
    this.init()
  }

  /** true when the GL path really is available; false means use the 2D canvas */
  get available() {
    return this.ok
  }

  resize(width: number, height: number) {
    this.canvas.width = width
    this.canvas.height = height
    this.source.width = width
    this.source.height = height
    if (this.gl) this.gl.viewport(0, 0, width, height)
  }

  private init() {
    const gl = this.canvas.getContext('webgl2', { premultipliedAlpha: false, alpha: true, preserveDrawingBuffer: true })
    if (!gl) return
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null
    }
    const vs = sh(gl.VERTEX_SHADER, VERT)
    const fs = sh(gl.FRAGMENT_SHADER, FRAG)
    if (!vs || !fs) return
    const program = gl.createProgram()!
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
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
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ] as [number, number][]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    const lut = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, lut)
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ] as [number, number][]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    this.gl = gl
    this.program = program
    this.tex = tex
    this.lut = lut
    this.uTex = gl.getUniformLocation(program, 'uTex')
    this.uLut = gl.getUniformLocation(program, 'uLut')
    this.uCurves = gl.getUniformLocation(program, 'uCurves')
    this.ok = true
  }

  private uploadLut(curves: Curves) {
    const gl = this.gl!
    const { r, g, b } = buildLuts(curves)
    const data = new Uint8Array(256 * 4)
    for (let i = 0; i < 256; i++) {
      data[i * 4] = r[i]
      data[i * 4 + 1] = g[i]
      data[i * 4 + 2] = b[i]
      data[i * 4 + 3] = 255
    }
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.lut)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, data)
  }

  /**
   * Draws with the caller's 2D work, then presents it through GL. Returns the
   * milliseconds the GL half took, or null when GL is not available.
   */
  present(draw: (ctx: CanvasRenderingContext2D) => void, curves?: Curves): number | null {
    const gl = this.gl
    if (!gl || !this.program) return null
    const ctx = this.source.getContext('2d')
    if (!ctx) return null
    const started = performance.now()
    draw(ctx)
    const useCurves = curvesActive(curves)
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.tex)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.source)
    if (useCurves) {
      const key = JSON.stringify([curves!.rgb, curves!.r, curves!.g, curves!.b])
      if (key !== this.lutKey) {
        this.uploadLut(curves!)
        this.lutKey = key
      }
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, this.lut)
    }
    gl.uniform1i(this.uTex, 0)
    gl.uniform1i(this.uLut, 1)
    gl.uniform1f(this.uCurves, useCurves ? 1 : 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    return performance.now() - started
  }
}
