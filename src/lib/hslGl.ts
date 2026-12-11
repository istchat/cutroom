import { HSL_RANGES, type HslSettings } from './hsl'

/**
 * The HSL pass on the GPU. One shader, used by the preview and by the exporter,
 * so what he sees on the timeline is what lands in the file.
 *
 * The CPU version in hsl.ts stays as the fallback for a browser without WebGL2;
 * it costs tens of milliseconds per 1080p frame and seconds per 4K frame, which
 * is why it is the fallback and not the path.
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
uniform float uMasterH;
uniform float uMasterS;
uniform float uMasterL;
uniform float uRangeH[8];
uniform float uRangeS[8];
uniform float uRangeL[8];
uniform float uCenter[8];

vec3 rgb2hsl(vec3 c) {
  float maxc = max(c.r, max(c.g, c.b));
  float minc = min(c.r, min(c.g, c.b));
  float l = (maxc + minc) * 0.5;
  float d = maxc - minc;
  if (d < 0.0001) return vec3(0.0, 0.0, l);
  float s = l > 0.5 ? d / (2.0 - maxc - minc) : d / (maxc + minc);
  float h;
  if (maxc == c.r) h = (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0);
  else if (maxc == c.g) h = (c.b - c.r) / d + 2.0;
  else h = (c.r - c.g) / d + 4.0;
  return vec3(h / 6.0, s, l);
}

float hue2rgb(float p, float q, float t) {
  if (t < 0.0) t += 1.0;
  if (t > 1.0) t -= 1.0;
  if (t < 1.0 / 6.0) return p + (q - p) * 6.0 * t;
  if (t < 0.5) return q;
  if (t < 2.0 / 3.0) return p + (q - p) * (2.0 / 3.0 - t) * 6.0;
  return p;
}

vec3 hsl2rgb(vec3 hsl) {
  float h = hsl.x;
  float s = hsl.y;
  float l = hsl.z;
  if (s <= 0.0) return vec3(l);
  float q = l < 0.5 ? l * (1.0 + s) : l + s - l * s;
  float p = 2.0 * l - q;
  return vec3(hue2rgb(p, q, h + 1.0 / 3.0), hue2rgb(p, q, h), hue2rgb(p, q, h - 1.0 / 3.0));
}

void main() {
  vec3 rgb = texture(uTex, vec2(vUv.x, 1.0 - vUv.y)).rgb;
  vec3 hsl = rgb2hsl(rgb);
  float dh = 0.0;
  float ds = 0.0;
  float dl = 0.0;
  if (hsl.y > 0.0001) {
    for (int i = 0; i < 8; i++) {
      float d = abs(hsl.x - uCenter[i]);
      if (d > 0.5) d = 1.0 - d;
      float w = d <= (1.0 / 12.0) ? 1.0 : (d >= (1.0 / 6.0) ? 0.0 : (1.0 / 6.0 - d) * 6.0);
      dh += uRangeH[i] * w;
      ds += uRangeS[i] * w;
      dl += uRangeL[i] * w;
    }
  }
  float h = fract(hsl.x + (dh + uMasterH) / 360.0);
  float s = clamp(hsl.y * (1.0 + ds) * (1.0 + uMasterS), 0.0, 1.0);
  float l = clamp(hsl.z + dl + uMasterL, 0.0, 1.0);
  outColor = vec4(hsl2rgb(vec3(h, s, l)), 1.0);
}`

interface GlState {
  canvas: HTMLCanvasElement
  gl: WebGL2RenderingContext
  program: WebGLProgram
  tex: WebGLTexture
  uniforms: Record<string, WebGLUniformLocation | null>
}

let state: GlState | null = null
let broken = false

function init(): GlState | null {
  if (state) return state
  if (broken) return null
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true })
    if (!gl) {
      broken = true
      return null
    }
    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!
      gl.shaderSource(sh, src)
      gl.compileShader(sh)
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader')
      return sh
    }
    const program = gl.createProgram()!
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT))
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'link')
    gl.useProgram(program)

    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(program, 'aPos')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)

    const uniforms: Record<string, WebGLUniformLocation | null> = {
      tex: gl.getUniformLocation(program, 'uTex'),
      masterH: gl.getUniformLocation(program, 'uMasterH'),
      masterS: gl.getUniformLocation(program, 'uMasterS'),
      masterL: gl.getUniformLocation(program, 'uMasterL'),
      rangeH: gl.getUniformLocation(program, 'uRangeH[0]'),
      rangeS: gl.getUniformLocation(program, 'uRangeS[0]'),
      rangeL: gl.getUniformLocation(program, 'uRangeL[0]'),
      center: gl.getUniformLocation(program, 'uCenter[0]'),
    }
    state = { canvas, gl, program, tex, uniforms }
    return state
  } catch {
    broken = true
    return null
  }
}

export function hslGpuAvailable(): boolean {
  return !!init()
}

/** Runs the HSL pass over the canvas in place. Returns milliseconds, or null when there is no WebGL2. */
export function hslPass(ctx: CanvasRenderingContext2D, hsl: HslSettings): number | null {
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

  const started = performance.now()
  gl.viewport(0, 0, w, h)
  gl.bindTexture(gl.TEXTURE_2D, s.tex)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas)
  gl.uniform1i(s.uniforms.tex, 0)
  gl.uniform1f(s.uniforms.masterH, (hsl.master.h / 100) * 30)
  gl.uniform1f(s.uniforms.masterS, hsl.master.s / 100)
  gl.uniform1f(s.uniforms.masterL, hsl.master.l / 200)
  gl.uniform1fv(s.uniforms.rangeH, HSL_RANGES.map((r) => (hsl.ranges[r.key].h / 100) * 30))
  gl.uniform1fv(s.uniforms.rangeS, HSL_RANGES.map((r) => hsl.ranges[r.key].s / 100))
  gl.uniform1fv(s.uniforms.rangeL, HSL_RANGES.map((r) => hsl.ranges[r.key].l / 200))
  gl.uniform1fv(s.uniforms.center, HSL_RANGES.map((r) => r.center / 360))
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  ctx.clearRect(0, 0, w, h)
  ctx.drawImage(s.canvas, 0, 0)
  ctx.restore()
  gl.finish()
  return performance.now() - started
}
