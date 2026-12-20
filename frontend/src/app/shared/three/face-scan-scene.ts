import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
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
/**
 * Sculpted head bust (Lee Perry-Smith, CC-BY 3.0) fitted to the scan. Model units are
 * converted to face units (1 unit = IPD): the model's eye distance is ~1.7 units.
 */
const HEAD_SCALE = 1 / 1.7;
const HEAD_EYE_X = -0.06;
const HEAD_EYE_Y = 1.75;
const HEAD_BRIDGE_Z = 2.26;
/** Depth of the nose bridge in front of the face origin, where the frame rests. */
const GLASSES_Z = 0.16;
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
  private anchorX = 0;
  private anchorY = 0;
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

    // Frame the whole sculpted bust (head, neck, shoulders) centred on the scan's eye line.
    this.anchorX = (this.facePoint(33).x + this.facePoint(263).x) / 2;
    this.anchorY = (this.facePoint(33).y + this.facePoint(263).y) / 2;
    this.frameCx = this.anchorX;
    this.frameCy = this.anchorY - 0.95;
    this.frameHalfW = 2.68;
    this.frameHalfH = 2.5;

    this.loadHeadModel();
  }

  /** Loads the sculpted 3D head bust and fits it to the scanned eye position and scale. */
  private loadHeadModel(): void {
    const loader = new GLTFLoader();
    const url = new URL('assets/models/LeePerrySmith.glb', document.baseURI).href;
    loader.load(
      url,
      (gltf) => {
        if (this.disposed) return;
        const root = gltf.scene;
        const mat = this.buildHeadMaterial(root);
        root.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.material = mat;
            mesh.frustumCulled = false;
          }
        });
        const holder = new THREE.Group();
        holder.add(root);
        holder.scale.setScalar(HEAD_SCALE);
        holder.position.set(
          this.anchorX - HEAD_SCALE * HEAD_EYE_X,
          this.anchorY - HEAD_SCALE * HEAD_EYE_Y,
          GLASSES_Z - 0.06 - HEAD_SCALE * HEAD_BRIDGE_Z
        );
        this.head.add(holder);
        this.disposables.push(mat);
        this.renderNow();
      },
      undefined,
      () => undefined
    );
  }

  /**
   * Dresses the sculpted bust in the user's own appearance with a baked texture. The texture
   * is a canvas laid out in straight (model) face space: the face is painted from the photo,
   * straightened for head tilt and clipped with a soft edge to the scanned face oval, so the
   * bust literally wears the user's own face in sharp detail. Around the oval the canvas is
   * filled with clean colours sampled from the photo: hair over the crown, sides, ears and
   * back of the skull, neck skin under the jaw, and the clothing tone across the shoulders
   * and chest. Every bust vertex takes its planar UV, so the 3D geometry supplies real volume
   * and smooth shading from every angle with no smeared or wrapped photo pixels.
   */
  private buildHeadMaterial(root: THREE.Object3D): THREE.MeshStandardMaterial {
    const photo = this.scan.texture;
    const aspect = this.scan.aspect || 0.8;
    let data: Uint8ClampedArray = null;
    let maskA: Float32Array = null;
    let imgW = 0;
    let imgH = 0;
    if (photo && photo.width && photo.height) {
      imgW = photo.width;
      imgH = photo.height;
      try {
        const c = document.createElement('canvas');
        c.width = imgW;
        c.height = imgH;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.drawImage(photo, 0, 0, imgW, imgH);
          data = ctx.getImageData(0, 0, imgW, imgH).data;
        }
        const mask = this.scan.mask;
        if (mask && mask.width && mask.height) {
          const mc = document.createElement('canvas');
          mc.width = imgW;
          mc.height = imgH;
          const mctx = mc.getContext('2d');
          if (mctx) {
            mctx.drawImage(mask, 0, 0, imgW, imgH);
            const md = mctx.getImageData(0, 0, imgW, imgH).data;
            maskA = new Float32Array(imgW * imgH);
            for (let i = 0; i < imgW * imgH; i++) {
              maskA[i] = (md[i * 4] * md[i * 4 + 3]) / (255 * 255);
            }
          }
        }
      } catch {
        data = null;
      }
    }

    const sstep = (e0: number, e1: number, x: number): number => {
      const t = clamp((x - e0) / (e1 - e0), 0, 1);
      return t * t * (3 - 2 * t);
    };
    void sstep;
    const toHex = (c: [number, number, number] | null, fallback: string): string => {
      if (!c) return fallback;
      const h = (v: number): string => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
      return `#${h(c[0])}${h(c[1])}${h(c[2])}`;
    };
    const photoPoint = (px: number, py: number): { nx: number; ny: number } => ({
      nx: ((px / imgW) * aspect - this.offsetX) / this.unit,
      ny: (-(py / imgH) - this.offsetY) / this.unit
    });

    // Average a photo region into an sRGB colour, filtering by person mask and luminance.
    const averageRegion = (
      test: (px: number, py: number, nx: number, ny: number) => boolean,
      minLum: number,
      maxLum: number
    ): [number, number, number] | null => {
      if (!data || !imgW || !imgH) return null;
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      const step = Math.max(1, Math.round(imgW / 160));
      for (let y = 0; y < imgH; y += step) {
        for (let x = 0; x < imgW; x += step) {
          const i = y * imgW + x;
          if (maskA && maskA[i] < 0.6) continue;
          const p = photoPoint(x + 0.5, y + 0.5);
          if (!test(x + 0.5, y + 0.5, p.nx, p.ny)) continue;
          const dr = data[i * 4];
          const dg = data[i * 4 + 1];
          const db = data[i * 4 + 2];
          const lum = (0.299 * dr + 0.587 * dg + 0.114 * db) / 255;
          if (lum < minLum || lum > maxLum) continue;
          r += dr;
          g += dg;
          b += db;
          n++;
        }
      }
      return n > 12 ? [r / n, g / n, b / n] : null;
    };

    // Face oval in straight (model) space: rotate the landmark oval back by the scan's head
    // roll so the projected features line up with the upright bust and its glasses.
    const e1 = this.facePoint(33);
    const e2 = this.facePoint(263);
    const roll = clamp(Math.atan2(e2.y - e1.y, e2.x - e1.x), -0.35, 0.35);
    const cosR = Math.cos(roll);
    const sinR = Math.sin(roll);
    const ax = this.anchorX;
    const ay = this.anchorY;
    const oval: { x: number; y: number }[] = FACE_OVAL.map((idx) => {
      const p = this.facePoint(idx);
      const vx = p.x - ax;
      const vy = p.y - ay;
      return { x: ax + cosR * vx + sinR * vy, y: ay - sinR * vx + cosR * vy };
    });
    const ovalDistance = (x: number, y: number): number => {
      let inside = false;
      let best = Infinity;
      for (let i = 0, j = oval.length - 1; i < oval.length; j = i++) {
        const a = oval[j];
        const b = oval[i];
        if (b.y > y !== a.y > y && x < ((a.x - b.x) * (y - b.y)) / (a.y - b.y) + b.x) {
          inside = !inside;
        }
        const ex = b.x - a.x;
        const ey = b.y - a.y;
        const len2 = ex * ex + ey * ey || 1e-9;
        const t = clamp(((x - a.x) * ex + (y - a.y) * ey) / len2, 0, 1);
        const dx = x - (a.x + ex * t);
        const dy = y - (a.y + ey * t);
        const d2 = dx * dx + dy * dy;
        if (d2 < best) best = d2;
      }
      return (inside ? -1 : 1) * Math.sqrt(best);
    };

    // Hair: the darkest person pixels above the forehead (the hair itself, not skin).
    const hairRgb = averageRegion((_px, _py, _nx, ny) => ny > ay + 0.5, 0.0, 0.34);
    // Skin: bright pixels inside the face oval below the eyes (cheeks, nose, chin).
    const skinRgb = averageRegion((_px, _py, nx, ny) => ny < ay - 0.1 && ovalDistance(nx, ny) < -0.12, 0.42, 0.97);
    // Clothing: bright person pixels along the bottom of the frame (shirt, blazer, coat).
    const clothRgb = averageRegion((_px, py) => py > imgH * 0.86, 0.5, 0.98);
    const hairColor = toHex(hairRgb, '#201915');
    const skinColor = toHex(skinRgb, '#b48c72');
    const clothColor = toHex(clothRgb, '#9a9083');

    // Canvas laid out in straight model space, 1 face unit = CANVAS_SCALE pixels.
    const LEFT_X = ax - 2.0;
    const TOP_Y = ay + 1.8;
    const CANVAS_SCALE = 256;
    const UNIT_W = 4.0;
    const UNIT_H = 4.8125;
    const canvasW = Math.round(UNIT_W * CANVAS_SCALE);
    const canvasH = Math.round(UNIT_H * CANVAS_SCALE);
    const toCanvasX = (sx: number): number => (sx - LEFT_X) * CANVAS_SCALE;
    const toCanvasY = (sy: number): number => (TOP_Y - sy) * CANVAS_SCALE;

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Base: hair everywhere, fading to neck skin below the jaw and to the clothing tone
      // across the shoulders and chest.
      ctx.fillStyle = hairColor;
      ctx.fillRect(0, 0, canvasW, canvasH);
      const napeY = ay - 1.05;
      const neckGrad = ctx.createLinearGradient(0, toCanvasY(napeY + 0.1), 0, toCanvasY(napeY - 0.18));
      neckGrad.addColorStop(0, 'rgba(0,0,0,0)');
      neckGrad.addColorStop(1, skinColor);
      ctx.fillStyle = neckGrad;
      ctx.fillRect(0, toCanvasY(napeY + 0.1), canvasW, canvasH - toCanvasY(napeY + 0.1));
      const chestY = ay - 2.02;
      const clothGrad = ctx.createLinearGradient(0, toCanvasY(chestY + 0.1), 0, toCanvasY(chestY - 0.18));
      clothGrad.addColorStop(0, 'rgba(0,0,0,0)');
      clothGrad.addColorStop(1, clothColor);
      ctx.fillStyle = clothGrad;
      ctx.fillRect(0, toCanvasY(chestY + 0.1), canvasW, canvasH - toCanvasY(chestY + 0.1));
      ctx.fillRect(0, toCanvasY(chestY - 0.18), canvasW, canvasH - toCanvasY(chestY - 0.18));
      // Soft darkening under the jaw so the neck reads as being in the head's shadow.
      const jawGrad = ctx.createLinearGradient(0, toCanvasY(ay - 1.08), 0, toCanvasY(ay - 1.62));
      jawGrad.addColorStop(0, 'rgba(70,44,30,0.24)');
      jawGrad.addColorStop(1, 'rgba(70,44,30,0)');
      ctx.fillStyle = jawGrad;
      ctx.fillRect(0, toCanvasY(ay - 1.08), canvasW, toCanvasY(ay - 1.62) - toCanvasY(ay - 1.08));

      // Face layer: the photo transformed into straight model space, cut with the person
      // matte and the face oval (soft edge), then composited over the base.
      if (photo && photo.width && photo.height) {
        try {
          const photoToCanvas = (X: number, Y: number): [number, number] => {
            const nx = ((X / imgW) * aspect - this.offsetX) / this.unit;
            const ny = (-(Y / imgH) - this.offsetY) / this.unit;
            const vx = nx - ax;
            const vy = ny - ay;
            const mx = ax + cosR * vx + sinR * vy;
            const my = ay - sinR * vx + cosR * vy;
            return [toCanvasX(mx), toCanvasY(my)];
          };
          const [ex, ey] = photoToCanvas(0, 0);
          const [xx, xy] = photoToCanvas(imgW, 0);
          const [yx, yy] = photoToCanvas(0, imgH);
          const a = (xx - ex) / imgW;
          const b = (xy - ey) / imgW;
          const c = (yx - ex) / imgH;
          const d = (yy - ey) / imgH;

          const layer = document.createElement('canvas');
          layer.width = canvasW;
          layer.height = canvasH;
          const lctx = layer.getContext('2d');
          // Soft oval mask on its own canvas (filled + stroked before blurring, then applied
          // in a single destination-in pass so the stroke cannot erase the fill).
          const ovalMask = document.createElement('canvas');
          ovalMask.width = canvasW;
          ovalMask.height = canvasH;
          const octx = ovalMask.getContext('2d');
          if (lctx && octx) {
            octx.beginPath();
            for (let i = 0; i < oval.length; i++) {
              const cx = toCanvasX(oval[i].x);
              const cy = toCanvasY(oval[i].y);
              if (i === 0) octx.moveTo(cx, cy);
              else octx.lineTo(cx, cy);
            }
            octx.closePath();
            octx.lineJoin = 'round';
            octx.lineWidth = 0.06 * CANVAS_SCALE;
            try {
              octx.filter = `blur(${Math.round(0.05 * CANVAS_SCALE)}px)`;
            } catch {
              // filter unsupported: keep a crisp oval edge
            }
            octx.fillStyle = '#ffffff';
            octx.strokeStyle = '#ffffff';
            octx.fill();
            octx.stroke();
            octx.filter = 'none';

            lctx.imageSmoothingEnabled = true;
            lctx.imageSmoothingQuality = 'high';
            lctx.setTransform(a, b, c, d, ex, ey);
            lctx.drawImage(photo, 0, 0, imgW, imgH);
            const mask = this.scan.mask;
            if (mask && mask.width && mask.height) {
              lctx.globalCompositeOperation = 'destination-in';
              lctx.drawImage(mask, 0, 0, imgW, imgH);
            }
            lctx.setTransform(1, 0, 0, 1, 0, 0);
            lctx.globalCompositeOperation = 'destination-in';
            lctx.drawImage(ovalMask, 0, 0);
            lctx.globalCompositeOperation = 'source-over';
            ctx.drawImage(layer, 0, 0);
          }
        } catch {
          // keep the sampled-colour base
        }
      }
      // Slightly tame the photo brightness so the studio lights do not wash the face out.
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = 'rgb(208,208,208)';
      ctx.fillRect(0, 0, canvasW, canvasH);
      ctx.globalCompositeOperation = 'source-over';
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = false;
    texture.anisotropy = 4;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;

    const material = new THREE.MeshStandardMaterial({
      map: texture,
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.0,
      envMapIntensity: 0.55
    });

    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const geo = mesh.geometry as THREE.BufferGeometry;
      const pos = geo.getAttribute('position');
      const uvs = new Float32Array(pos.count * 2);
      for (let vi = 0; vi < pos.count; vi++) {
        const mx = pos.getX(vi);
        const my = pos.getY(vi);
        const sx = ax + HEAD_SCALE * (mx - HEAD_EYE_X);
        const sy = ay + HEAD_SCALE * (my - HEAD_EYE_Y);
        uvs[vi * 2] = clamp((sx - LEFT_X) / UNIT_W, 0, 1);
        uvs[vi * 2 + 1] = clamp((TOP_Y - sy) / UNIT_H, 0, 1);
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      mesh.material = material;
    });

    return material;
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
    const ipd = Math.hypot(e2.x - e1.x, e2.y - e1.y, e2.z - e1.z) || 1;

    this.glassesBaseScale = (ipd * 1.8) / MODEL_WIDTH;
    const scale = this.glassesBaseScale * (this.frameScale / 100);
    model.group.scale.setScalar(scale);

    // The sculpted bust is upright and symmetric and fitted so its eye line sits at the
    // scan's eye midpoint, so the frame rests level and centred on its nose bridge.
    model.group.position.set(this.anchorX, this.anchorY + ipd * 0.01, GLASSES_Z);
    model.group.rotation.set(0, 0, 0);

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
    // The bust is real 3D geometry, so the user can turn it all the way around.
    this.userYaw = clamp(this.userYaw + dx * 0.0085, -Math.PI, Math.PI);
    this.userPitch = clamp(this.userPitch + dy * 0.006, -0.35, 0.35);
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
      targetYaw = Math.sin(this.elapsed * 0.45) * 0.52;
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
