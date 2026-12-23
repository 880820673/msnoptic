import { BLEND_MODE_CODE, EyeGeometry, LensCalibration, RenderOptions } from './lens-types';

export type FrameSource = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;
export type LensTextureSource = HTMLImageElement | HTMLCanvasElement | ImageBitmap;

const VERTEX_SHADER = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uSource;
uniform sampler2D uLens;
uniform vec2 uResolution;
uniform float uOpacity;
uniform float uBlendMode;
uniform float uLimbusStrength;
uniform vec3 uLimbusColor;
uniform float uLimbusFeather;
uniform float uHighlight;
uniform float uSaturation;
uniform float uBrightness;
uniform float uPupilSoftness;
uniform vec2 uCenter[2];
uniform vec2 uAxisU[2];
uniform vec2 uAxisV[2];
uniform vec2 uRadii[2];
uniform float uPupil[2];
uniform vec2 uLid[2];
uniform float uEnabled[2];
uniform float uIrisLuma[2];
uniform float uAdaptive;

vec3 applySat(vec3 c, float s) {
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  return clamp(mix(vec3(l), c, s), 0.0, 1.0);
}

vec3 hardLight(vec3 base, vec3 top) {
  vec3 multiplied = 2.0 * base * top;
  vec3 screened = 1.0 - 2.0 * (1.0 - base) * (1.0 - top);
  return mix(multiplied, screened, step(vec3(0.5), top));
}

vec3 blendPix(vec3 base, vec3 top, float mode) {
  if (mode < 0.5) return top;
  if (mode < 1.5) return base * top;
  if (mode < 2.5) return 1.0 - (1.0 - base) * (1.0 - top);
  if (mode < 3.5) return hardLight(top, base);
  // Soft light (W3C compositing spec)
  vec3 d = mix(((16.0 * base - 12.0) * base + 4.0) * base, sqrt(base), step(vec3(0.25), base));
  vec3 low = base - (1.0 - 2.0 * top) * base * (1.0 - base);
  vec3 high = base + (2.0 * top - 1.0) * (d - base);
  return mix(low, high, step(vec3(0.5), top));
}

void main() {
  vec2 pix = vUv * uResolution;
  vec3 col = texture2D(uSource, vUv).rgb;
  float baseLuma = dot(col, vec3(0.299, 0.587, 0.114));
  float feather = max(uLimbusFeather, 0.02);

  for (int i = 0; i < 2; i++) {
    if (uEnabled[i] > 0.5) {
      vec2 d = pix - uCenter[i];
      float lx = dot(d, uAxisU[i]) / max(uRadii[i].x, 1.0);
      float ly = dot(d, uAxisV[i]) / max(uRadii[i].y, 1.0);
      float rho = length(vec2(lx, ly));
      // Strictly inside the limbus: no colour can bleed onto the sclera.
      float edge = 1.0 - smoothstep(1.0 - feather, 1.0, rho);
      if (edge > 0.002) {
        float pr = uPupil[i];
        float soft = max(uPupilSoftness, 0.005);
        float pupilMask = smoothstep(pr - soft, pr + soft, rho);
        float lidFade = 0.045;
        float lidMask = smoothstep(uLid[i].x - lidFade, uLid[i].x + lidFade, ly)
          * (1.0 - smoothstep(uLid[i].y - lidFade, uLid[i].y + lidFade, ly));
        vec2 tuv = clamp(vec2(0.5 + 0.5 * lx, 0.5 + 0.5 * ly), 0.0, 1.0);
        vec4 tex = texture2D(uLens, tuv);
        vec3 lensCol = applySat(clamp(tex.rgb * uBrightness, 0.0, 1.0), uSaturation);

        // Iris-adaptive optics (scientific model):
        // rho = linear reflectance of the wearer's natural iris (irisRho inside the loop).
        // A dark iris absorbs most of the
        // light that passes through the clear gaps of a printed lens, so the pigment needs slightly
        // more density and reads deeper; a light iris returns more light through those gaps, so
        // the same lens looks lighter and more pastel.
        float dark = 0.0;
        if (uAdaptive > 0.5) {
          float irisRho = clamp(uIrisLuma[i], 0.015, 0.8);
          float refRho = 0.16;
          dark = clamp((refRho - irisRho) / refRho, -0.85, 1.0);
          float toneGain = 1.0 + 0.14 * dark;
          float satGain = 1.0 + 0.10 * clamp(dark, -1.0, 0.6);
          lensCol = applySat(clamp(lensCol * toneGain, 0.0, 1.0), satGain);
        }

        // Preserve natural specular highlights and reflections on the cornea.
        float hl = smoothstep(0.62, 0.92, baseLuma);
        float cover = tex.a * edge * pupilMask * lidMask * uOpacity;
        if (uAdaptive > 0.5) cover *= 1.0 + 0.26 * dark;
        cover *= (1.0 - clamp(uHighlight, 0.0, 1.0) * hl);
        cover = clamp(cover, 0.0, 1.0);

        // Light returning from the iris travels through the clear lens twice (~T^2 = 0.90).
        float lensMask = edge * pupilMask * lidMask;
        vec3 baseCol = col;
        if (uAdaptive > 0.5) baseCol = col * mix(1.0, 0.90, lensMask);

        vec3 blended = blendPix(baseCol, lensCol, uBlendMode);
        col = mix(baseCol, blended, cover);

        // Additional limbal ring defined by the calibration profile.
        float ring = smoothstep(0.85, 0.975, rho) * edge * lidMask;
        float ringAmt = ring * clamp(uLimbusStrength, 0.0, 1.0) * (1.0 - 0.45 * uHighlight * hl);
        col = mix(col, uLimbusColor, clamp(ringAmt, 0.0, 1.0));
      }
    }
  }
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

interface UniformMap {
  [name: string]: WebGLUniformLocation | null;
}

function buildEyeUniforms(eyes: EyeGeometry[]): {
  centers: Float32Array;
  axisU: Float32Array;
  axisV: Float32Array;
  radii: Float32Array;
  pupil: Float32Array;
  lid: Float32Array;
  enabled: Float32Array;
  irisLuma: Float32Array;
} {
  const centers = new Float32Array(4);
  const axisU = new Float32Array(4);
  const axisV = new Float32Array(4);
  const radii = new Float32Array(4);
  const pupil = new Float32Array(2);
  const lid = new Float32Array(4);
  const enabled = new Float32Array(2);
  const irisLuma = new Float32Array(2);
  for (let i = 0; i < 2; i++) {
    const eye = eyes[i];
    if (!eye) {
      irisLuma[i] = 0.16;
      continue;
    }
    const cos = Math.cos(eye.rotation);
    const sin = Math.sin(eye.rotation);
    centers[i * 2] = eye.center.x;
    centers[i * 2 + 1] = eye.center.y;
    axisU[i * 2] = cos;
    axisU[i * 2 + 1] = sin;
    axisV[i * 2] = -sin;
    axisV[i * 2 + 1] = cos;
    radii[i * 2] = eye.radii.x;
    radii[i * 2 + 1] = eye.radii.y;
    pupil[i] = eye.pupilRadiusRatio;
    lid[i * 2] = eye.lidTop;
    lid[i * 2 + 1] = eye.lidBottom;
    enabled[i] = 1;
    irisLuma[i] = typeof eye.irisLuminance === 'number' ? eye.irisLuminance : 0.16;
  }
  return { centers, axisU, axisV, radii, pupil, lid, enabled, irisLuma };
}

/** Lens response to the natural iris reflectance, mirrored between the WebGL and 2D backends. */
function irisAdaptation(eye: EyeGeometry, adaptive: boolean): { dark: number; toneGain: number; satGain: number; coverGain: number } {
  if (!adaptive) return { dark: 0, toneGain: 1, satGain: 1, coverGain: 1 };
  const rho = Math.min(0.8, Math.max(0.015, typeof eye.irisLuminance === 'number' ? eye.irisLuminance : 0.16));
  const dark = Math.min(1, Math.max(-0.85, (0.16 - rho) / 0.16));
  return {
    dark,
    toneGain: 1 + 0.14 * dark,
    satGain: 1 + 0.1 * Math.min(0.6, Math.max(-1, dark)),
    coverGain: 1 + 0.26 * dark
  };
}

/**
 * Layered contact-lens renderer.
 *
 * Primary backend is WebGL (single fullscreen pass, both eyes, per-pixel blend
 * modes, pupil hole, eyelid clipping, limbal ring and highlight preservation).
 * If WebGL or shader compilation fails it transparently falls back to a
 * Canvas2D compositing implementation with the same geometric contract.
 */
export class LensRenderer {
  canvas: HTMLCanvasElement;
  backend: 'webgl' | '2d' = '2d';
  fallbackReason = '';
  /** Called if the backing canvas element had to be replaced (WebGL -> 2D downgrade). */
  onCanvasReplaced: ((canvas: HTMLCanvasElement) => void) | null = null;

  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private uniforms: UniformMap = {};
  private sourceTexture: WebGLTexture | null = null;
  private lensTexture: WebGLTexture | null = null;
  private lastLensSource: LensTextureSource | null = null;
  private quadBuffer: WebGLBuffer | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private width = 0;
  private height = 0;

  constructor(width = 2, height = 2) {
    this.canvas = this.createWebGLCanvas(width, height);
    if (!this.gl) {
      this.setup2d(width, height);
    }
    this.resize(width, height);
  }

  private createWebGLCanvas(width: number, height: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    let gl: WebGLRenderingContext | null = null;
    try {
      gl = canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
        preserveDrawingBuffer: true
      }) as WebGLRenderingContext | null;
    } catch (err) {
      this.fallbackReason = 'webgl-unavailable';
      gl = null;
    }
    if (!gl) {
      if (!this.fallbackReason) this.fallbackReason = 'webgl-unavailable';
      return canvas;
    }
    try {
      this.initWebGL(gl);
      this.gl = gl;
      this.backend = 'webgl';
    } catch (err) {
      this.fallbackReason = err instanceof Error ? err.message : 'webgl-init-failed';
      this.gl = null;
      this.program = null;
      // A canvas that already handed out a WebGL context cannot return a 2D one.
      return document.createElement('canvas');
    }
    return canvas;
  }

  private compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('shader-create-failed');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) || 'shader-compile-failed';
      gl.deleteShader(shader);
      throw new Error(log.trim());
    }
    return shader;
  }

  private initWebGL(gl: WebGLRenderingContext): void {
    const vs = this.compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = this.compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    const program = gl.createProgram();
    if (!program) throw new Error('program-create-failed');
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) || 'program-link-failed';
      gl.deleteProgram(program);
      throw new Error(log.trim());
    }
    this.program = program;
    gl.useProgram(program);

    const names = [
      'uSource',
      'uLens',
      'uResolution',
      'uOpacity',
      'uBlendMode',
      'uLimbusStrength',
      'uLimbusColor',
      'uLimbusFeather',
      'uHighlight',
      'uSaturation',
      'uBrightness',
      'uPupilSoftness',
      'uCenter[0]',
      'uAxisU[0]',
      'uAxisV[0]',
      'uRadii[0]',
      'uPupil[0]',
      'uLid[0]',
      'uEnabled[0]',
      'uIrisLuma[0]',
      'uAdaptive'
    ];
    for (const name of names) {
      this.uniforms[name] = gl.getUniformLocation(program, name);
    }

    const buffer = gl.createBuffer();
    if (!buffer) throw new Error('buffer-create-failed');
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    this.quadBuffer = buffer;

    this.sourceTexture = this.createTexture(gl);
    this.lensTexture = this.createTexture(gl);
    gl.uniform1i(this.uniforms['uSource'], 0);
    gl.uniform1i(this.uniforms['uLens'], 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 1);
  }

  private createTexture(gl: WebGLRenderingContext): WebGLTexture {
    const tex = gl.createTexture();
    if (!tex) throw new Error('texture-create-failed');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  }

  private setup2d(width: number, height: number): void {
    this.backend = '2d';
    this.gl = null;
    this.program = null;
    this.canvas.width = width;
    this.canvas.height = height;
    const ctx = this.canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('canvas-2d-unavailable');
    this.ctx2d = ctx;
  }

  resize(width: number, height: number): void {
    const w = Math.max(2, Math.round(width));
    const h = Math.max(2, Math.round(height));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.width = w;
    this.height = h;
  }

  /**
   * Renders the source frame with the lens overlay for both eyes.
   * @param eyes up to two eyes in source pixel coordinates
   */
  render(
    source: FrameSource,
    width: number,
    height: number,
    eyes: EyeGeometry[],
    lensTexture: LensTextureSource | null,
    options: RenderOptions
  ): void {
    this.resize(width, height);
    if (this.backend === 'webgl' && this.gl && this.program) {
      try {
        this.renderWebGL(source, eyes, lensTexture, options);
        return;
      } catch (err) {
        // Runtime GL failure: permanently downgrade for this session.
        this.fallbackReason = err instanceof Error ? err.message : 'webgl-runtime-failed';
        this.teardownWebGL();
        // A canvas that already exposed a WebGL context cannot hand out a 2D one.
        this.canvas = document.createElement('canvas');
        this.setup2d(this.width, this.height);
        if (this.onCanvasReplaced) this.onCanvasReplaced(this.canvas);
      }
    }
    this.render2D(source, eyes, lensTexture, options);
  }

  private teardownWebGL(): void {
    const gl = this.gl;
    if (gl) {
      try {
        if (this.sourceTexture) gl.deleteTexture(this.sourceTexture);
        if (this.lensTexture) gl.deleteTexture(this.lensTexture);
        if (this.quadBuffer) gl.deleteBuffer(this.quadBuffer);
        if (this.program) gl.deleteProgram(this.program);
      } catch {
        // Ignore cleanup failures on a dead context.
      }
    }
    this.gl = null;
    this.program = null;
    this.sourceTexture = null;
    this.lensTexture = null;
    this.quadBuffer = null;
    this.lastLensSource = null;
  }

  private renderWebGL(
    source: FrameSource,
    eyes: EyeGeometry[],
    lensTexture: LensTextureSource | null,
    options: RenderOptions
  ): void {
    const cal = options.calibration;
    const gl = this.gl;
    const program = this.program;
    if (!gl || !program || !this.sourceTexture || !this.lensTexture) return;
    gl.useProgram(program);
    gl.viewport(0, 0, this.width, this.height);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.lensTexture);
    if (lensTexture && lensTexture !== this.lastLensSource) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, lensTexture);
      this.lastLensSource = lensTexture;
    }

    const u = this.uniforms;
    const eye = buildEyeUniforms(eyes);
    gl.uniform2f(u['uResolution'], this.width, this.height);
    gl.uniform1f(u['uOpacity'], cal.opacity);
    gl.uniform1f(u['uBlendMode'], BLEND_MODE_CODE[cal.blendMode] ?? 0);
    gl.uniform1f(u['uLimbusStrength'], cal.limbusStrength);
    gl.uniform3f(u['uLimbusColor'], cal.limbusColor[0], cal.limbusColor[1], cal.limbusColor[2]);
    gl.uniform1f(u['uLimbusFeather'], cal.limbusFeather);
    gl.uniform1f(u['uHighlight'], cal.highlightPreserve);
    gl.uniform1f(u['uSaturation'], cal.saturation);
    gl.uniform1f(u['uBrightness'], cal.brightness);
    gl.uniform1f(u['uPupilSoftness'], cal.pupilSoftness);
    gl.uniform2fv(u['uCenter[0]'], eye.centers);
    gl.uniform2fv(u['uAxisU[0]'], eye.axisU);
    gl.uniform2fv(u['uAxisV[0]'], eye.axisV);
    gl.uniform2fv(u['uRadii[0]'], eye.radii);
    gl.uniform1fv(u['uPupil[0]'], eye.pupil);
    gl.uniform2fv(u['uLid[0]'], eye.lid);
    gl.uniform1fv(u['uEnabled[0]'], eye.enabled);
    gl.uniform1fv(u['uIrisLuma[0]'], eye.irisLuma);
    gl.uniform1f(u['uAdaptive'], options.adaptiveIris === false ? 0 : 1);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private render2D(
    source: FrameSource,
    eyes: EyeGeometry[],
    lensTexture: LensTextureSource | null,
    options: RenderOptions
  ): void {
    const cal = options.calibration;
    const adaptive = options.adaptiveIris !== false;
    const ctx = this.ctx2d;
    if (!ctx) return;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(source, 0, 0, this.width, this.height);
    ctx.restore();

    if (!lensTexture) return;
    // Canvas2D supports the W3C blend mode names directly.
    const blend: GlobalCompositeOperation =
      cal.blendMode === 'normal' ? 'source-over' : (cal.blendMode as GlobalCompositeOperation);

    for (const eye of eyes) {
      const adapt = irisAdaptation(eye, adaptive);
      ctx.save();
      ctx.translate(eye.center.x, eye.center.y);
      ctx.rotate(eye.rotation);
      ctx.scale(eye.radii.x, eye.radii.y);

      // Limbus ellipse ∩ eyelid band ∩ (outside pupil).
      ctx.beginPath();
      ctx.ellipse(0, 0, 1, 1, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.beginPath();
      ctx.rect(-1.2, eye.lidTop, 2.4, eye.lidBottom - eye.lidTop);
      ctx.clip();
      ctx.beginPath();
      ctx.rect(-2, -2, 4, 4);
      ctx.arc(0, 0, eye.pupilRadiusRatio + cal.pupilSoftness * 0.4, 0, Math.PI * 2, false);
      ctx.clip('evenodd');

      // The lens texture covers the [-1, 1] square around the limbus.
      // A radial gradient approximates the soft limbus edge inside the clip.
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, cal.opacity * adapt.coverGain));
      ctx.globalCompositeOperation = blend;
      if (adapt.dark !== 0) {
        ctx.filter = `brightness(${adapt.toneGain.toFixed(3)}) saturate(${adapt.satGain.toFixed(3)})`;
      }
      ctx.drawImage(lensTexture, -1, -1, 2, 2);
      ctx.restore();

      // Limbal ring overlay.
      if (cal.limbusStrength > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, cal.limbusStrength));
        ctx.globalCompositeOperation = 'source-over';
        const ring = ctx.createRadialGradient(0, 0, 0.84, 0, 0, 1);
        const [r, g, b] = cal.limbusColor;
        const rgb = `${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)}`;
        ring.addColorStop(0, `rgba(${rgb},0)`);
        ring.addColorStop(0.6, `rgba(${rgb},0.45)`);
        ring.addColorStop(1, `rgba(${rgb},0.95)`);
        ctx.fillStyle = ring;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  dispose(): void {
    this.teardownWebGL();
    this.ctx2d = null;
  }
}
