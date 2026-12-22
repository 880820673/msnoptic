import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { environment } from 'src/environments/environment';
import { BasketService } from '../basket/basket.service';
import { IProduct } from '../shared/models/product';
import { IPagination } from '../shared/models/pagination';
import { FrameDesign as ScanFrameDesign, LensKind, resolveFrameDesign } from '../shared/three/frame-designs';
import { FaceScanData } from '../shared/three/face-scan-scene';
import { CaptureView, measureScanPose } from '../shared/three/multi-view-bust';
import { FaceScan3DComponent } from '../shared/components/face-scan-3d/face-scan-3d.component';
import { FaceTracker, ScanLandmark } from '../shared/face/face-tracker';
import { PersonMask } from '../shared/face/person-mask';
import { VECTOR_DESIGNS, VECTOR_SHAPES, VectorFrameDesign, VectorFrameShape } from './try-on-vector';

declare global {
  interface Window {
    FACEMESH_TESSELATION?: [number, number][];
    FACEMESH_FACE_OVAL?: [number, number][];
  }
}

interface LensOption {
  key: string;
  title: string;
  desc: string;
  icon: string;
}

export type TryOnScene = 'scan' | 'result';

const SCAN_TIMEOUT_MS = 45000;
const SCAN_STABLE_MS = 400;
type CaptureAngle = 'front' | 'left' | 'right';

@Component({
  changeDetection: ChangeDetectionStrategy.Default,
  standalone: false,
  selector: 'app-try-on',
  templateUrl: './try-on.component.html',
  styleUrls: ['./try-on.component.scss']
})
export class TryOnComponent implements OnInit, OnDestroy {
  @ViewChild('stage') stageRef?: ElementRef<HTMLDivElement>;
  @ViewChild('video') videoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('overlayCanvas') overlayCanvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('glassesSvg') glassesSvgRef?: ElementRef<SVGSVGElement>;
  @ViewChild('scan3d') scan3dRef?: FaceScan3DComponent;
  @ViewChild('photoPreview') set photoPreview(ref: ElementRef<HTMLCanvasElement> | undefined) {
    this.previewCanvas = ref?.nativeElement;
    this.drawPhotoPreview();
  }

  products: IProduct[] = [];
  selectedProduct: IProduct = null;
  loadingProducts = true;
  lensOnly = false;

  /* ---------- scan state ---------- */
  sceneMode: TryOnScene = 'scan';
  scanResult: FaceScanData = null;
  cameraOn = false;
  cameraStarting = false;
  trackerLoading = false;
  photoScanning = false;
  scanning = false;
  scanProgress = 0;
  scanPrompt = 'به دوربین نگاه کن';
  faceDetected = false;
  autoRotate3d = true;
  frameScale = 100;
  viewPreset: 'front' | 'left' | 'right' | null = null;
  buildingBust = false;
  resultView: 'photo' | 'model' = 'photo';
  private previewCanvas?: HTMLCanvasElement;
  dragOver = false;
  cameraSupported = typeof navigator !== 'undefined' && !!navigator.mediaDevices && !!navigator.mediaDevices.getUserMedia;
  readonly httpsTryOnUrl = typeof window !== 'undefined' && window.location
    ? `https://${window.location.hostname}:8443/try-on`
    : 'https://localhost:8443/try-on';
  readonly caCertUrl = typeof window !== 'undefined' && window.location
    ? `https://${window.location.hostname}:8443/msn-optic-ca.crt`
    : 'https://localhost:8443/msn-optic-ca.crt';

  private stream: MediaStream = null;
  private readonly tracker = new FaceTracker();
  private readonly personMask = new PersonMask();
  private trackerUnsub: () => void = null;
  private rawLandmarks: ScanLandmark[] = null;
  private loopRaf = 0;
  private lastSendTs = 0;
  private destroyed = false;
  private scanStartTs = 0;
  private captures: Partial<Record<CaptureAngle, CaptureView>> = {};
  private poseSince = 0;
  private lastPoseYaw: number | null = null;
  private bestCapture: { view: CaptureView; sharpness: number } | null = null;
  private sharpnessTile?: HTMLCanvasElement;

  private liveGlassesImg: HTMLImageElement = null;
  private liveGlassesKey = '';

  prescriptionUrl: string = null;
  prescriptionName = '';

  design: VectorFrameDesign = null;
  shape: VectorFrameShape = null;

  lensType: LensKind = 'clear';
  lensOptions: LensOption[] = [
    { key: 'none', title: 'بدون عدسی', desc: 'فقط فریم', icon: 'fa-ban' },
    { key: 'clear', title: 'شفاف طبی', desc: 'عدسی معمولی', icon: 'fa-circle' },
    { key: 'sun', title: 'آفتابی', desc: 'دودی و ضد آفتاب', icon: 'fa-sun' },
    { key: 'blue', title: 'فیلتر نور آبی', desc: 'مناسب نمایشگر', icon: 'fa-laptop' }
  ];

  adding = false;
  saving = false;
  private pendingProductId: number = null;

  constructor(
    private http: HttpClient,
    private basketService: BasketService,
    private toast: ToastrService,
    private router: Router,
    private route: ActivatedRoute,
    private zone: NgZone,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.trackerUnsub = this.tracker.onResult((lm) => {
      this.rawLandmarks = lm;
    });
    this.route.queryParamMap.subscribe((params) => {
      const id = Number(params.get('product'));
      if (id) {
        this.pendingProductId = id;
        this.selectInitialProduct();
      }
    });
    this.loadProducts();
    // Warm up the on-device tracker while the visitor reads the page.
    setTimeout(() => {
      if (!this.destroyed) void this.tracker.init().catch(() => undefined);
    }, 1200);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopCamera();
    if (this.trackerUnsub) {
      this.trackerUnsub();
      this.trackerUnsub = null;
    }
    this.tracker.dispose();
    this.personMask.dispose();
  }

  trackProduct(_index: number, item: IProduct): number {
    return item.id;
  }

  get sceneDesign(): ScanFrameDesign {
    return resolveFrameDesign(this.selectedProduct?.id || 1);
  }

  private loadProducts(): void {
    const params = new HttpParams().set('sort', 1).set('typeSort', 1).set('pageIndex', 1).set('pageSize', 24);
    this.http.get<IPagination<IProduct>>(`${environment.backendUrl}/products`, { params }).subscribe({
      next: (res) => {
        this.products = res?.result || [];
        this.loadingProducts = false;
        this.selectInitialProduct();
      },
      error: () => {
        this.loadingProducts = false;
        this.toast.error('دریافت لیست فریم‌ها ممکن نشد');
      }
    });
  }

  private selectInitialProduct(): void {
    if (!this.products.length || this.selectedProduct) return;
    const fromQuery = this.pendingProductId ? this.products.find((p) => p.id === this.pendingProductId) : null;
    this.selectProduct(fromQuery || this.products[0]);
  }

  get selectedId(): number {
    return this.selectedProduct?.id || 0;
  }

  get lensTf(): string {
    return `translate(112 82) scale(${this.shape?.lensScale || 1} 1) translate(-112 -82)`;
  }

  get lensTfMirror(): string {
    return `translate(400 0) scale(-1 1) ${this.lensTf}`;
  }

  get browTf(): string {
    return `translate(112 82) scale(${this.shape?.browScale || 1} 1) translate(-112 -82)`;
  }

  get browTfMirror(): string {
    return `translate(400 0) scale(-1 1) ${this.browTf}`;
  }

  selectProduct(product: IProduct): void {
    if (!product) return;
    this.selectedProduct = product;
    this.lensOnly = false;
    const mapped = VECTOR_DESIGNS[product.id];
    if (mapped) {
      this.design = mapped;
      this.shape = VECTOR_SHAPES[mapped.shape];
    } else {
      const fallbackShape = product.id % 3 === 0 ? 'cateye' : product.id % 2 === 0 ? 'round' : 'square';
      this.design = { shape: fallbackShape, color: '#1a1916', color2: '#4a443b', rim: 8 };
      this.shape = VECTOR_SHAPES[fallbackShape];
    }
    void this.ensureLiveGlasses();
  }

  chooseLensOnly(): void {
    this.lensOnly = true;
    this.drawPhotoPreview();
  }

  setLens(key: string): void {
    this.lensType = key as LensKind;
    void this.ensureLiveGlasses();
  }

  // ---------- frame scale ----------
  setFrameScale(value: string | number): void {
    this.frameScale = this.clamp(Number(value), 70, 140);
    this.drawPhotoPreview();
  }

  bumpFrameScale(delta: number): void {
    this.setFrameScale(this.frameScale + delta);
  }

  resetFrameScale(): void {
    this.setFrameScale(100);
  }

  toggleAutoRotate(): void {
    this.autoRotate3d = !this.autoRotate3d;
  }

  /** Smoothly turns the 3D model to a preset camera angle. */
  setViewPreset(preset: 'front' | 'left' | 'right'): void {
    this.viewPreset = preset;
    if (this.resultView === 'photo') {
      this.drawPhotoPreview();
      return;
    }
    const side = preset === 'front' ? null : this.scanResult?.sides?.[preset === 'left' ? 0 : 1];
    const yaw = side ? side.yaw - (this.scanResult.yaw ?? 0) : preset === 'front' ? 0 : preset === 'left' ? 0.35 : -0.35;
    this.scan3dRef?.setView(yaw, 0, 1);
  }

  zoom3d(factor: number): void {
    this.scan3dRef?.zoomBy(factor);
  }

  resetView3d(): void {
    this.viewPreset = null;
    this.scan3dRef?.resetView();
  }

  setSceneMode(mode: TryOnScene): void {
    if (mode === 'result' && !this.scanResult) return;
    if (mode === 'scan' && this.cameraOn) this.stopCamera();
    this.sceneMode = mode;
  }

  on3dUnavailable(): void {
    this.setResultView('photo');
    this.toast.info('نمایش مدل ممکن نشد', 'پیش‌نمایش روی تصویر واقعی در دسترس است');
  }

  setResultView(mode: 'photo' | 'model'): void {
    if (this.resultView === mode) return;
    this.resultView = mode;
    this.viewPreset = 'front';
    if (mode === 'photo') void this.ensureLiveGlasses();
  }

  private drawPhotoPreview(): void {
    const canvas = this.previewCanvas;
    const result = this.scanResult;
    if (!canvas || !result) return;
    const side = this.viewPreset === 'left' ? result.sides?.[0] : this.viewPreset === 'right' ? result.sides?.[1] : null;
    const { texture, landmarks: lm } = side || result;
    const w = texture.width;
    const h = texture.height;
    let minY = 1;
    let maxY = 0;
    for (const p of lm) {
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    const faceH = (maxY - minY) * h;
    const cropW = Math.min(w, h * 0.8, Math.max(Math.min(w, h * 0.8) * 0.4, faceH * 1.9));
    const cropH = cropW / 0.8;
    const cropX = this.clamp((lm[33].x + lm[263].x) * w / 2 - cropW / 2, 0, w - cropW);
    const cropY = this.clamp(minY * h - cropH * 0.25, 0, h - cropH);
    canvas.width = Math.max(1, Math.round(cropW));
    canvas.height = Math.max(1, Math.round(cropH));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(canvas.width / cropW, canvas.height / cropH);
    ctx.translate(-cropX, -cropY);
    ctx.drawImage(texture, 0, 0);
    this.drawTrackedFrame(ctx, lm, w, h);
  }

  private drawTrackedFrame(ctx: CanvasRenderingContext2D, lm: ScanLandmark[], w: number, h: number): void {
    if (this.lensOnly || !this.shape || !this.design || !this.liveGlassesImg || this.liveGlassesKey !== this.glassesKey) return;
    // Fit to the centers of the eyes, not the outer corners of the face overlay.
    const midpoint = (i: number, j: number) => ({ x: (lm[i].x + lm[j].x) / 2, y: (lm[i].y + lm[j].y) / 2 });
    const a = midpoint(33, 133);
    const b = midpoint(362, 263);
    const bridge = lm[168];
    const dx = (b.x - a.x) * w;
    const dy = (b.y - a.y) * h;
    const span = Math.hypot(dx, dy);
    if (!Number.isFinite(span) || span < 1) return;
    // The vector frame has lens centers at x=112 and x=288 in its 400px viewBox.
    const scaleX = span / 176 * this.frameScale / 100;
    const yaw = measureScanPose(lm, w / h).yaw;
    const scaleY = scaleX / Math.max(0.7, Math.cos(yaw));
    const centerX = (a.x + b.x) * w / 2;
    const bridgeShift = this.clamp(bridge.x * w - centerX, -span * 0.12, span * 0.12);
    ctx.save();
    ctx.translate(centerX + bridgeShift, (a.y + b.y) * h / 2);
    ctx.rotate(Math.atan2(dy, dx));
    // A front view foreshortens both arms. As the face turns, extend only the
    // near arm from its hinge; the other arm is behind the head.
    const turn = Math.min(1, Math.abs(Math.sin(yaw)));
    const near = yaw >= 0 ? -1 : 1;
    const { hingeX, hingeY } = this.shape;
    const { color, color2, rim } = this.design;
    for (const dir of [-1, 1]) {
      const visibleTurn = dir === near ? turn : 0;
      const length = (3 + 102 * visibleTurn) * scaleY;
      const x = dir * (200 - hingeX) * scaleX;
      const y = (hingeY - 76) * scaleY;
      const endX = x + dir * length;
      const fall = (3 + 8 * visibleTurn) * scaleY;
      const shade = ctx.createLinearGradient(x, y, endX, y + fall);
      shade.addColorStop(0, color);
      shade.addColorStop(1, color2 || color);
      ctx.strokeStyle = shade;
      ctx.lineWidth = Math.max(0.7, rim * scaleY * 0.85);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - dir * ctx.lineWidth * 0.45, y + ctx.lineWidth * 0.3);
      ctx.quadraticCurveTo(x + dir * length * 0.56, y - fall * 0.3, endX, y + fall);
      ctx.stroke();
    }
    ctx.drawImage(this.liveGlassesImg, -200 * scaleX, -76 * scaleY, 400 * scaleX, 170 * scaleY);
    ctx.restore();
  }

  // ---------- camera scan ----------
  async startScan(): Promise<void> {
    if (this.cameraStarting || this.scanning || this.photoScanning || this.buildingBust) return;
    if (this.cameraOn) {
      this.beginScanning();
      this.cdr.detectChanges();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.toast.error('دوربین در این آدرس در دسترس نیست', 'از «اسکن از روی عکس» استفاده کن یا نسخهٔ امن (HTTPS) را باز کن');
      return;
    }
    this.sceneMode = 'scan';
    this.cameraStarting = true;
    this.trackerLoading = true;
    this.cdr.detectChanges();
    const trackerReady = this.tracker.init().then(
      () => null,
      (err) => err || new Error('face-mesh-init-failed')
    );
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } },
        audio: false
      });
      this.stream = stream;
      this.cameraOn = true;
      this.cameraStarting = false;
      this.cdr.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 30));
      const video = this.videoRef?.nativeElement;
      if (video) {
        video.srcObject = stream;
        try {
          await video.play();
        } catch {
          // autoplay may be blocked; the stream stays attached for the next frame
        }
      }
    } catch {
      this.cameraStarting = false;
      this.stopCamera();
      this.cdr.detectChanges();
      this.toast.error('دسترسی به دوربین ممکن نشد', 'اجازه دسترسی به دوربین را بده یا از «اسکن از روی عکس» استفاده کن');
      return;
    }

    const trackerError = await trackerReady;
    if (trackerError) {
      this.trackerLoading = false;
      this.stopCamera();
      this.cdr.detectChanges();
      this.toast.error('موتور اسکن چهره بارگذاری نشد', 'اتصال اینترنت را بررسی کن و دوباره تلاش کن');
      return;
    }
    this.trackerLoading = false;
    if (!this.cameraOn || this.destroyed) {
      this.cdr.detectChanges();
      return;
    }
    void this.personMask.init().catch(() => undefined);
    this.beginScanning();
    this.cdr.detectChanges();
    this.startTrackerLoop();
  }

  async restartScan(): Promise<void> {
    if (this.cameraStarting || this.photoScanning || this.buildingBust) return;
    this.stopCamera();
    this.scanResult = null;
    this.viewPreset = null;
    this.sceneMode = 'scan';
    this.scanProgress = 0;
    this.cdr.detectChanges();
    await this.startScan();
  }

  private beginScanning(): void {
    this.rawLandmarks = null;
    this.captures = {};
    this.poseSince = 0;
    this.lastPoseYaw = null;
    this.bestCapture = null;
    this.scanProgress = 0;
    this.scanPrompt = 'به دوربین نگاه کن';
    this.faceDetected = false;
    this.scanStartTs = performance.now();
    this.scanning = true;
  }

  stopCamera(): void {
    this.stopTrackerLoop();
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    this.cameraOn = false;
    this.cameraStarting = false;
    this.trackerLoading = false;
    this.scanning = false;
    this.bestCapture = null;
    this.captures = {};
    this.faceDetected = false;
    this.rawLandmarks = null;
    const video = this.videoRef?.nativeElement;
    if (video) {
      try {
        video.pause();
      } catch {
        // ignore
      }
      video.srcObject = null;
    }
    const canvas = this.overlayCanvasRef?.nativeElement;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  private stopTrackerLoop(): void {
    if (this.loopRaf) {
      cancelAnimationFrame(this.loopRaf);
      this.loopRaf = 0;
    }
  }

  private startTrackerLoop(): void {
    this.stopTrackerLoop();
    this.zone.runOutsideAngular(() => {
      const step = async (ts: number): Promise<void> => {
        if (this.destroyed || !this.cameraOn) return;
        this.loopRaf = requestAnimationFrame((next) => void step(next));
        const video = this.videoRef?.nativeElement;
        if (!video || video.readyState < 2 || !video.videoWidth) return;
        if (this.tracker.busy) return;
        if (ts - this.lastSendTs < 38) return;
        this.lastSendTs = ts;
        const stream = this.stream;
        // Track the exact pixels we may retain; the live video can advance during inference.
        const sample = this.captureVideoCanvas(video);
        if (!sample) return;
        this.rawLandmarks = null;
        await this.tracker.sendFrame(sample);
        if (this.destroyed || !this.cameraOn || stream !== this.stream) return;
        const lm = this.rawLandmarks;
        this.drawLiveOverlay(video, lm);
        this.handleTracked(lm, sample);
      };
      this.loopRaf = requestAnimationFrame((ts) => void step(ts));
    });
  }

  private handleTracked(lm: ScanLandmark[] | null, sample: HTMLCanvasElement): void {
    const detected = !!lm && lm.length >= 468;
    if (detected !== this.faceDetected) {
      this.zone.run(() => {
        this.faceDetected = detected;
        this.cdr.detectChanges();
      });
    }
    if (!this.scanning) return;

    const now = performance.now();
    if (now - this.scanStartTs > SCAN_TIMEOUT_MS) {
      this.failScan('هر سه نما ثبت نشد؛ روبه‌رو، چپ و راست را طبق راهنما ثبت کن');
      return;
    }
    if (!detected) {
      this.poseSince = 0;
      this.bestCapture = null;
      this.lastPoseYaw = null;
      this.updateScanHud(this.scanProgress, 'صورتت را داخل کادر دوربین قرار بده');
      return;
    }

    let minX = 1;
    let maxX = 0;
    let minY = 1;
    let maxY = 0;
    for (const p of lm) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const stage: CaptureAngle = !this.captures.front ? 'front' : !this.captures.left ? 'left' : 'right';
    const progress = stage === 'front' ? 0 : stage === 'left' ? 33 : 67;
    const aspect = sample.width / sample.height;
    const { yaw, roll } = measureScanPose(lm, aspect);
    const relativeYaw = yaw - (this.captures.front?.yaw ?? 0);
    const turn = stage === 'left' ? relativeYaw : -relativeYaw;
    const angleOK = stage === 'front' ? Math.abs(yaw) < 0.15 : turn > 0.42 && turn < 0.85;
    const fits = minX > 0.08 && maxX < 0.92 && minY > 0.095 && maxY < 0.79 && maxY - minY < 0.55;
    const steady = Math.abs(yaw - (this.lastPoseYaw ?? yaw)) < 0.09;
    this.lastPoseYaw = yaw;
    if (!fits || !angleOK || !steady || Math.abs(roll) > 0.21) {
      this.poseSince = 0;
      this.bestCapture = null;
      const direction = stage === 'left' ? 'چپ' : 'راست';
      const prompt = !fits ? 'کمی دورتر بایست و سر و شانه‌ها را داخل کادر بگذار'
        : Math.abs(roll) > 0.21 ? 'سر را صاف نگه دار'
        : stage === 'front' ? 'مستقیم به دوربین نگاه کن'
        : turn >= 0.85 ? 'کمی به سمت دوربین برگرد'
        : `سر و شانه‌ها را با هم کمی به ${direction} بچرخان`;
      this.updateScanHud(progress, prompt);
      return;
    }
    if (!this.poseSince) this.poseSince = now;
    const sharpness = this.faceSharpness(sample, minX, minY, maxX, maxY);
    if (!this.bestCapture || sharpness > this.bestCapture.sharpness) {
      this.bestCapture = { sharpness, view: { landmarks: lm.map((p) => ({ ...p })), texture: sample, aspect, yaw } };
    }
    if (now - this.poseSince < SCAN_STABLE_MS) {
      this.updateScanHud(progress, 'همین زاویه را لحظه‌ای نگه دار');
      return;
    }
    this.captures[stage] = this.bestCapture.view;
    this.bestCapture = null;
    this.poseSince = 0;
    if (stage === 'right') void this.finishScan(this.captures.front, this.captures.left, this.captures.right);
  }

  private updateScanHud(pct: number, prompt: string): void {
    if (pct === this.scanProgress && prompt === this.scanPrompt) return;
    this.zone.run(() => {
      this.scanProgress = pct;
      this.scanPrompt = prompt;
      this.cdr.detectChanges();
    });
  }

  private async finishScan(front: CaptureView, left: CaptureView, right: CaptureView): Promise<void> {
    this.stopCamera();
    this.zone.run(() => {
      this.buildingBust = true;
      this.scanProgress = 100;
      this.cdr.detectChanges();
    });
    try {
      for (const view of [front, left, right]) {
        try {
          view.mask = await this.personMask.segment(view.texture, view.texture.width, view.texture.height);
        } catch {
          view.mask = null;
        }
        if (this.destroyed) return;
      }
      this.zone.run(() => {
        this.scanResult = { ...front, sides: [left, right] };
        this.resultView = 'photo';
        this.setViewPreset('front');
        void this.ensureLiveGlasses();
        this.sceneMode = 'result';
        this.autoRotate3d = false;
        this.toast.success('هر سه نما ثبت شد', 'فریم را از روبه‌رو و دو طرف بررسی کن');
      });
    } finally {
      if (!this.destroyed) this.zone.run(() => {
        this.buildingBust = false;
        this.cdr.detectChanges();
      });
    }
  }

  /** Rank frames within a single held pose by local detail; this does not sharpen pixels. */
  private faceSharpness(sample: HTMLCanvasElement, x0: number, y0: number, x1: number, y1: number): number {
    const tile = this.sharpnessTile ??= document.createElement('canvas');
    if (tile.width !== 96 || tile.height !== 96) tile.width = tile.height = 96;
    const ctx = tile.getContext('2d', { willReadFrequently: true });
    if (!ctx) return 0;
    ctx.drawImage(sample, x0 * sample.width, y0 * sample.height, (x1 - x0) * sample.width, (y1 - y0) * sample.height, 0, 0, 96, 96);
    const pixels = ctx.getImageData(0, 0, 96, 96).data;
    const luma = (i: number) => 0.21 * pixels[i] + 0.72 * pixels[i + 1] + 0.07 * pixels[i + 2];
    let energy = 0;
    for (let y = 16; y < 80; y += 2) {
      for (let x = 16; x < 80; x += 2) {
        const i = (y * 96 + x) * 4;
        const lap = 4 * luma(i) - luma(i - 8) - luma(i + 8) - luma(i - 768) - luma(i + 768);
        energy += Math.min(lap * lap, 900);
      }
    }
    return energy;
  }

  private failScan(message: string): void {
    this.zone.run(() => {
      this.stopCamera();
      this.scanProgress = 0;
      this.cdr.detectChanges();
      this.toast.error(message, 'دوباره تلاش کن یا از «اسکن از روی عکس» استفاده کن');
    });
  }

  // ---------- live overlay (webcam + tracked frame) ----------
  private drawLiveOverlay(video: HTMLVideoElement, lm: ScanLandmark[] | null): void {
    const canvas = this.overlayCanvasRef?.nativeElement;
    const stage = this.stageRef?.nativeElement;
    if (!canvas || !stage) return;
    const sw = stage.clientWidth;
    const sh = stage.clientHeight;
    if (!sw || !sh) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.round(sw * dpr);
    const ch = Math.round(sh * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    if (!lm || lm.length < 400) return;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const scale = Math.max(sw / vw, sh / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    const ox = (sw - dw) / 2;
    const oy = (sh - dh) / 2;
    const map = (i: number): { x: number; y: number } => {
      const p = lm[i];
      return { x: ox + (1 - p.x) * dw, y: oy + p.y * dh };
    };

    const tess = window.FACEMESH_TESSELATION;
    if (tess && tess.length) {
      ctx.beginPath();
      for (let i = 0; i < tess.length; i++) {
        const a = map(tess[i][0]);
        const b = map(tess[i][1]);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.strokeStyle = 'rgba(255, 246, 232, 0.3)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }

    const oval = window.FACEMESH_FACE_OVAL;
    if (oval && oval.length) {
      ctx.beginPath();
      for (let i = 0; i < oval.length; i++) {
        const a = map(oval[i][0]);
        const b = map(oval[i][1]);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.strokeStyle = 'rgba(255, 224, 170, 0.95)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(255, 240, 214, 0.85)';
    for (let i = 0; i < lm.length; i += 2) {
      const p = map(i);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.05, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(ox + dw, oy);
    ctx.scale(-1, 1);
    this.drawTrackedFrame(ctx, lm, dw, dh);
    ctx.restore();
  }

  private get glassesKey(): string {
    return `${this.selectedProduct?.id || 0}-${this.lensType}`;
  }

  private async ensureLiveGlasses(): Promise<void> {
    const key = this.glassesKey;
    if (key === this.liveGlassesKey && this.liveGlassesImg) {
      this.drawPhotoPreview();
      return;
    }
    await Promise.resolve();
    if (this.destroyed || key !== this.glassesKey) return;
    this.cdr.detectChanges();
    const svgEl = this.glassesSvgRef?.nativeElement;
    if (!svgEl) return;
    try {
      const clone = svgEl.cloneNode(true) as SVGSVGElement;
      clone.removeAttribute('class');
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', '400');
      clone.setAttribute('height', '170');
      if (this.lensType === 'clear') {
        clone.querySelector('[data-lens-glint]')?.remove();
        const opacity = ['0.13', '0.025', '0.09'];
        clone.querySelectorAll('#lens-clear stop').forEach((stop, i) => stop.setAttribute('stop-opacity', opacity[i]));
      }
      const xml = new XMLSerializer().serializeToString(clone);
      const img = await this.loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml));
      if (this.destroyed || key !== this.glassesKey) return;
      this.liveGlassesImg = img;
      this.liveGlassesKey = key;
      this.drawPhotoPreview();
    } catch {
      // overlay will retry on the next selection
    }
  }

  // ---------- photo scan fallback + drag & drop ----------
  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    input.value = '';
    if (file) void this.handleScanPhoto(file);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.dragOver = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.dragOver = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.dragOver = false;
    const files = event.dataTransfer?.files;
    if (files && files.length) void this.handleScanPhoto(files[0]);
  }

  async handleScanPhoto(file: File): Promise<void> {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.toast.error('فقط فایل تصویری مجاز است');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      this.toast.error('حجم عکس زیاد است', 'لطفاً عکسی کوچک‌تر از ۱۵ مگابایت انتخاب کن');
      return;
    }
    if (this.photoScanning || this.buildingBust) return;
    this.sceneMode = 'scan';
    this.stopCamera();
    this.photoScanning = true;
    this.trackerLoading = true;
    this.cdr.detectChanges();
    const trackerReady = this.tracker.init().then(
      () => null,
      (err) => err || new Error('face-mesh-init-failed')
    );
    try {
      const dataUrl = await this.readFileAsDataUrl(file);
      const img = await this.loadImage(dataUrl);
      const canvas = this.imageToCanvas(img, 800);
      const trackerError = await trackerReady;
      if (trackerError) {
        this.toast.error('موتور اسکن چهره بارگذاری نشد', 'اتصال اینترنت را بررسی کن و دوباره تلاش کن');
        return;
      }
      const lm = await this.tracker.detect(canvas);
      if (!lm || lm.length < 468) {
        this.toast.error('چهره در عکس پیدا نشد', 'از یک عکس روبه‌رو و واضح با نور کافی استفاده کن');
        return;
      }
      const mask = await this.personMask.segment(canvas, canvas.width, canvas.height).catch(() => null);
      if (this.destroyed) return;
      this.scanResult = {
        landmarks: lm.map((p) => ({ x: p.x, y: p.y, z: p.z })),
        texture: canvas,
        aspect: canvas.width / canvas.height,
        mask
      };
      this.resultView = 'photo';
      this.setViewPreset('front');
      void this.ensureLiveGlasses();
      this.sceneMode = 'result';
      this.autoRotate3d = false;
      this.toast.success('پیش‌نمایش آماده است', 'فریم دلخواه را روی عکس امتحان کن');
    } catch {
      this.toast.error('اسکن عکس ممکن نشد', 'لطفاً عکس دیگری امتحان کن');
    } finally {
      this.photoScanning = false;
      this.trackerLoading = false;
      this.cdr.detectChanges();
    }
  }

  // ---------- prescription ----------
  onPrescriptionSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.toast.error('فقط تصویر نسخه پزشک مجاز است');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      this.prescriptionUrl = String(reader.result || '');
      this.prescriptionName = file.name;
    };
    reader.onerror = () => this.toast.error('خواندن تصویر نسخه ممکن نشد');
    reader.readAsDataURL(file);
  }

  clearPrescription(): void {
    this.prescriptionUrl = null;
    this.prescriptionName = '';
  }

  // ---------- save image ----------
  async saveImage(): Promise<void> {
    if (this.saving) return;
    this.saving = true;
    try {
      let blob: Blob = null;
      const name = `msn-optic-try-on-${this.selectedProduct?.id || 'frame'}`;
      if (this.sceneMode === 'result' && this.scanResult) {
        if (this.resultView === 'photo') {
          await this.ensureLiveGlasses();
          const canvas = this.previewCanvas;
          if (!canvas) throw new Error('preview-unavailable');
          blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => b ? resolve(b) : reject(new Error('blob-failed')), 'image/png'));
        } else {
          const snap = this.scan3dRef?.snapshot();
          if (!snap) throw new Error('snapshot-failed');
          const res = await fetch(snap);
          blob = await res.blob();
        }
      } else if (this.cameraOn) {
        blob = await this.captureLiveBlob();
      } else {
        this.toast.info('اول چهره را با دوربین یا عکس اسکن کن');
        return;
      }
      this.downloadBlob(blob, `${name}.png`);
      this.toast.success('تصویر ذخیره شد', 'می‌توانی آن را با دوستانت به اشتراک بگذاری');
    } catch {
      this.toast.error('ذخیره تصویر ممکن نشد', 'لطفاً دوباره تلاش کن');
    } finally {
      this.saving = false;
      this.cdr.detectChanges();
    }
  }

  private async captureLiveBlob(): Promise<Blob> {
    const video = this.videoRef?.nativeElement;
    if (!video || video.readyState < 2 || !video.videoWidth) throw new Error('video-not-ready');
    const W = 900;
    const H = 1125;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas-unsupported');
    const scale = Math.max(W / video.videoWidth, H / video.videoHeight);
    const dw = video.videoWidth * scale;
    const dh = video.videoHeight * scale;
    ctx.save();
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.restore();
    const overlay = this.overlayCanvasRef?.nativeElement;
    if (overlay && overlay.width) ctx.drawImage(overlay, 0, 0, W, H);
    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('blob-failed'))), 'image/png');
    });
  }

  private downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  private captureVideoCanvas(video: HTMLVideoElement): HTMLCanvasElement {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return null;
    const maxSide = 800;
    const scale = Math.min(1, maxSide / Math.max(vw, vh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  private imageToCanvas(img: HTMLImageElement, maxSide: number): HTMLCanvasElement {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const scale = Math.min(1, maxSide / Math.max(iw, ih));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(iw * scale));
    canvas.height = Math.max(1, Math.round(ih * scale));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  private readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('file-read-failed'));
      reader.readAsDataURL(file);
    });
  }

  private loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('image-load-failed'));
      img.src = src;
    });
  }

  // ---------- basket ----------
  addToBasket(): void {
    if (!this.selectedProduct || this.lensOnly || this.adding) return;
    this.adding = true;
    this.basketService.addItemToBasket(this.selectedProduct, 1).subscribe({
      next: () => {
        this.adding = false;
        const lensTitle = this.lensOptions.find((l) => l.key === this.lensType)?.title || '';
        this.toast.success('به سبد خرید اضافه شد', `${this.selectedProduct.title} • ${lensTitle}`);
        if (this.prescriptionUrl) {
          this.toast.info('تصویر نسخه پزشک ثبت شد', 'همراه سفارش شما بررسی می‌شود');
        }
        this.router.navigate(['/basket']);
      },
      error: () => {
        this.adding = false;
        this.toast.error('افزودن به سبد خرید ممکن نشد', 'لطفاً دوباره تلاش کن');
      }
    });
  }

  private clamp(value: number, min: number, max: number): number {
    if (isNaN(value)) return min;
    return Math.min(max, Math.max(min, value));
  }
}
