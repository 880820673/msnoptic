import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FrameDesign, LensKind } from './frame-designs';
import { GlassesModel, applyLensKind, buildGlassesModel, removeModel } from './frame-geometry';

export type SceneVariant = 'hero' | 'viewer' | 'preview';

export interface GlassesSceneOptions {
  canvas: HTMLCanvasElement;
  variant?: SceneVariant;
  design: FrameDesign;
  lens?: LensKind;
  interactive?: boolean;
  autoRotate?: boolean;
  reducedMotion?: boolean;
  overlay?: boolean;
}

/** Placement of the frame on top of a photo, all values in percent of the container. */
export interface GlassesPlacement {
  x: number;
  y: number;
  width: number;
  roll?: number;
  yaw?: number;
  flip?: boolean;
}

/** Real-world width of the glasses model in scene units (rims + temples). */
const MODEL_WIDTH = 4.3;

interface FloatItem {
  obj: THREE.Object3D;
  baseY: number;
  phase: number;
  amp: number;
  spinZ?: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export class GlassesScene {
  readonly variant: SceneVariant;
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private root = new THREE.Group();
  private model: GlassesModel = null;
  private stage: THREE.Group = null;
  private floatItems: FloatItem[] = [];
  private disposables: { dispose: () => void }[] = [];
  private envTarget: THREE.WebGLRenderTarget = null;
  private pmrem: THREE.PMREMGenerator = null;

  private raf = 0;
  private running = true;
  private disposed = false;
  private w = 0;
  private h = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private swayT = 0;
  private appear = 0;

  private rotX = 0;
  private rotY = 0;
  private spin = 0;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private lastT = 0;

  private interactive: boolean;
  private autoRotate: boolean;
  private reduced: boolean;
  private lens: LensKind;
  private resizeObserver: ResizeObserver = null;
  private overlay: boolean;
  private placement: GlassesPlacement = null;
  private viewHalfW = 1;
  private viewHalfH = 1;

  constructor(opts: GlassesSceneOptions) {
    this.canvas = opts.canvas;
    this.variant = opts.variant || 'viewer';
    this.interactive = opts.interactive !== false;
    this.autoRotate = opts.autoRotate !== false;
    this.reduced = !!opts.reducedMotion;
    this.lens = opts.lens || 'clear';
    this.overlay = !!opts.overlay;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.overlay
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setClearColor(0x000000, 0);

    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);

    this.setupEnvironment();
    this.setupLights();
    this.scene.add(this.root);
    if (!this.overlay) this.buildShadow();
    if (this.variant === 'hero') this.buildStage();

    this.setDesign(opts.design);
    this.bindEvents();

    this.resize();
    this.running = true;
    this.clock.start();
    this.raf = requestAnimationFrame(this.tick);
  }

  private setupEnvironment(): void {
    try {
      this.pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new RoomEnvironment();
      this.envTarget = this.pmrem.fromScene(envScene, 0.04);
      this.scene.environment = this.envTarget.texture;
      this.pmrem.dispose();
      this.pmrem = null;
    } catch {
      this.scene.environment = null;
    }
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xffffff, 0xd8d5cd, 0.95);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(4, 5, 7);
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xf2f0ea, 1.05);
    fill.position.set(-6, 1, 4);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffffff, 1.1);
    rim.position.set(1, -3, -5);
    this.scene.add(rim);
  }

  private makeStageMat(color: number, roughness: number): THREE.MeshPhysicalMaterial {
    const mat = new THREE.MeshPhysicalMaterial({
      color,
      roughness,
      metalness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.2
    });
    this.disposables.push(mat);
    return mat;
  }

  private addFloat(obj: THREE.Object3D, phase: number, amp: number, spinZ?: number): void {
    this.stage.add(obj);
    this.floatItems.push({ obj, baseY: obj.position.y, phase, amp, spinZ });
  }

  private buildShadow(): void {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(14, 14, 14, 0.3)');
    g.addColorStop(0.55, 'rgba(14, 14, 14, 0.1)');
    g.addColorStop(1, 'rgba(14, 14, 14, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    const geo = new THREE.PlaneGeometry(3.8, 1.15);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.85 });
    this.disposables.push(tex, geo, mat);
    const mesh = new THREE.Mesh(geo, mat);
    const hero = this.variant === 'hero';
    mesh.position.set(0, hero ? -1.42 : -1.32, -1.0);
    mesh.renderOrder = 0;
    this.scene.add(mesh);
  }

  private buildStage(): void {
    this.stage = new THREE.Group();
    this.scene.add(this.stage);

    // editorial studio props: a hairline ink ring, a champagne ring and neutral spheres
    const ringGeo = new THREE.TorusGeometry(2.04, 0.012, 16, 140);
    this.disposables.push(ringGeo);
    const inkRingMat = new THREE.MeshStandardMaterial({ color: 0x141414, metalness: 0.2, roughness: 0.5 });
    this.disposables.push(inkRingMat);
    const ring = new THREE.Mesh(ringGeo, inkRingMat);
    ring.position.set(0.1, 0.06, -1.6);
    ring.rotation.set(0.16, -0.14, 0);
    ring.userData['baseRot'] = ring.rotation.clone();
    this.addFloat(ring, 0, 0.035, 0.06);

    const smallRingGeo = new THREE.TorusGeometry(0.46, 0.014, 16, 90);
    this.disposables.push(smallRingGeo);
    const champagneMat = new THREE.MeshStandardMaterial({ color: 0xb7a482, metalness: 0.85, roughness: 0.32 });
    this.disposables.push(champagneMat);
    const smallRing = new THREE.Mesh(smallRingGeo, champagneMat);
    smallRing.position.set(1.86, -0.92, 0.7);
    smallRing.rotation.set(0.35, 0.25, 0.1);
    smallRing.userData['baseRot'] = smallRing.rotation.clone();
    this.addFloat(smallRing, 1.2, 0.06, -0.22);

    const sphereGeo = new THREE.SphereGeometry(1, 40, 28);
    this.disposables.push(sphereGeo);

    const pearl = new THREE.Mesh(sphereGeo, this.makeStageMat(0xffffff, 0.35));
    pearl.scale.setScalar(0.42);
    pearl.position.set(-1.96, 1.22, 0.5);
    this.addFloat(pearl, 0.4, 0.05);

    const stone = new THREE.Mesh(sphereGeo, this.makeStageMat(0xd9d6cd, 0.5));
    stone.scale.setScalar(0.2);
    stone.position.set(-1.9, -1.12, 0.7);
    this.addFloat(stone, 2.1, 0.05);

    const ink = new THREE.Mesh(sphereGeo, this.makeStageMat(0x141414, 0.28));
    ink.scale.setScalar(0.085);
    ink.position.set(1.72, 1.36, 0.85);
    this.addFloat(ink, 3.3, 0.045);
  }

  setDesign(design: FrameDesign): void {
    if (this.model) {
      removeModel(this.model);
      this.model = null;
    }
    this.model = buildGlassesModel(design);
    this.model.group.scale.setScalar(0.86);
    applyLensKind(this.model, this.lens);
    this.root.add(this.model.group);
    this.appear = 0;
    this.swayT = 0;
    this.applyPlacement();
    this.renderOnce();
  }

  setPlacement(placement: GlassesPlacement | null): void {
    this.placement = placement;
    this.applyPlacement();
    this.renderOnce();
  }

  private renderOnce(): void {
    if (!this.running) this.renderer.render(this.scene, this.camera);
  }

  /** Renders the current frame and returns a transparent PNG data URL of the canvas. */
  snapshot(): string | null {
    if (this.disposed) return null;
    try {
      this.renderer.render(this.scene, this.camera);
      return this.canvas.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  private applyPlacement(): void {
    const p = this.placement;
    if (!p || !this.model) return;
    const worldW = (Math.max(2, p.width) / 100) * 2 * this.viewHalfW;
    const scale = Math.max(0.02, worldW / MODEL_WIDTH);
    this.model.group.scale.set(scale, scale, scale);
    this.model.group.position.set(0, 0, 0);
    this.root.position.set(
      (p.x / 100 - 0.5) * 2 * this.viewHalfW,
      (0.5 - p.y / 100) * 2 * this.viewHalfH,
      0
    );
    const yaw = (p.yaw || 0) + (p.flip ? Math.PI : 0);
    this.root.rotation.set(0, yaw, ((p.roll || 0) * Math.PI) / 180);
  }

  setLens(kind: LensKind): void {
    this.lens = kind;
    if (this.model) applyLensKind(this.model, kind);
    this.renderOnce();
  }

  setInteractive(v: boolean): void {
    this.interactive = v;
    this.canvas.style.cursor = v ? 'grab' : 'default';
  }

  setAutoRotate(v: boolean): void {
    this.autoRotate = v;
  }

  setRunning(v: boolean): void {
    this.running = v;
    if (v) this.clock.getDelta();
  }

  resetView(): void {
    this.rotX = 0;
    this.rotY = 0;
    this.spin = 0;
  }

  private bindEvents(): void {
    this.canvas.style.touchAction = 'pan-y';
    this.canvas.style.cursor = this.interactive ? 'grab' : 'default';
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

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.interactive) return;
    this.dragging = true;
    this.spin = 0;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.lastT = performance.now();
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    this.canvas.style.cursor = 'grabbing';
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.dragging || !this.interactive) return;
    const now = performance.now();
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    const dRotY = dx * 0.0085;
    this.rotY += dRotY;
    this.rotX = clamp(this.rotX + dy * 0.006, -0.7, 0.7);
    const dt = Math.max(8, now - this.lastT) / 1000;
    this.spin = clamp(dRotY / dt, -9, 9) * 0.32;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.lastT = now;
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.dragging) return;
    this.dragging = false;
    this.canvas.style.cursor = this.interactive ? 'grab' : 'default';
    try {
      if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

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
    const hero = this.variant === 'hero';
    const targetHalfW = hero ? 2.55 : 2.4;
    const targetHalfH = 1.85;
    const minDist = hero ? 6.9 : 5.9;
    const dist = Math.max(minDist, targetHalfW / (tanHalf * aspect), targetHalfH / tanHalf);
    this.viewHalfH = dist * tanHalf;
    this.viewHalfW = this.viewHalfH * aspect;
    this.camera.position.set(0, this.overlay ? 0 : 0.12, dist);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    this.applyPlacement();

    if (!this.running) this.renderer.render(this.scene, this.camera);
  };

  private tick = (): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    if (!this.running) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    if (this.overlay) {
      this.applyPlacement();
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.appear < 1) this.appear = Math.min(1, this.appear + dt * 3.4);
    const eased = 1 - Math.pow(1 - this.appear, 3);

    if (this.model) {
      const scale = 0.86 + 0.14 * eased;
      this.model.group.scale.setScalar(scale);
      this.model.group.position.y = this.reduced ? 0 : Math.sin(this.elapsed * 1.1) * 0.055;
    }

    let sway = 0;
    if (!this.dragging) {
      this.rotY += this.spin * dt;
      this.spin *= Math.pow(0.06, dt);
      this.rotX += (0 - this.rotX) * Math.min(1, dt * 0.5);
      if (this.autoRotate && !this.reduced) {
        this.swayT += dt;
        const amp = this.variant === 'hero' ? 0.56 : 0.46;
        const speed = this.variant === 'hero' ? 0.6 : 0.52;
        sway = Math.sin(this.swayT * speed) * amp;
      }
    }

    const baseTilt = this.variant === 'hero' ? 0.05 : 0.035;
    this.root.rotation.x = this.rotX + baseTilt + (this.reduced ? 0 : Math.sin(this.elapsed * 0.9) * 0.02);
    this.root.rotation.y = this.rotY + sway;
    this.root.rotation.z = this.reduced ? 0 : Math.sin(this.elapsed * 0.7) * 0.012;

    if (this.stage) {
      for (const it of this.floatItems) {
        it.obj.position.y = it.baseY + (this.reduced ? 0 : Math.sin(this.elapsed * 1.3 + it.phase) * it.amp);
        if (it.spinZ && !this.reduced) {
          const base = it.obj.userData['baseRot'] as THREE.Euler | undefined;
          it.obj.rotation.z = (base ? base.z : 0) + this.elapsed * it.spinZ;
        }
      }
    }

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
    if (this.model) {
      removeModel(this.model);
      this.model = null;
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
    if (this.pmrem) {
      this.pmrem.dispose();
      this.pmrem = null;
    }
    this.scene.environment = null;
    this.renderer.dispose();
  }
}
