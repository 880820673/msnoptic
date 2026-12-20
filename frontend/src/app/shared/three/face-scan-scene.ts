import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FrameDesign, LensKind } from './frame-designs';
import { GlassesModel, applyLensKind, buildGlassesModel, removeModel } from './frame-geometry';

export interface FaceScanData {
  /** 468 MediaPipe face landmarks in image-normalised coordinates. */
  landmarks: { x: number; y: number; z: number }[];
  /** Captured frame used as the face texture (same orientation as the landmarks). */
  texture: HTMLCanvasElement;
  /** Width / height ratio of the captured frame. */
  aspect: number;
  /** Optional person matte (alpha = hair/skin/clothes) used to cut the hair shell out of the frame. */
  mask?: HTMLCanvasElement | null;
}

export interface FaceScanSceneOptions {
  canvas: HTMLCanvasElement;
  scan: FaceScanData;
  design: FrameDesign;
  lens?: LensKind;
  autoRotate?: boolean;
  frameScale?: number;
  reducedMotion?: boolean;
}

/** Real-world width of the glasses model in scene units. */
const MODEL_WIDTH = 4.3;
/** Exaggerates MediaPipe's relative z values so facial relief reads clearly in 3D. */
const DEPTH_BOOST = 1.35;
/** Scales landmark depth into face-relief units and caps the nose/brow protrusion. */
const RELIEF_SCALE = 0.45;
const RELIEF_MAX = 0.4;
/** MediaPipe face-oval landmark ring (the outer boundary of the reconstructed face skin). */
const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149,
  150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109
];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/**
 * Renders the face mesh reconstructed from a MediaPipe scan with a 3D frame fitted on it.
 */
export class FaceScanScene {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private head = new THREE.Group();
  private glasses: GlassesModel = null;
  private glassesBaseScale = 1;
  private disposables: { dispose: () => void }[] = [];
  private envTarget: THREE.WebGLRenderTarget = null;

  private scan: FaceScanData;
  private design: FrameDesign;
  private lens: LensKind;
  private autoRotate: boolean;
  private frameScale: number;
  private reduced: boolean;

  private raf = 0;
  private running = true;
  private disposed = false;
  private w = 0;
  private h = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;

  private viewYaw = 0;
  private viewPitch = 0;
  private userYaw = 0;
  private userPitch = 0;
  private interacted = false;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;

  private resizeObserver: ResizeObserver = null;
  private rawX: (i: number) => number;
  private rawY: (i: number) => number;
  private rawZ: (i: number) => number;
  private offsetX = 0;
  private offsetY = 0;
  private offsetZ = 0;
  private unit = 1;
  private planeIntercept = 0;
  private planeSlopeX = 0;
  private planeSlopeY = 0;
  private reliefN = new Float32Array(0);
  private frameCx = 0;
  private frameCy = 0;
  private frameHalfW = 1.3;
  private frameHalfH = 1.6;

  constructor(opts: FaceScanSceneOptions) {
    this.canvas = opts.canvas;
    this.scan = opts.scan;
    this.design = opts.design;
    this.lens = opts.lens || 'clear';
    this.autoRotate = opts.autoRotate !== false;
    this.reduced = !!opts.reducedMotion;
    this.frameScale = opts.frameScale ?? 100;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.scene.background = new THREE.Color(0xf1ebe2);

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
    this.setupEnvironment();
    this.setupLights();
    this.head.rotation.order = 'YXZ';
    this.scene.add(this.head);

    this.buildFace();
    this.buildGlasses();
    this.bindEvents();

    this.resize();
    this.raf = requestAnimationFrame(this.tick);
  }

  private setupEnvironment(): void {
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new RoomEnvironment();
      this.envTarget = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = this.envTarget.texture;
      pmrem.dispose();
    } catch {
      this.scene.environment = null;
    }
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xffffff, 0xd8d5cd, 1.1);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.9);
    key.position.set(3.5, 4.5, 6.5);
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xfff4e6, 1.0);
    fill.position.set(-5.5, 1.2, 4.5);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffffff, 0.65);
    rim.position.set(0, -2, -5);
    this.scene.add(rim);
  }

  private buildFace(): void {
    const lm = this.scan.landmarks;
    if (!lm || lm.length < 400) throw new Error('scan-landmarks-missing');
    const n = lm.length;
    const aspect = this.scan.aspect || 0.8;

    this.rawX = (i: number) => lm[i].x * aspect;
    this.rawY = (i: number) => -lm[i].y;

    this.offsetX = this.rawX(168);
    this.offsetY = this.rawY(168);
    const eyeDist = Math.hypot(this.rawX(33) - this.rawX(263), this.rawY(33) - this.rawY(263));
    this.unit = Math.max(0.02, eyeDist);

    // MediaPipe's per-landmark depth is noisy around the cheeks and jaw, so fit a smooth
    // head plane through the face-oval landmarks (captures head turn/tilt) and keep only
    // positive, clamped relief (nose, brow, lips, chin) on top of it. Negative relief is
    // dropped entirely, so dents or sunken spots cannot appear.
    let s1 = 0;
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let sxy = 0;
    let syy = 0;
    let sz = 0;
    let sxz = 0;
    let syz = 0;
    for (const idx of FACE_OVAL) {
      const x = this.rawX(idx) - this.offsetX;
      const y = this.rawY(idx) - this.offsetY;
      const z = -lm[idx].z * aspect * DEPTH_BOOST;
      s1++;
      sx += x;
      sy += y;
      sxx += x * x;
      sxy += x * y;
      syy += y * y;
      sz += z;
      sxz += x * z;
      syz += y * z;
    }
    // Solve the 3x3 normal equations for z = a + b*x + c*y.
    const pm = [
      [s1, sx, sy, sz],
      [sx, sxx, sxy, sxz],
      [sy, sxy, syy, syz]
    ];
    for (let col = 0; col < 3; col++) {
      let piv = col;
      for (let r = col + 1; r < 3; r++) {
        if (Math.abs(pm[r][col]) > Math.abs(pm[piv][col])) piv = r;
      }
      const tmp = pm[col];
      pm[col] = pm[piv];
      pm[piv] = tmp;
      const d = pm[col][col] || 1e-9;
      for (let c2 = col; c2 < 4; c2++) pm[col][c2] /= d;
      for (let r = 0; r < 3; r++) {
        if (r === col) continue;
        const factor = pm[r][col];
        for (let c2 = col; c2 < 4; c2++) pm[r][c2] -= factor * pm[col][c2];
      }
    }
    const pa = pm[0][3];
    const pb = clamp(pm[1][3], -0.14, 0.14);
    const pc = clamp(pm[2][3], -0.14, 0.14);
    const plane = (x: number, y: number): number => pa + pb * x + pc * y;
    const zSmooth = new Float64Array(n);
    const relUnits = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const pz = plane(this.rawX(i), this.rawY(i));
      const rel = clamp(((-lm[i].z * aspect * DEPTH_BOOST - pz) / this.unit) * RELIEF_SCALE, 0, RELIEF_MAX);
      relUnits[i] = rel;
      zSmooth[i] = pz + rel * this.unit;
    }
    this.reliefN = relUnits;
    this.rawZ = (i: number) => zSmooth[i];
    this.offsetZ = this.rawZ(168);
    this.planeIntercept = (pa + pb * this.offsetX + pc * this.offsetY - this.offsetZ) / this.unit;
    this.planeSlopeX = pb;
    this.planeSlopeY = pc;

    // Bounds of the whole captured frame in face units, so the camera can show the full
    // head, hair and neck/shoulders instead of cropping the forehead.
    const frameMinX = (0 - this.offsetX) / this.unit;
    const frameMaxX = (aspect - this.offsetX) / this.unit;
    const frameMinY = (-1 - this.offsetY) / this.unit;
    const frameMaxY = (0 - this.offsetY) / this.unit;
    this.frameCx = (frameMinX + frameMaxX) / 2;
    this.frameCy = (frameMinY + frameMaxY) / 2;
    this.frameHalfW = (frameMaxX - frameMinX) / 2;
    this.frameHalfH = (frameMaxY - frameMinY) / 2;

    this.buildPortraitBust();
  }

  /**
   * Builds the 3D portrait bust from the captured frame as one continuous photo-textured
   * surface cut out with the person matte (hair, ears, neck, shoulders and clothes). Inside
   * the face oval the surface is lifted by the smooth 3D relief from the landmarks (nose,
   * brow, lips, chin) so the face has real volume when rotated; everything beyond the oval
   * bends backwards like hair falling over the ears.
   */
  private buildPortraitBust(): void {
    const lm = this.scan.landmarks;
    const texture = this.scan.texture;
    if (!lm || !texture || !this.rawX) return;
    const aspect = this.scan.aspect || 0.8;
    const imgW = texture.width;
    const imgH = texture.height;
    if (!imgW || !imgH) return;

    // Face-oval ring in pixel space; its radial distance bends hair, neck and shoulders back.
    const ring = FACE_OVAL.map((i) => ({ px: lm[i].x * imgW, py: lm[i].y * imgH }));
    const rn = ring.length;
    let cxPx = 0;
    let cyPx = 0;
    for (const p of ring) {
      cxPx += p.px;
      cyPx += p.py;
    }
    cxPx /= rn;
    cyPx /= rn;
    const pxPerUnit = imgH * this.unit;

    // Smooth 3D face relief: landmark positions with their positive clamped relief,
    // blended with a compact inverse-distance kernel (no per-landmark spikes).
    const lmCount = lm.length;
    const lx = new Float32Array(lmCount);
    const ly = new Float32Array(lmCount);
    for (let i = 0; i < lmCount; i++) {
      const p = this.facePoint(i);
      lx[i] = p.x;
      ly[i] = p.y;
    }
    const relief = this.reliefN;
    const reliefR = 0.5;
    const reliefR2 = reliefR * reliefR;
    const reliefAt = (nx: number, ny: number): number => {
      let wsum = 0;
      let vsum = 0;
      for (let i = 0; i < lmCount; i++) {
        const dx = nx - lx[i];
        const dy = ny - ly[i];
        const d2 = dx * dx + dy * dy;
        if (d2 > reliefR2) continue;
        const t = 1 - Math.sqrt(d2) / reliefR;
        const w = t * t * t;
        wsum += w;
        vsum += w * relief[i];
      }
      return wsum > 1e-6 ? vsum / wsum : 0;
    };

    const cols = 104;
    const rows = 132;
    const positions = new Float32Array((cols + 1) * (rows + 1) * 3);
    const uvs = new Float32Array((cols + 1) * (rows + 1) * 2);
    for (let gy = 0; gy <= rows; gy++) {
      const vImg = gy / rows;
      const py = vImg * imgH;
      const rawY = -vImg;
      for (let gx = 0; gx <= cols; gx++) {
        const u = gx / cols;
        const px = u * imgW;
        const rawX = u * aspect;
        const nx = (rawX - this.offsetX) / this.unit;
        const ny = (rawY - this.offsetY) / this.unit;

        // Radial distance (in face units) from the face-oval ring along this pixel's ray.
        const dx = px - cxPx;
        const dy = py - cyPx;
        const len = Math.hypot(dx, dy);
        let distNorm = 0;
        if (len > 1e-6) {
          let bestT = Infinity;
          for (let k = 0; k < rn; k++) {
            const a = ring[k];
            const b = ring[(k + 1) % rn];
            const ex = b.px - a.px;
            const ey = b.py - a.py;
            const den = dx * ey - dy * ex;
            if (Math.abs(den) < 1e-9) continue;
            const t = ((a.px - cxPx) * ey - (a.py - cyPx) * ex) / den;
            const s = ((a.px - cxPx) * dy - (a.py - cyPx) * dx) / den;
            if (t > 0 && s >= -1e-4 && s <= 1 + 1e-4 && t < bestT) bestT = t;
          }
          distNorm = isFinite(bestT) ? ((bestT - 1) * len) / pxPerUnit : clamp(len / pxPerUnit, 0, 2);
        }

        const planeZ = this.planeIntercept + this.planeSlopeX * nx + this.planeSlopeY * ny;
        let z = planeZ;
        if (distNorm < 0) {
          // Fade the relief to zero at the face-oval edge so the face meets the hair and
          // neck seamlessly, and lift nose/brow/lips/chin toward the camera inside it.
          const inside = clamp(-distNorm / 0.22, 0, 1);
          const win = inside * inside * (3 - 2 * inside);
          z += reliefAt(nx, ny) * win;
        } else {
          const t = clamp(distNorm / 1.5, 0, 1);
          const bend = t * t * (3 - 2 * t);
          z -= 0.95 * bend + Math.max(0, distNorm - 1.5) * 0.15;
        }
        const slot = gy * (cols + 1) + gx;
        positions[slot * 3] = nx;
        positions[slot * 3 + 1] = ny;
        positions[slot * 3 + 2] = z;
        uvs[slot * 2] = u;
        uvs[slot * 2 + 1] = 1 - vImg;
      }
    }
    const indices: number[] = [];
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const a = gy * (cols + 1) + gx;
        const b = a + 1;
        const c = a + (cols + 1);
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    // The face is part of the same photo sheet, so no cut-out or second mesh is needed.
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = imgW;
    maskCanvas.height = imgH;
    const mctx = maskCanvas.getContext('2d');
    if (!mctx) return;
    mctx.drawImage(texture, 0, 0, imgW, imgH);

    // Person matte as a float alpha map, smoothed with a separable box blur (two passes)
    // so the low-resolution segmentation block edges turn into a soft, continuous cut-out.
    let personAlpha: Float32Array = null;
    const person = this.scan.mask;
    if (person && person.width && person.height) {
      try {
        const pc = document.createElement('canvas');
        pc.width = imgW;
        pc.height = imgH;
        const pctx = pc.getContext('2d');
        if (pctx) {
          pctx.drawImage(person, 0, 0, imgW, imgH);
          const raw = pctx.getImageData(0, 0, imgW, imgH).data;
          const count = imgW * imgH;
          let cur = new Float32Array(count);
          for (let i = 0; i < count; i++) {
            cur[i] = (raw[i * 4] * raw[i * 4 + 3]) / (255 * 255);
          }
          const tmp = new Float32Array(count);
          const radius = Math.max(2, Math.round(imgW * 0.014));
          const blurPass = (src: Float32Array, dst: Float32Array, horizontal: boolean): void => {
            const lineLen = horizontal ? imgW : imgH;
            const lines = horizontal ? imgH : imgW;
            for (let l = 0; l < lines; l++) {
              const base = horizontal ? l * imgW : l;
              const step = horizontal ? 1 : imgW;
              let sum = 0;
              const win = radius * 2 + 1;
              for (let k = -radius; k <= radius; k++) {
                sum += src[base + clamp(k, 0, lineLen - 1) * step];
              }
              for (let p = 0; p < lineLen; p++) {
                dst[base + p * step] = sum / win;
                const addIdx = clamp(p + radius + 1, 0, lineLen - 1);
                const subIdx = clamp(p - radius, 0, lineLen - 1);
                sum += src[base + addIdx * step] - src[base + subIdx * step];
              }
            }
          };
          for (let pass = 0; pass < 2; pass++) {
            blurPass(cur, tmp, true);
            blurPass(tmp, cur, false);
          }
          personAlpha = cur;
        }
      } catch {
        personAlpha = null;
      }
    }

    let halfWPx = 0;
    let upPx = 0;
    let downPx = 0;
    for (const p of ring) {
      halfWPx = Math.max(halfWPx, Math.abs(p.px - cxPx));
      upPx = Math.max(upPx, cyPx - p.py);
      downPx = Math.max(downPx, p.py - cyPx);
    }

    try {
      const frame = mctx.getImageData(0, 0, imgW, imgH);
      const data = frame.data;
      const edgeX = Math.max(1, imgW * 0.03);
      const edgeY = Math.max(1, imgH * 0.03);
      for (let y = 0; y < imgH; y++) {
        const fadeY = clamp(Math.min(y, imgH - 1 - y) / edgeY, 0, 1);
        const eyNorm = (y - cyPx) / Math.max(1, (y < cyPx ? upPx : downPx) * 2.4);
        const ey2 = eyNorm * eyNorm;
        for (let x = 0; x < imgW; x++) {
          const idx = (y * imgW + x) * 4;
          let a: number;
          if (personAlpha) {
            const pa = personAlpha[y * imgW + x];
            const fadeE = Math.min(fadeY, clamp(Math.min(x, imgW - 1 - x) / edgeX, 0, 1));
            a = clamp((pa - 0.08) / 0.84, 0, 1) * fadeE;
          } else {
            const ex = (x - cxPx) / Math.max(1, halfWPx * 2.4);
            const d = Math.sqrt(ex * ex + ey2);
            let base = 0;
            if (d <= 0.72) base = 1;
            else if (d < 1) {
              const t = (1 - d) / 0.28;
              base = t * t * (3 - 2 * t);
            }
            a = base;
          }
          data[idx + 3] = Math.round(clamp(a, 0, 1) * 255);
        }
      }
      mctx.putImageData(frame, 0, 0);
    } catch {
      // Pixel access unavailable: keep the cut-out with the original alpha.
    }

    const maskTex = new THREE.CanvasTexture(maskCanvas);
    maskTex.colorSpace = THREE.SRGBColorSpace;
    maskTex.generateMipmaps = false;
    maskTex.minFilter = THREE.LinearFilter;
    maskTex.magFilter = THREE.LinearFilter;
    maskTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    const mat = new THREE.MeshBasicMaterial({
      map: maskTex,
      transparent: true,
      alphaTest: 0.01,
      side: THREE.DoubleSide,
      toneMapped: false
    });

    this.disposables.push(geo, mat, maskTex);
    const bust = new THREE.Mesh(geo, mat);
    bust.renderOrder = -1;
    this.head.add(bust);
  }

  private facePoint(i: number): { x: number; y: number; z: number } {
    return {
      x: (this.rawX(i) - this.offsetX) / this.unit,
      y: (this.rawY(i) - this.offsetY) / this.unit,
      z: (this.rawZ(i) - this.offsetZ) / this.unit
    };
  }

  private buildGlasses(): void {
    if (this.glasses) {
      removeModel(this.glasses);
      this.glasses = null;
    }
    if (!this.rawX) return;

    const model = buildGlassesModel(this.design);
    applyLensKind(model, this.lens);

    const e1 = this.facePoint(33);
    const e2 = this.facePoint(263);
    const inner1 = this.facePoint(133);
    const inner2 = this.facePoint(362);
    const ipd = Math.hypot(e2.x - e1.x, e2.y - e1.y, e2.z - e1.z) || 1;
    const eyeX = (e1.x + e2.x) / 2;
    const eyeY = (e1.y + e2.y + inner1.y + inner2.y) / 4;
    const eyeZ = Math.max(e1.z, e2.z, inner1.z, inner2.z, this.facePoint(168).z);

    this.glassesBaseScale = (ipd * 1.5) / MODEL_WIDTH;
    const scale = this.glassesBaseScale * (this.frameScale / 100);
    model.group.scale.setScalar(scale);

    // Least-squares line through the four eye corners gives a stable tilt; single outer
    // corners jump around with head yaw and made the frame look crooked.
    const corners = [e1, inner1, inner2, e2];
    let mx = 0;
    let my = 0;
    for (const c of corners) {
      mx += c.x;
      my += c.y;
    }
    mx /= corners.length;
    my /= corners.length;
    let sxx = 0;
    let sxy = 0;
    for (const c of corners) {
      sxx += (c.x - mx) * (c.x - mx);
      sxy += (c.x - mx) * (c.y - my);
    }
    const roll = clamp(sxx > 1e-6 ? Math.atan2(sxy, sxx) : 0, -0.14, 0.14) * 0.75;
    const yaw = clamp(-Math.atan(this.planeSlopeX), -0.1, 0.1);
    model.group.position.set(eyeX, eyeY + ipd * 0.03, eyeZ + ipd * 0.06);
    model.group.rotation.order = 'YXZ';
    model.group.rotation.set(0, yaw, roll);

    this.glasses = model;
    model.group.visible = this.showGlasses;
    this.head.add(model.group);
  }

  private showGlasses = true;

  setShowGlasses(v: boolean): void {
    this.showGlasses = v;
    if (this.glasses) {
      this.glasses.group.visible = v;
      this.renderNow();
    }
  }

  setDesign(design: FrameDesign): void {
    this.design = design;
    this.buildGlasses();
    this.renderNow();
  }

  setLens(kind: LensKind): void {
    this.lens = kind;
    if (this.glasses) applyLensKind(this.glasses, kind);
    this.renderNow();
  }

  setFrameScale(percent: number): void {
    this.frameScale = clamp(percent, 70, 140);
    if (this.glasses && this.glassesBaseScale) {
      this.glasses.group.scale.setScalar(this.glassesBaseScale * (this.frameScale / 100));
      this.renderNow();
    }
  }

  setAutoRotate(v: boolean): void {
    this.autoRotate = v;
    if (v) this.interacted = false;
  }

  setRunning(v: boolean): void {
    this.running = v;
    if (v) this.clock.getDelta();
  }

  resetView(): void {
    this.userYaw = 0;
    this.userPitch = 0;
    this.viewYaw = 0;
    this.viewPitch = 0;
    this.interacted = false;
    this.renderNow();
  }

  snapshot(): string | null {
    if (this.disposed) return null;
    try {
      this.renderer.render(this.scene, this.camera);
      return this.canvas.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  private renderNow(): void {
    if (!this.disposed) this.renderer.render(this.scene, this.camera);
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.dragging = true;
    this.interacted = true;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.canvas.style.cursor = 'grabbing';
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    // Keep rotation within the range where the reconstructed bust stays solid (front to ear view).
    this.userYaw = clamp(this.userYaw + dx * 0.0085, -0.8, 0.8);
    this.userPitch = clamp(this.userPitch + dy * 0.006, -0.2, 0.2);
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.dragging) return;
    this.dragging = false;
    this.canvas.style.cursor = 'grab';
    try {
      if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  private bindEvents(): void {
    this.canvas.style.touchAction = 'none';
    this.canvas.style.cursor = 'grab';
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('lostpointercapture', this.onPointerUp);
    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas.parentElement);
    }
    window.addEventListener('resize', this.resize);
  }

  private resize = (): void => {
    if (this.disposed) return;
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = Math.max(1, Math.floor(parent.clientWidth));
    const h = Math.max(1, Math.floor(parent.clientHeight));
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.renderer.setSize(w, h, false);

    const aspect = w / h;
    this.camera.aspect = aspect;
    const tanHalf = Math.tan((this.camera.fov * Math.PI) / 360);
    const halfW = this.frameHalfW + 0.1;
    const halfH = this.frameHalfH + 0.1;
    const dist = Math.max(3.2, halfW / (tanHalf * aspect), halfH / tanHalf);
    this.camera.position.set(this.frameCx, this.frameCy, dist);
    this.camera.lookAt(this.frameCx, this.frameCy, 0);
    this.camera.updateProjectionMatrix();
    this.renderNow();
  };

  private tick = (): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    if (!this.running) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    let targetYaw = this.userYaw;
    let targetPitch = this.userPitch;
    if (this.autoRotate && !this.interacted && !this.reduced) {
      targetYaw = Math.sin(this.elapsed * 0.45) * 0.42;
      targetPitch = Math.sin(this.elapsed * 0.3) * 0.03;
    }
    const k = Math.min(1, dt * 8);
    this.viewYaw += (targetYaw - this.viewYaw) * k;
    this.viewPitch += (targetPitch - this.viewPitch) * k;
    this.head.rotation.set(this.viewPitch, this.viewYaw, 0);
    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('lostpointercapture', this.onPointerUp);
    window.removeEventListener('resize', this.resize);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.glasses) {
      removeModel(this.glasses);
      this.glasses = null;
    }
    this.disposables.forEach((d) => {
      try {
        d.dispose();
      } catch {
        // ignore
      }
    });
    this.disposables = [];
    if (this.envTarget) {
      this.envTarget.dispose();
      this.envTarget = null;
    }
    try {
      this.renderer.dispose();
    } catch {
      // ignore
    }
  }
}
