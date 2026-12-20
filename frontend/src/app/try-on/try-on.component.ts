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

const SCAN_TARGET_SCORE = 1050;
const SCAN_FALLBACK_MS = 15000;
const SCAN_FALLBACK_END_MS = 20000;
const SCAN_TIMEOUT_MS = 35000;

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
  private smoothLandmarks: ScanLandmark[] = null;
  private loopRaf = 0;
  private lastSendTs = 0;
  private destroyed = false;
  private scanStartTs = 0;
  private scanScore = 0;
  private scanFrames = 0;
  private coverage = { center: false, left: false, right: false };
  private finishHoldSince = 0;

  private liveGlassesImg: HTMLImageElement = null;
  private liveGlassesKey = '';
  private liveGlassesBusy = false;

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
  }

  setLens(key: string): void {
    this.lensType = key as LensKind;
    void this.ensureLiveGlasses();
  }

  // ---------- frame scale ----------
  setFrameScale(value: string | number): void {
    this.frameScale = this.clamp(Number(value), 70, 140);
  }

  bumpFrameScale(delta: number): void {
    this.frameScale = this.clamp(this.frameScale + delta, 70, 140);
  }

  resetFrameScale(): void {
    this.frameScale = 100;
  }

  toggleAutoRotate(): void {
    this.autoRotate3d = !this.autoRotate3d;
  }

  setSceneMode(mode: TryOnScene): void {
    if (mode === 'result' && !this.scanResult) return;
    if (mode === 'scan' && this.cameraOn) this.stopCamera();
    this.sceneMode = mode;
  }

  on3dUnavailable(): void {
    this.toast.info('نمایش سه‌بعدی در این مرورگر فعال نیست', 'مرورگر دیگری را امتحان کن');
  }

  // ---------- camera scan ----------
  async startScan(): Promise<void> {
    if (this.cameraStarting || this.scanning || this.photoScanning) return;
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
    this.cdr.detectChanges();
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

    this.trackerLoading = true;
    this.cdr.detectChanges();
    try {
      await this.tracker.init();
    } catch {
      this.trackerLoading = false;
      this.stopCamera();
      this.cdr.detectChanges();
      this.toast.error('موتور اسکن چهره بارگذاری نشد', 'صفحه را دوباره باز کن');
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
    if (this.cameraStarting || this.photoScanning) return;
    this.stopCamera();
    this.scanResult = null;
    this.sceneMode = 'scan';
    this.scanProgress = 0;
    this.cdr.detectChanges();
    await this.startScan();
  }

  private beginScanning(): void {
    this.smoothLandmarks = null;
    this.rawLandmarks = null;
    this.scanFrames = 0;
    this.scanScore = 0;
    this.coverage = { center: false, left: false, right: false };
    this.finishHoldSince = 0;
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
        this.rawLandmarks = null;
        await this.tracker.sendFrame(video);
        if (this.destroyed || !this.cameraOn) return;
        const lm = this.rawLandmarks;
        this.drawLiveOverlay(video, lm);
        this.handleTracked(lm, video);
      };
      this.loopRaf = requestAnimationFrame((ts) => void step(ts));
    });
  }

  private handleTracked(lm: ScanLandmark[] | null, video: HTMLVideoElement): void {
    const detected = !!lm && lm.length >= 400;
    if (detected !== this.faceDetected) {
      this.zone.run(() => {
        this.faceDetected = detected;
        this.cdr.detectChanges();
      });
    }
    if (!this.scanning) return;

    const now = performance.now();
    if (!detected) {
      if (now - this.scanStartTs > SCAN_TIMEOUT_MS) {
        this.failScan('چهره‌ای در دوربین تشخیص داده نشد');
        return;
      }
      this.updateScanHud(this.scanProgress, 'صورتت را داخل کادر دوربین قرار بده');
      return;
    }

    if (!this.smoothLandmarks) {
      this.smoothLandmarks = lm.map((p) => ({ x: p.x, y: p.y, z: p.z }));
    } else {
      for (let i = 0; i < lm.length; i++) {
        const s = this.smoothLandmarks[i];
        const p = lm[i];
        s.x += (p.x - s.x) * 0.5;
        s.y += (p.y - s.y) * 0.5;
        s.z += (p.z - s.z) * 0.5;
      }
    }

    const yaw = this.estimateYaw(lm);
    if (Math.abs(yaw) < 0.18) this.coverage.center = true;
    else if (yaw < -0.22) this.coverage.left = true;
    else if (yaw > 0.22) this.coverage.right = true;

    this.scanFrames++;
    const frontal = Math.max(0, 1 - Math.abs(yaw) / 0.55);
    const covered = (this.coverage.center ? 1 : 0) + (this.coverage.left ? 1 : 0) + (this.coverage.right ? 1 : 0);
    this.scanScore += 0.55 + frontal * 0.85 + covered * 0.22;

    const elapsed = now - this.scanStartTs;
    let pct = Math.min(100, Math.round((this.scanScore / SCAN_TARGET_SCORE) * 100));
    if (elapsed > SCAN_FALLBACK_MS) {
      const fallback = Math.min(100, Math.round((elapsed / SCAN_FALLBACK_END_MS) * 100));
      pct = Math.max(pct, fallback);
    }

    // Keep the whole head inside the frame: a cropped forehead or hair cannot be reconstructed.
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
    const tooClose =
      minX < 0.035 || maxX > 0.965 || minY < 0.035 || maxY > 0.93 || maxX - minX > 0.78;

    let prompt = 'عالی! در حال تکمیل اسکن...';
    if (tooClose) prompt = 'کمی دورتر بایست تا کل سر، موها و شانه‌ها در کادر جا شود';
    else if (!this.coverage.center) prompt = 'به دوربین نگاه کن';
    else if (!this.coverage.left) prompt = 'کمی صورتت را به چپ بچرخان';
    else if (!this.coverage.right) prompt = 'حالا کمی صورتت را به راست بچرخان';

    if (pct >= 100) {
      if (Math.abs(yaw) <= 0.2) {
        void this.finishScan(video, lm);
        return;
      }
      if (!this.finishHoldSince) this.finishHoldSince = now;
      if (now - this.finishHoldSince > 1800) {
        void this.finishScan(video, lm);
        return;
      }
      this.updateScanHud(100, 'برای ثبت نهایی، روبه‌روی دوربین نگاه کن');
      return;
    }
    this.updateScanHud(pct, prompt);
  }

  private updateScanHud(pct: number, prompt: string): void {
    if (pct === this.scanProgress && prompt === this.scanPrompt) return;
    this.zone.run(() => {
      this.scanProgress = pct;
      this.scanPrompt = prompt;
      this.cdr.detectChanges();
    });
  }

  private async finishScan(video: HTMLVideoElement, current?: ScanLandmark[]): Promise<void> {
    // Prefer the raw landmarks of the very frame being captured so the texture and the
    // 3D mesh line up exactly (a smoothed/turned pose can distort the nose).
    const source =
      current && current.length >= 400
        ? current
        : this.rawLandmarks && this.rawLandmarks.length >= 400
        ? this.rawLandmarks
        : this.smoothLandmarks;
    const lm = source ? source.map((p) => ({ x: p.x, y: p.y, z: p.z })) : null;
    if (!lm) {
      this.failScan('اسکن کامل نشد');
      return;
    }
    const texture = this.captureVideoCanvas(video);
    if (!texture) {
      this.failScan('گرفتن تصویر از دوربین ممکن نشد');
      return;
    }
    const aspect = texture.width / texture.height;
    this.stopCamera();
    this.zone.run(() => {
      this.scanProgress = 100;
      this.cdr.detectChanges();
    });
    let mask: HTMLCanvasElement = null;
    try {
      mask = await this.personMask.segment(texture, texture.width, texture.height);
    } catch {
      mask = null;
    }
    if (this.destroyed) return;
    this.zone.run(() => {
      this.scanResult = { landmarks: lm, texture, aspect, mask };
      this.sceneMode = 'result';
      this.autoRotate3d = true;
      this.cdr.detectChanges();
      this.toast.success('اسکن چهره کامل شد', 'مدل سه‌بعدی ساخته شد؛ آن را بچرخان و فریم را عوض کن');
    });
  }

  private failScan(message: string): void {
    this.zone.run(() => {
      this.stopCamera();
      this.scanProgress = 0;
      this.cdr.detectChanges();
      this.toast.error(message, 'دوباره تلاش کن یا از «اسکن از روی عکس» استفاده کن');
    });
  }

  private estimateYaw(lm: ScanLandmark[]): number {
    const left = lm[234];
    const right = lm[454];
    if (!left || !right) return 0;
    const width = Math.hypot(right.x - left.x, right.y - left.y) || 1;
    const midX = (lm[33].x + lm[263].x) / 2;
    return this.clamp(((lm[1].x - midX) / width) * 2.4, -1.2, 1.2);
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

    if (!this.lensOnly && this.design && this.shape && this.liveGlassesImg) {
      const eA = map(33);
      const eB = map(263);
      const eyeMidX = (eA.x + eB.x) / 2;
      const eyeMidY = (eA.y + eB.y) / 2;
      const eyeDist = Math.hypot(eB.x - eA.x, eB.y - eA.y);
      const roll = Math.atan2(eB.y - eA.y, eB.x - eA.x);
      const yaw = this.estimateYaw(lm);
      const yawScaleX = Math.max(0.45, Math.cos(Math.min(1.15, Math.abs(yaw))));
      const ow = eyeDist * 1.5 * (this.frameScale / 100);
      const oh = ow * (170 / 400);
      ctx.save();
      ctx.translate(eyeMidX, eyeMidY + eyeDist * 0.02);
      ctx.rotate(roll);
      ctx.scale(yawScaleX, 1);
      ctx.shadowColor = 'rgba(20, 15, 8, 0.28)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 5;
      ctx.drawImage(this.liveGlassesImg, -ow / 2, -oh / 2, ow, oh);
      ctx.restore();
    }
  }

  private async ensureLiveGlasses(): Promise<void> {
    const key = `${this.selectedProduct?.id || 0}-${this.lensType}`;
    if (key === this.liveGlassesKey && this.liveGlassesImg) return;
    if (this.liveGlassesBusy) return;
    const svgEl = this.glassesSvgRef?.nativeElement;
    if (!svgEl) return;
    this.liveGlassesBusy = true;
    try {
      const clone = svgEl.cloneNode(true) as SVGSVGElement;
      clone.removeAttribute('class');
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', '400');
      clone.setAttribute('height', '170');
      const xml = new XMLSerializer().serializeToString(clone);
      const img = await this.loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml));
      this.liveGlassesImg = img;
      this.liveGlassesKey = key;
    } catch {
      // overlay will retry on the next selection
    } finally {
      this.liveGlassesBusy = false;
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
    if (this.photoScanning) return;
    this.sceneMode = 'scan';
    this.stopCamera();
    this.photoScanning = true;
    this.trackerLoading = true;
    this.cdr.detectChanges();
    try {
      const dataUrl = await this.readFileAsDataUrl(file);
      const img = await this.loadImage(dataUrl);
      const canvas = this.imageToCanvas(img, 800);
      const lm = await this.tracker.detect(canvas);
      if (!lm || lm.length < 400) {
        this.toast.error('چهره در عکس پیدا نشد', 'از یک عکس روبه‌رو و واضح با نور کافی استفاده کن');
        return;
      }
      let mask: HTMLCanvasElement = null;
      try {
        mask = await this.personMask.segment(canvas, canvas.width, canvas.height);
      } catch {
        mask = null;
      }
      this.scanResult = {
        landmarks: lm.map((p) => ({ x: p.x, y: p.y, z: p.z })),
        texture: canvas,
        aspect: canvas.width / canvas.height,
        mask
      };
      this.sceneMode = 'result';
      this.autoRotate3d = true;
      this.toast.success('عکس اسکن شد', 'مدل سه‌بعدی چهره ساخته شد؛ آن را بچرخان');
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
      const name = `msn-optic-3d-scan-${this.selectedProduct?.id || 'frame'}`;
      if (this.sceneMode === 'result' && this.scanResult) {
        const snap = this.scan3dRef?.snapshot();
        if (!snap) throw new Error('snapshot-failed');
        const res = await fetch(snap);
        blob = await res.blob();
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
