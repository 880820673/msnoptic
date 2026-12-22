import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FrameDesign, LensKind } from './frame-designs';
import { FRAME_LENS_SPACING, GlassesModel, applyLensKind, buildGlassesModel, removeModel } from './frame-geometry';
import { buildMultiViewBust, CaptureView } from './multi-view-bust';

export interface FaceScanData {
  /** 468 MediaPipe face landmarks in image-normalised coordinates. */
  landmarks: { x: number; y: number; z: number }[];
  /** Captured frame used as the face texture (same orientation as the landmarks). */
  texture: HTMLCanvasElement;
  /** Width / height ratio of the captured frame. */
  aspect: number;
  /** Optional person matte (alpha = hair/skin/clothes) used to cut the hair shell out of the frame. */
  mask?: HTMLCanvasElement | null;
  yaw?: number;
  sides?: [CaptureView, CaptureView];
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
/** Rotation limits that keep the reconstructed bust looking solid. */
const PITCH_LIMIT = 0.32;
/** Zoom limits (1 = whole captured frame fits the stage). */
const ZOOM_MIN = 0.72;
const ZOOM_MAX = 1.75;
/** MediaPipe face-oval landmark ring (the outer boundary of the reconstructed face skin). */
const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149,
  150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109
];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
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
  private velYaw = 0;
  private velPitch = 0;
  private zoom = 1;
  private targetZoom = 1;
  private baseDist = 8;
  private interacted = false;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private lastMoveTs = 0;
  private pointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartZoom = 1;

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
  private bustCorners: THREE.Vector3[] = [];
  private bustMesh?: THREE.Mesh;
  private readonly viewBounds = new THREE.Box3();
  private readonly viewCorner = new THREE.Vector3();

  private get yawLimit(): number {
    if (!this.scan.sides) return 0.35;
    const front = this.scan.yaw ?? 0;
    return clamp(Math.max(...this.scan.sides.map((side) => Math.abs(side.yaw - front))), 0.85, 1);
  }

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
    this.scene.background = new THREE.Color(0xe6dccd);

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
    this.setupEnvironment();
    this.head.rotation.order = 'YXZ';
    this.scene.add(this.head);

    this.buildFace();
    this.setupLights();
    this.buildBackdrop();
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
      this.scene.environmentIntensity = 0.55;
      pmrem.dispose();
    } catch {
      this.scene.environment = null;
    }
  }

  private setupLights(): void {
    const cx = this.frameCx;
    const cy = this.frameCy;

    const hemi = new THREE.HemisphereLight(0xfffaf2, 0xcabfae, 1.35);
    this.scene.add(hemi);

    // Frontal key light from upper right: gives the face gentle modelling that shifts as
    // the bust turns, while keeping the front view close to the original capture.
    const key = new THREE.DirectionalLight(0xfff6ea, 1.75);
    key.position.set(cx + 2.4, cy + 3.3, 7.4);
    key.target.position.set(cx, cy, 0);
    this.scene.add(key);
    this.scene.add(key.target);

    const fill = new THREE.DirectionalLight(0xe9f0ff, 0.6);
    fill.position.set(cx - 5.5, cy + 0.8, 5.0);
    fill.target.position.set(cx, cy, 0);
    this.scene.add(fill);
    this.scene.add(fill.target);

    // Cool rim light from behind so the silhouette separates from the backdrop when turned.
    const rim = new THREE.DirectionalLight(0xffffff, 0.85);
    rim.position.set(cx - 2.6, cy + 2.6, -4.6);
    rim.target.position.set(cx, cy, 0);
    this.scene.add(rim);
    this.scene.add(rim.target);
  }

  private makeBackdropCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    if (!ctx) return c;
    // The visible stage covers roughly the central third of this plane, so the glow and the
    // baked studio shadow are sized in those central pixels (about 32 px per scene unit).
    const g = ctx.createRadialGradient(256, 250, 8, 256, 256, 190);
    g.addColorStop(0, '#fffdf9');
    g.addColorStop(0.45, '#f8f2e8');
    g.addColorStop(0.8, '#ece2d3');
    g.addColorStop(1, '#dfd3c1');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);

    // Soft drop shadow behind the lower half of the bust, offset down-left away from the key light.
    ctx.save();
    ctx.translate(246, 284);
    ctx.scale(1, 1.25);
    const sg = ctx.createRadialGradient(0, 0, 4, 0, 0, 48);
    sg.addColorStop(0, 'rgba(84,60,34,0.17)');
    sg.addColorStop(0.55, 'rgba(84,60,34,0.08)');
    sg.addColorStop(1, 'rgba(84,60,34,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return c;
  }

  /** Studio backdrop with a soft glow and a baked drop shadow behind the model. */
  private buildBackdrop(): void {
    const size = this.scan.sides ? 32 : 16;
    const tex = new THREE.CanvasTexture(this.makeBackdropCanvas());
    tex.colorSpace = THREE.SRGBColorSpace;
    const bgGeo = new THREE.PlaneGeometry(size, size);
    const bgMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, depthWrite: true });
    const bg = new THREE.Mesh(bgGeo, bgMat);
    bg.position.set(this.frameCx, this.frameCy, this.scan.sides ? -6 : -2.9);
    this.scene.add(bg);

    this.disposables.push(tex, bgGeo, bgMat);
  }

  private buildFace(): void {
    if (this.scan.sides) {
      const bust = buildMultiViewBust({ ...this.scan, yaw: this.scan.yaw ?? 0 }, this.scan.sides);
      this.disposables.push(bust.geometry, bust.material, ...bust.textures);
      const mesh = new THREE.Mesh(bust.geometry, bust.material);
      this.bustMesh = mesh;
      mesh.renderOrder = -1;
      this.head.add(mesh);
      this.rawX = (i) => bust.points[i].x;
      this.rawY = (i) => bust.points[i].y;
      this.rawZ = (i) => bust.points[i].z;
      const center = bust.bounds.getCenter(new THREE.Vector3());
      const size = bust.bounds.getSize(new THREE.Vector3());
      this.frameCx = center.x;
      this.frameCy = center.y;
      this.frameHalfW = size.x / 2;
      this.frameHalfH = size.y / 2;
      for (const x of [bust.bounds.min.x, bust.bounds.max.x]) {
        for (const y of [bust.bounds.min.y, bust.bounds.max.y]) {
          for (const z of [bust.bounds.min.z, bust.bounds.max.z]) {
            this.bustCorners.push(new THREE.Vector3(x, y, z));
          }
        }
      }
      return;
    }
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
   * bends backwards like hair falling over the ears. This single-photo preview is only
   * intended for small rotations.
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
        indices.push(a, d, b, a, c, d);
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

    // Person matte as a float alpha map. Only a small box blur is applied (the matte is
    // already smoothed when generated) and a smoothstep curve turns it into a crisp cut-out
    // with a narrow feather, instead of a wide translucent halo around the hair.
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
          const radius = Math.max(1, Math.round(imgW * 0.0025));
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
      const edgeX = Math.max(1, imgW * 0.022);
      const edgeY = Math.max(1, imgH * 0.022);
      let minPx = imgW;
      let maxPx = -1;
      let minPy = imgH;
      let maxPy = -1;
      for (let y = 0; y < imgH; y++) {
        const fadeY = clamp(Math.min(y, imgH - 1 - y) / edgeY, 0, 1);
        // The photo ends at the frame bottom; fade the lower chest out softly so the bust
        // dissolves into the backdrop instead of ending in a hard cut line.
        const fadeBottom = smoothstep(imgH - 1, imgH * 0.84, y);
        const eyNorm = (y - cyPx) / Math.max(1, (y < cyPx ? upPx : downPx) * 2.4);
        const ey2 = eyNorm * eyNorm;
        for (let x = 0; x < imgW; x++) {
          const idx = (y * imgW + x) * 4;
          let a: number;
          if (personAlpha) {
            const pa = personAlpha[y * imgW + x];
            const fadeE = Math.min(fadeY, clamp(Math.min(x, imgW - 1 - x) / edgeX, 0, 1));
            a = smoothstep(0.3, 0.72, pa) * fadeE;
          } else {
            const ex = (x - cxPx) / Math.max(1, halfWPx * 2.4);
            const d = Math.sqrt(ex * ex + ey2);
            let base = 0;
            if (d <= 0.72) base = 1;
            else if (d < 1) base = smoothstep(1, 0.72, d);
            a = base;
          }
          a *= fadeBottom;
          if (a > 0.2) {
            if (x < minPx) minPx = x;
            if (x > maxPx) maxPx = x;
            if (y < minPy) minPy = y;
            if (y > maxPy) maxPy = y;
          }
          data[idx + 3] = Math.round(clamp(a, 0, 1) * 255);
        }
      }
      mctx.putImageData(frame, 0, 0);

      // Frame the camera on the visible person rather than the whole captured photo, so a
      // landscape photo does not leave the bust tiny in the middle of the stage.
      if (maxPx > minPx && maxPy > minPy) {
        const padX = (maxPx - minPx) * 0.08;
        const padY = (maxPy - minPy) * 0.08;
        const x0 = clamp(minPx - padX, 0, imgW - 1) / imgW;
        const x1 = clamp(maxPx + padX, 0, imgW - 1) / imgW;
        const y0 = clamp(minPy - padY, 0, imgH - 1) / imgH;
        const y1 = clamp(maxPy + padY, 0, imgH - 1) / imgH;
        const fx0 = (x0 * aspect - this.offsetX) / this.unit;
        const fx1 = (x1 * aspect - this.offsetX) / this.unit;
        const fy0 = (-y1 - this.offsetY) / this.unit;
        const fy1 = (-y0 - this.offsetY) / this.unit;
        this.frameCx = (fx0 + fx1) / 2;
        this.frameCy = (fy0 + fy1) / 2;
        this.frameHalfW = Math.max(0.6, (fx1 - fx0) / 2);
        this.frameHalfH = Math.max(0.6, (fy1 - fy0) / 2);
      }
    } catch {
      // Pixel access unavailable: keep the cut-out with the original alpha.
    }

    const maskTex = new THREE.CanvasTexture(maskCanvas);
    maskTex.colorSpace = THREE.SRGBColorSpace;
    maskTex.generateMipmaps = false;
    maskTex.minFilter = THREE.LinearFilter;
    maskTex.magFilter = THREE.LinearFilter;
    maskTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    // Lit material: the photo is the albedo, and a small self-illumination term keeps skin
    // tones close to the original capture while the lights add real 3D modelling.
    const mat = new THREE.MeshStandardMaterial({
      map: maskTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: maskTex,
      emissiveIntensity: 0.14,
      roughness: 0.86,
      metalness: 0,
      transparent: true,
      alphaTest: 0.02,
      side: THREE.DoubleSide,
      envMapIntensity: 0.3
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

    this.glassesBaseScale = (ipd * 1.42) / MODEL_WIDTH;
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
    model.group.position.set(eyeX, eyeY + ipd * 0.03, eyeZ + ipd * 0.04);
    model.group.rotation.order = 'YXZ';
    model.group.rotation.set(0, yaw, roll);

    this.glasses = model;
    if (this.bustMesh) this.fitBustGlasses(model);
    model.group.visible = this.showGlasses;
    this.head.add(model.group);
  }

  private fitBustGlasses(model: GlassesModel): void {
    const a = this.facePoint(33);
    const b = this.facePoint(133);
    const c = this.facePoint(362);
    const d = this.facePoint(263);
    const bridge = this.facePoint(168);
    const dx = (c.x + d.x - a.x - b.x) / 2;
    const dy = (c.y + d.y - a.y - b.y) / 2;
    const span = Math.hypot(dx, dy);
    if (!Number.isFinite(span) || span < 0.02) return;
    this.glassesBaseScale = span / FRAME_LENS_SPACING;
    const scale = this.glassesBaseScale * this.frameScale / 100;
    const midX = (a.x + b.x + c.x + d.x) / 4;
    const x = midX + clamp(bridge.x - midX, -0.12 * span, 0.12 * span);
    const y = (a.y + b.y + c.y + d.y) / 4 - scale * 0.1;
    const roll = Math.atan2(dy, dx);
    const ray = new THREE.Raycaster();
    this.bustMesh.updateWorldMatrix(true, false);
    const world = this.bustMesh.matrixWorld;
    const forward = new THREE.Vector3(0, 0, -1).transformDirection(world);
    const inverse = world.clone().invert();
    // Fit against the rendered surface, not the original landmark depth.
    const depth = (x: number, y: number, fallback: number) => {
      ray.set(new THREE.Vector3(x, y, 3).applyMatrix4(world), forward);
      return ray.intersectObject(this.bustMesh, false)[0]?.point.applyMatrix4(inverse).z ?? fallback;
    };
    const bridgeDepth = depth(x - Math.sin(roll) * scale * 0.32, y + Math.cos(roll) * scale * 0.32, bridge.z);
    const eyeDepth = Math.max(depth((a.x + b.x) / 2, (a.y + b.y) / 2, b.z), depth((c.x + d.x) / 2, (c.y + d.y) / 2, c.z));
    model.group.scale.setScalar(scale);
    model.group.rotation.set(0, 0, roll);
    model.group.position.set(x, y, Math.max(bridgeDepth - scale * 0.015, eyeDepth + scale * 0.16) + span * 0.018);
    model.group.updateMatrix();
    const toHead = model.group.matrix;
    const toGlasses = toHead.clone().invert();
    // Keep the hinge fixed and guide each arm outside the reconstructed head.
    // Normal depth testing still hides the far arm behind the head.
    model.fitTemples((dir, x, y, z) => {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(toHead);
      const origin = new THREE.Vector3(dir * 5, p.y, p.z).applyMatrix4(world);
      const inward = new THREE.Vector3(-dir, 0, 0).transformDirection(world);
      ray.set(origin, inward);
      const hit = ray.intersectObject(this.bustMesh, false)[0];
      if (!hit) return 0;
      const side = hit.point.applyMatrix4(inverse).applyMatrix4(toGlasses);
      return clamp((side.x - x) * dir + 0.13, 0, 0.95);
    });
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
      if (this.bustMesh) this.fitBustGlasses(this.glasses);
      else this.glasses.group.scale.setScalar(this.glassesBaseScale * (this.frameScale / 100));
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
    this.velYaw = 0;
    this.velPitch = 0;
    this.targetZoom = 1;
    this.interacted = false;
    this.renderNow();
  }

  /** Smoothly turns the bust to a given yaw/pitch (radians) and optional zoom level. */
  setViewAngle(yaw: number, pitch = 0, zoom?: number): void {
    this.interacted = true;
    this.velYaw = 0;
    this.velPitch = 0;
    this.userYaw = clamp(yaw, -this.yawLimit, this.yawLimit);
    this.userPitch = clamp(pitch, -PITCH_LIMIT, PITCH_LIMIT);
    if (zoom !== undefined) this.targetZoom = clamp(zoom, ZOOM_MIN, ZOOM_MAX);
  }

  zoomBy(factor: number): void {
    this.targetZoom = clamp(this.targetZoom * factor, ZOOM_MIN, ZOOM_MAX);
  }

  setZoom(zoom: number): void {
    this.targetZoom = clamp(zoom, ZOOM_MIN, ZOOM_MAX);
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
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.interacted = true;
    this.velYaw = 0;
    this.velPitch = 0;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (this.pointers.size === 2) {
      const pts = Array.from(this.pointers.values());
      this.pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      this.pinchStartZoom = this.targetZoom;
      this.dragging = false;
    } else if (this.pointers.size === 1) {
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.lastMoveTs = performance.now();
      this.canvas.style.cursor = 'grabbing';
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX;
    p.y = e.clientY;

    if (this.pointers.size >= 2) {
      const pts = Array.from(this.pointers.values());
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      if (this.pinchStartDist > 0) {
        this.targetZoom = clamp(this.pinchStartZoom * (d / this.pinchStartDist), ZOOM_MIN, ZOOM_MAX);
      }
      return;
    }
    if (!this.dragging) return;

    const now = performance.now();
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    const dt = Math.max(1, now - this.lastMoveTs);
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.lastMoveTs = now;

    const nextYaw = clamp(this.userYaw + dx * 0.0095, -this.yawLimit, this.yawLimit);
    const nextPitch = clamp(this.userPitch + dy * 0.0065, -PITCH_LIMIT, PITCH_LIMIT);
    const instYaw = ((nextYaw - this.userYaw) * 1000) / dt;
    const instPitch = ((nextPitch - this.userPitch) * 1000) / dt;
    this.velYaw = this.velYaw * 0.55 + instYaw * 0.45;
    this.velPitch = this.velPitch * 0.55 + instPitch * 0.45;
    this.userYaw = nextYaw;
    this.userPitch = nextPitch;
  };

  private onPointerUp = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    try {
      if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (this.pointers.size === 1) {
      const remaining = Array.from(this.pointers.values())[0];
      this.dragging = true;
      this.lastX = remaining.x;
      this.lastY = remaining.y;
      this.lastMoveTs = performance.now();
      this.velYaw = 0;
      this.velPitch = 0;
      return;
    }
    if (this.pointers.size === 0) {
      this.dragging = false;
      this.canvas.style.cursor = 'grab';
      if (performance.now() - this.lastMoveTs > 90) {
        this.velYaw = 0;
        this.velPitch = 0;
      }
      this.velYaw = clamp(this.velYaw, -4.5, 4.5);
      this.velPitch = clamp(this.velPitch, -2, 2);
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const factor = Math.exp(-e.deltaY * 0.0012);
    this.targetZoom = clamp(this.targetZoom * factor, ZOOM_MIN, ZOOM_MAX);
  };

  private onDoubleClick = (): void => {
    this.resetView();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const step = 0.16;
    let handled = true;
    switch (e.key) {
      case 'ArrowLeft':
        this.nudge(-step, 0);
        break;
      case 'ArrowRight':
        this.nudge(step, 0);
        break;
      case 'ArrowUp':
        this.nudge(0, -step);
        break;
      case 'ArrowDown':
        this.nudge(0, step);
        break;
      case '+':
      case '=':
        this.zoomBy(1.15);
        break;
      case '-':
      case '_':
        this.zoomBy(1 / 1.15);
        break;
      case '0':
      case 'Home':
        this.resetView();
        break;
      default:
        handled = false;
    }
    if (handled) e.preventDefault();
  };

  private nudge(dYaw: number, dPitch: number): void {
    this.interacted = true;
    this.velYaw = 0;
    this.velPitch = 0;
    this.userYaw = clamp(this.userYaw + dYaw, -this.yawLimit, this.yawLimit);
    this.userPitch = clamp(this.userPitch + dPitch, -PITCH_LIMIT, PITCH_LIMIT);
  }

  private bindEvents(): void {
    this.canvas.style.touchAction = 'none';
    this.canvas.style.cursor = 'grab';
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('lostpointercapture', this.onPointerUp);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('dblclick', this.onDoubleClick);
    this.canvas.addEventListener('keydown', this.onKeyDown);
    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas.parentElement);
    }
    window.addEventListener('resize', this.resize);
  }

  /** Positions the camera so the whole captured frame fits the stage at the current zoom. */
  private applyCamera(): void {
    const tanHalf = Math.tan((this.camera.fov * Math.PI) / 360);
    if (this.bustCorners.length) {
      this.viewBounds.makeEmpty();
      this.head.updateMatrix();
      for (const corner of this.bustCorners) {
        this.viewBounds.expandByPoint(this.viewCorner.copy(corner).applyMatrix4(this.head.matrix));
      }
      const { min, max } = this.viewBounds;
      const cx = (min.x + max.x) / 2;
      const cy = (min.y + max.y) / 2 - 0.1;
      const dist = Math.max(3.2, ((max.x - min.x) / 2 + 0.24) / (tanHalf * this.camera.aspect),
        ((max.y - min.y) / 2 + 0.55) / tanHalf);
      this.camera.position.set(cx, cy, max.z + dist / this.zoom);
      this.camera.lookAt(cx, cy, 0);
      this.camera.updateProjectionMatrix();
      return;
    }
    const halfW = this.frameHalfW + 0.3;
    const halfH = this.frameHalfH + 0.45;
    this.baseDist = Math.max(3.2, halfW / (tanHalf * this.camera.aspect), halfH / tanHalf);
    this.camera.position.set(this.frameCx, this.frameCy, this.baseDist / this.zoom);
    this.camera.lookAt(this.frameCx, this.frameCy, 0);
    this.camera.updateProjectionMatrix();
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

    this.camera.aspect = w / h;
    this.applyCamera();
    this.renderNow();
  };

  private tick = (): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    if (!this.running) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    // Release inertia after a drag so a flick keeps the bust turning briefly.
    if (!this.dragging && (this.velYaw !== 0 || this.velPitch !== 0)) {
      this.userYaw = clamp(this.userYaw + this.velYaw * dt, -this.yawLimit, this.yawLimit);
      this.userPitch = clamp(this.userPitch + this.velPitch * dt, -PITCH_LIMIT, PITCH_LIMIT);
      const damp = Math.exp(-dt * 3.4);
      this.velYaw *= damp;
      this.velPitch *= damp;
      if (Math.abs(this.velYaw) < 0.002) this.velYaw = 0;
      if (Math.abs(this.velPitch) < 0.002) this.velPitch = 0;
    }

    let targetYaw = this.userYaw;
    let targetPitch = this.userPitch;
    if (this.autoRotate && !this.interacted && !this.reduced) {
      // Slow studio turntable sway: wide enough to show the face relief and frame depth.
      targetYaw = Math.sin(this.elapsed * 0.5) * this.yawLimit * 0.75;
      targetPitch = Math.sin(this.elapsed * 0.33) * 0.05;
    }
    const k = 1 - Math.exp(-dt * 8);
    this.viewYaw += (targetYaw - this.viewYaw) * k;
    this.viewPitch += (targetPitch - this.viewPitch) * k;
    this.head.rotation.set(this.viewPitch, this.viewYaw, 0);

    const prevZoom = this.zoom;
    this.zoom += (this.targetZoom - this.zoom) * (1 - Math.exp(-dt * 10));
    if (Math.abs(this.targetZoom - this.zoom) < 0.0008) this.zoom = this.targetZoom;
    if (this.bustCorners.length || Math.abs(this.zoom - prevZoom) > 1e-5) this.applyCamera();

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
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('dblclick', this.onDoubleClick);
    this.canvas.removeEventListener('keydown', this.onKeyDown);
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
