import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  NgZone,
  OnDestroy,
  OnInit,
  QueryList,
  ViewChild,
  ViewChildren
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { LensEngine } from '../shared/lens-engine/lens-engine';
import { LensRenderer } from '../shared/lens-engine/lens-renderer';
import { BLEND_MODES, cloneCalibration, DEFAULT_LENS_PRESET, LENS_PRESETS } from '../shared/lens-engine/lens-presets';
import { RAINBOW_CATALOG } from '../shared/lens-engine/lens-catalog';
import { DEFAULT_QUALITY_THRESHOLDS } from '../shared/lens-engine/quality-gate';
import { BlendMode, EyeGeometry, LensCalibration, LensFrameAnalysis, LensPreset, QualityIssue } from '../shared/lens-engine/lens-types';
import { faDigits, LensCatalogApiService } from '../shared/lens-catalog/lens-catalog.service';

interface SampleItem {
  id: string;
  name: string;
  hint: string;
  kind: 'good' | 'negative';
  url: string;
}

type NumericCalibrationKey =
  | 'opacity'
  | 'limbusStrength'
  | 'limbusFeather'
  | 'highlightPreserve'
  | 'saturation'
  | 'brightness'
  | 'pupilSoftness';

interface SpecForm {
  orderNo: string;
  date: string;
  brand: string;
  productName: string;
  sku: string;
  targetMarket: string;
  quantity: string;
  replacement: string;
  packType: string;
  shelfLife: string;
  material: string;
  waterContent: string;
  dkt: string;
  modulus: string;
  uvBlock: string;
  baseCurve: string;
  diameter: string;
  centerThickness: string;
  powerRange: string;
  cylAxis: string;
  addPower: string;
  colorName: string;
  colorRef: string;
  colorTolerance: string;
  tintType: string;
  printedIrisDiameter: string;
  pupilHole: string;
  limbusWidth: string;
  pigmentCoverage: string;
  pigmentType: string;
  encapsulation: string;
  artworkRev: string;
  printMethod: string;
  sterilization: string;
  standards: string;
  docs: string;
  goldenSample: string;
  notes: string;
}

type SpecFormKey = keyof SpecForm;

const SPEC_STORAGE_KEY = 'msn-optic-lens-spec-v1';

interface UiMetrics {
  detectMs: number;
  geometryMs: number;
  qualityMs: number;
  totalMs: number;
  fps: number;
  landmarkCount: number;
  refine: boolean;
  frameCount: number;
}

type EngineState = 'idle' | 'loading' | 'ready' | 'error';
type CameraState = 'off' | 'starting' | 'on' | 'error';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string);
}

@Component({
  selector: 'app-lens-poc',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [CommonModule, RouterLink],
  templateUrl: './lens-poc.component.html',
  styleUrls: ['./lens-poc.component.scss']
})
export class LensPocComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('compareBox') compareBox!: ElementRef<HTMLDivElement>;
  @ViewChild('overlayCanvas') overlayCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('videoEl') videoEl!: ElementRef<HTMLVideoElement>;
  @ViewChild('fileInput') fileInput!: ElementRef<HTMLInputElement>;
  @ViewChildren('eyeZoomCanvas') eyeZoomCanvases!: QueryList<ElementRef<HTMLCanvasElement>>;

  readonly samples: SampleItem[] = [
    {
      id: 'frontal',
      name: 'پرترهٔ روبه‌رو',
      hint: 'نمونهٔ مناسب',
      kind: 'good',
      url: 'assets/lens-poc/samples/frontal-portrait.jpg'
    },
    {
      id: 'studio',
      name: 'پرترهٔ استودیویی',
      hint: 'نمونهٔ مناسب',
      kind: 'good',
      url: 'assets/lens-poc/samples/studio-portrait.jpg'
    },
    {
      id: 'man',
      name: 'پرترهٔ آقا',
      hint: 'نمونهٔ مناسب',
      kind: 'good',
      url: 'assets/lens-poc/samples/man-portrait.jpg'
    },
    {
      id: 'blur',
      name: 'تار و مورب',
      hint: 'نمونهٔ منفی',
      kind: 'negative',
      url: 'assets/lens-poc/samples/negative-blur-angle.jpg'
    },
    {
      id: 'occlusion',
      name: 'پوشیدگی با مو',
      hint: 'نمونهٔ منفی',
      kind: 'negative',
      url: 'assets/lens-poc/samples/negative-occlusion.jpg'
    }
  ];

  readonly rainbowCatalog = RAINBOW_CATALOG;
  presets: LensPreset[] = LENS_PRESETS;
  readonly blendModes = BLEND_MODES;
  readonly minIrisRequiredPx = DEFAULT_QUALITY_THRESHOLDS.minIrisDiameterPx;
  readonly faDigits = faDigits;

  // Catalog source state
  isPublicPage = false;
  catalogSource: 'static' | 'api' = 'static';
  catalogLoading = true;
  catalogFallbackNote = '';
  catalogCountLabel = '۲۴ مدل · Rainbow';
  private catalogPromise: Promise<void> | null = null;

  // Selection / mode state
  selectedSampleId: string | null = null;
  selectedPreset: LensPreset = DEFAULT_LENS_PRESET;
  calibration: LensCalibration = cloneCalibration(DEFAULT_LENS_PRESET.calibration);
  showDebug = false;
  showDebugOverlay = false;
  adaptiveIris = true;
  zoom = 1;
  panX = 0;
  panY = 0;
  readonly zoomMax = 4;
  panningZoom = false;
  splitPercent = 50;
  mode: 'photo' | 'live' = 'photo';
  readonly zoomLevels = [1, 2, 3, 4];
  eyeZoomLevel = 2;
  eyeZoomOpen = false;
  samplePickerOpen = false;
  specSheetOpen = false;
  specPrintError = '';
  specForm: SpecForm = this.defaultSpecForm();
  readonly replacementOptions = ['روزانه', 'ماهانه', 'فصلی', 'سالانه'];
  readonly packOptions = ['بلیستر ۲ عددی', 'بلیستر ۶ عددی', 'بلیستر ۳۰ عددی', 'ویال'];
  readonly tintOptions = ['پوشاننده (Opaque)', 'تقویتی (Enhancement)', 'حلقه‌ای (Circle)'];
  readonly pigmentOptions = ['اکسید آهن', 'تیتانیوم دی‌اکسید (TiO₂)', 'پیگمنت آلی', 'ترکیبی'];
  readonly encapsulationOptions = ['کپسوله‌شده (Sandwich)', 'چاپ سطحی (Surface print)'];
  readonly sterilizationOptions = ['حرارت مرطوب (Autoclave)', 'اشعهٔ گاما (Gamma)', 'اتیلن‌اکساید (EtO)'];
  techTab: 'calibration' | 'quality' | 'perf' = 'calibration';

  // Photo state
  hasPhoto = false;
  sourceImage: HTMLImageElement | null = null;
  currentSourceUrl = '';
  photoName = '';
  aspectRatio = 1.5;
  dragActive = false;
  photoError = '';

  // Engine / analysis state
  engineState: EngineState = 'idle';
  engineError = '';
  analysisBusy = false;
  analysisStage: 'idle' | 'image' | 'engine' | 'analyzing' = 'idle';
  currentAnalysis: LensFrameAnalysis | null = null;
  photoAnalysis: LensFrameAnalysis | null = null;

  metrics: UiMetrics = {
    detectMs: 0,
    geometryMs: 0,
    qualityMs: 0,
    totalMs: 0,
    fps: 0,
    landmarkCount: 0,
    refine: false,
    frameCount: 0
  };
  backendLabel = '—';
  backendDetail = '';
  textureReady = false;

  // Camera state
  cameraState: CameraState = 'off';
  cameraError = '';

  private readonly engine = new LensEngine();
  private renderer: LensRenderer | null = null;
  private textureImage: HTMLImageElement | null = null;
  private readonly textureCache = new Map<string, Promise<HTMLImageElement>>();
  private photoToken = 0;
  private cameraToken = 0;
  private cameraStream: MediaStream | null = null;
  private liveTimer: number | null = null;
  private liveBusy = false;
  private destroyed = false;
  private lastLiveTs = 0;
  private fpsSmoothed = 0;
  private resizeObserver: ResizeObserver | null = null;
  private draggingSplit = false;
  private panStart = { x: 0, y: 0, panX: 0, panY: 0 };

  constructor(
    private readonly zone: NgZone,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly lensCatalogApi: LensCatalogApiService
  ) {}

  ngOnInit(): void {
    const routeData = this.route.snapshot.data || {};
    this.isPublicPage = routeData['publicTryOn'] === true || this.router.url.split('?')[0].startsWith('/lenses/try-on');
    this.engineState = this.engine.initialized ? 'ready' : 'idle';
    this.loadSpecForm();
    this.catalogPromise = this.loadCatalog();
  }

  ngAfterViewInit(): void {
    this.renderer = new LensRenderer(2, 2);
    this.renderer.onCanvasReplaced = (canvas) => this.mountRendererCanvas(canvas);
    this.mountRendererCanvas(this.renderer.canvas);
    this.refreshBackendLabel();
    this.eyeZoomCanvases.changes.subscribe(() => this.drawEyeZooms());

    if (typeof ResizeObserver !== 'undefined' && this.compareBox) {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.showDebugOverlay) this.drawDebugOverlay();
        this.drawEyeZooms();
      });
      this.resizeObserver.observe(this.compareBox.nativeElement);
    }

    void this.initialize();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.cameraToken++;
    this.photoToken++;
    this.stopCamera(true);
    this.stopSplitDrag();
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.currentSourceUrl && this.currentSourceUrl.startsWith('blob:')) {
      URL.revokeObjectURL(this.currentSourceUrl);
    }
    this.engine.dispose();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    if (this.showDebugOverlay) this.drawDebugOverlay();
    this.clampStagePan();
    this.drawEyeZooms();
  }

  // ---------------------------------------------------------------- getters

  get quality() {
    return this.currentAnalysis ? this.currentAnalysis.quality : null;
  }

  get stageTransform(): string {
    if (this.zoom === 1 && this.panX === 0 && this.panY === 0) return 'none';
    return `translate(${this.panX}px, ${this.panY}px) scale(${this.zoom})`;
  }

  get zoomPercent(): number {
    return Math.round(this.zoom * 100);
  }

  get stageStyle(): { [key: string]: string } {
    const ar = this.aspectRatio > 0.1 ? this.aspectRatio : 1.5;
    return {
      'aspect-ratio': String(ar),
      'max-width': `calc(var(--stage-h) * ${ar})`
    };
  }

  get eyeZoomEyes(): EyeGeometry[] {
    const eyes = this.currentAnalysis ? this.currentAnalysis.eyes : [];
    return [...eyes].sort((a, b) => a.center.x - b.center.x);
  }

  get beforeClipPath(): string {
    return `inset(0 ${100 - this.splitPercent}% 0 0)`;
  }

  get limbusColorHex(): string {
    const [r, g, b] = this.calibration.limbusColor;
    const hex = (v: number) =>
      Math.max(0, Math.min(255, Math.round(v * 255)))
        .toString(16)
        .padStart(2, '0');
    return `#${hex(r)}${hex(g)}${hex(b)}`;
  }

  get refineLabel(): string {
    if (!this.currentAnalysis || this.currentAnalysis.landmarkCount === 0) return '—';
    return this.currentAnalysis.landmarkCount >= 478 ? '۴۷۸ نقطه (دارای نقاط عنبیه)' : '۴۶۸ نقطه (بدون نقاط عنبیه)';
  }

  get statusText(): string {
    if (this.mode === 'live') {
      if (this.cameraState === 'starting') return 'در حال روشن‌کردن دوربین...';
      if (this.cameraState === 'error') return 'دوربین در دسترس نیست';
      if (!this.currentAnalysis) return 'در انتظار نخستین فریم دوربین...';
      if (!this.currentAnalysis.quality.faceDetected) return 'چهره در تصویر دوربین پیدا نشد';
      if (!this.currentAnalysis.quality.bothEyesDetected) return 'هر دو چشم تشخیص داده نشدند';
      return this.currentAnalysis.quality.pass ? 'ردیابی زندهٔ عنبیه فعال است' : 'ردیابی فعال است؛ کیفیت تصویر دوربین مناسب نیست';
    }
    if (this.analysisBusy) {
      if (this.analysisStage === 'engine' || this.engineState === 'loading') return 'در حال بارگذاری موتور تشخیص عنبیه...';
      if (this.analysisStage === 'image') return 'در حال خواندن تصویر...';
      return 'در حال تشخیص عنبیه و برازش لبهٔ لیمبال...';
    }
    if (!this.hasPhoto) return 'برای شروع یک نمونه یا عکس انتخاب کنید';
    if (this.engineState === 'error') return 'موتور تشخیص بارگذاری نشد';
    if (!this.currentAnalysis) return 'آمادهٔ تحلیل';
    if (!this.currentAnalysis.quality.faceDetected) return 'چهره‌ای در تصویر پیدا نشد';
    return this.currentAnalysis.quality.pass ? 'تحلیل کامل شد؛ کیفیت تصویر مناسب است' : 'تحلیل کامل شد؛ تصویر شرایط کیفیت لازم را ندارد';
  }

  get showLoadingOverlay(): boolean {
    if (this.mode === 'live') return this.cameraState === 'starting' || (this.cameraState === 'on' && !this.currentAnalysis);
    if (this.analysisStage === 'engine' || this.engineState === 'loading') return true;
    return this.analysisBusy && !this.currentAnalysis;
  }

  get loadingOverlayText(): string {
    if (this.mode === 'live' && this.cameraState === 'starting') return 'در حال روشن‌کردن دوربین...';
    if (this.engineState === 'loading') return 'بارگذاری مدل FaceMesh و نقاط عنبیه (بار اول ممکن است چند ثانیه طول بکشد)...';
    if (this.analysisStage === 'engine') return 'آماده‌سازی موتور تشخیص عنبیه...';
    if (this.analysisStage === 'image') return 'در حال خواندن تصویر...';
    if (this.mode === 'live') return 'در انتظار نخستین فریم دوربین...';
    return 'در حال تحلیل تصویر...';
  }

  // ---------------------------------------------------------------- init

  private async initialize(): Promise<void> {
    if (this.catalogPromise) await this.catalogPromise;
    if (this.destroyed) return;
    try {
      if (this.selectedPreset.textureUrl) {
        const img = await this.loadTexture(this.selectedPreset.textureUrl);
        if (this.destroyed) return;
        this.textureImage = img;
        this.textureReady = true;
      } else {
        this.textureImage = null;
        this.textureReady = false;
      }
      this.renderCurrent();
    } catch {
      if (!this.destroyed) {
        this.textureImage = null;
        this.textureReady = false;
        this.photoError = 'بارگذاری بافت لنز ناموفق بود.';
      }
    }
    if (this.destroyed) return;
    this.selectSample(this.samples[0]);
  }

  private mountRendererCanvas(canvas: HTMLCanvasElement): void {
    const host = this.compareBox ? this.compareBox.nativeElement.querySelector('.after-layer') : null;
    if (!host) return;
    host.innerHTML = '';
    canvas.classList.add('result-canvas');
    // The canvas is created outside the Angular template, so emulated style scoping would not reach `.result-canvas`.
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    host.appendChild(canvas);
  }

  private refreshBackendLabel(): void {
    const r = this.renderer;
    if (!r) return;
    if (r.backend === 'webgl') {
      this.backendLabel = 'WebGL';
      this.backendDetail = 'رندر تک‌پاس شیدر روی GPU';
    } else {
      this.backendLabel = 'Canvas2D';
      this.backendDetail = r.fallbackReason ? `نسخهٔ جایگزین (${r.fallbackReason})` : 'نسخهٔ جایگزین';
    }
  }

  // ---------------------------------------------------------------- photo selection

  selectSample(sample: SampleItem): void {
    this.stopCamera();
    this.resetStageZoom();
    this.selectedSampleId = sample.id;
    this.photoName = sample.name;
    this.photoError = '';
    const token = ++this.photoToken;
    void this.loadAndProcessPhoto(sample.url, token);
  }

  openFilePicker(): void {
    if (this.fileInput) this.fileInput.nativeElement.click();
  }

  onFileInput(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files && input.files[0];
    input.value = '';
    if (file) this.handleFile(file);
  }

  private handleFile(file: File): void {
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      this.photoError = 'فقط تصاویر JPG، PNG یا WebP پشتیبانی می‌شوند.';
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      this.photoError = 'حجم تصویر نباید بیشتر از ۱۲ مگابایت باشد.';
      return;
    }
    this.stopCamera();
    this.resetStageZoom();
    this.selectedSampleId = null;
    this.photoName = file.name;
    this.photoError = '';
    const url = URL.createObjectURL(file);
    const token = ++this.photoToken;
    void this.loadAndProcessPhoto(url, token);
  }

  onDragOver(ev: DragEvent): void {
    if (this.mode !== 'photo') return;
    ev.preventDefault();
    this.dragActive = true;
  }

  onDragLeave(ev: DragEvent): void {
    this.dragActive = false;
  }

  onDrop(ev: DragEvent): void {
    ev.preventDefault();
    this.dragActive = false;
    if (this.mode !== 'photo') return;
    const file = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
    if (file) this.handleFile(file);
  }

  private loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('image-load-failed'));
      img.src = url;
    });
  }

  private async loadAndProcessPhoto(url: string, token: number): Promise<void> {
    this.analysisBusy = true;
    this.analysisStage = 'image';
    this.currentAnalysis = null;
    this.photoAnalysis = null;
    this.metrics = { ...this.metrics, fps: 0, frameCount: 0 };
    try {
      const img = await this.loadImage(url);
      if (token !== this.photoToken || this.destroyed) return;

      if (this.currentSourceUrl && this.currentSourceUrl.startsWith('blob:') && this.currentSourceUrl !== url) {
        URL.revokeObjectURL(this.currentSourceUrl);
      }
      this.currentSourceUrl = url;
      this.sourceImage = img;
      this.hasPhoto = true;
      this.aspectRatio = img.naturalWidth / img.naturalHeight;
      this.mode = 'photo';
      this.renderCurrent();

      this.analysisStage = 'engine';
      await this.ensureEngine();
      if (token !== this.photoToken || this.destroyed) return;

      this.analysisStage = 'analyzing';
      const analysis = await this.engine.analyze(img, { temporal: false });
      if (token !== this.photoToken || this.destroyed || this.mode !== 'photo') return;
      this.photoAnalysis = analysis;
      this.currentAnalysis = analysis;
      this.updateMetrics(analysis, false);
      this.renderCurrent();
    } catch (err) {
      if (token !== this.photoToken || this.destroyed) return;
      const message = err instanceof Error ? err.message : '';
      if (message === 'image-load-failed') {
        this.photoError = 'خواندن تصویر ناموفق بود. فایل ممکن است آسیب‌دیده یا با فرمت ناشناخته باشد.';
      } else if (message === 'engine-init-failed') {
        this.photoError = this.engineError;
      } else {
        this.photoError = 'تحلیل تصویر با خطا مواجه شد. دوباره تلاش کنید.';
      }
    } finally {
      if (token === this.photoToken) {
        this.analysisBusy = false;
        this.analysisStage = 'idle';
      }
    }
  }

  private async ensureEngine(): Promise<void> {
    if (this.engine.initialized || this.engineState === 'ready') {
      this.engineState = 'ready';
      return;
    }
    if (this.engineState !== 'loading') this.engineState = 'loading';
    try {
      await this.engine.init();
      this.engineState = 'ready';
    } catch (err) {
      this.engineState = 'error';
      this.engineError =
        'بارگذاری موتور تشخیص عنبیه (MediaPipe FaceMesh) ناموفق بود. دسترسی به فایل‌های assets/mediapipe را بررسی و صفحه را دوباره باز کنید.';
      throw new Error('engine-init-failed');
    }
  }

  // ---------------------------------------------------------------- lens presets & calibration

  private async loadCatalog(): Promise<void> {
    const requested = (this.route.snapshot.queryParamMap.get('model') || '').trim().toLowerCase();
    this.catalogLoading = true;
    try {
      const response = await firstValueFrom(this.lensCatalogApi.getModels());
      const items = response && Array.isArray(response.items) ? response.items : [];
      if (!items.length) throw new Error('empty-catalog');
      const mapped = items.map((dto) => this.lensCatalogApi.toPreset(dto));
      if (this.destroyed) return;
      const requestedPreset = requested ? this.findPreset(mapped, requested) : null;
      const chosen = requestedPreset || this.findPreset(mapped, DEFAULT_LENS_PRESET.id) || mapped[0];
      this.presets = mapped;
      this.catalogSource = 'api';
      this.catalogFallbackNote = '';
      const brandName = items[0].brand?.name || RAINBOW_CATALOG.brand;
      this.catalogCountLabel = `${faDigits(mapped.length)} مدل · ${brandName}`;
      if (requested && !requestedPreset) {
        this.catalogFallbackNote = `مدل درخواستی «${requested}» در کاتالوگ منتشرشده پیدا نشد؛ مدل «${chosen.name}» نمایش داده می‌شود.`;
      }
      this.selectedPreset = chosen;
      this.calibration = cloneCalibration(chosen.calibration);
    } catch {
      if (this.destroyed) return;
      const fallback = requested ? this.findPreset(LENS_PRESETS, requested) : null;
      const chosen = fallback || DEFAULT_LENS_PRESET;
      this.presets = LENS_PRESETS;
      this.catalogSource = 'static';
      this.catalogCountLabel = `${faDigits(LENS_PRESETS.length)} مدل · Rainbow`;
      this.catalogFallbackNote =
        'کاتالوگ آنلاین در دسترس نبود؛ مدل‌ها از فهرست محلی نمایش داده می‌شوند و ممکن است آخرین تغییرات پنل مدیریت را نداشته باشند.';
      if (requested && !fallback) {
        this.catalogFallbackNote += ` مدل درخواستی «${requested}» پیدا نشد.`;
      }
      this.selectedPreset = chosen;
      this.calibration = cloneCalibration(chosen.calibration);
    } finally {
      this.catalogLoading = false;
    }
  }

  private findPreset(list: LensPreset[], idOrSlug: string): LensPreset | null {
    const key = (idOrSlug || '').trim().toLowerCase();
    if (!key) return null;
    return list.find((preset) => preset.id.toLowerCase() === key) || null;
  }

  selectPreset(preset: LensPreset): void {
    this.selectedPreset = preset;
    this.calibration = cloneCalibration(preset.calibration);
    if (this.isPublicPage) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { model: preset.id },
        queryParamsHandling: 'merge',
        replaceUrl: true
      });
    }
    void this.applyPresetTexture(preset);
  }

  private async applyPresetTexture(preset: LensPreset): Promise<void> {
    try {
      if (!preset.textureUrl) {
        if (this.destroyed || this.selectedPreset.id !== preset.id) return;
        this.textureImage = null;
        this.textureReady = false;
        this.renderCurrent();
        return;
      }
      const img = await this.loadTexture(preset.textureUrl);
      if (this.destroyed || this.selectedPreset.id !== preset.id) return;
      this.textureImage = img;
      this.textureReady = true;
      this.renderCurrent();
    } catch {
      if (this.destroyed || this.selectedPreset.id !== preset.id) return;
      this.textureImage = null;
      this.textureReady = false;
      this.renderCurrent();
      this.photoError = 'بارگذاری بافت لنز ناموفق بود.';
    }
  }

  get modelBrandName(): string {
    return this.selectedPreset.catalog?.brandName || RAINBOW_CATALOG.brand;
  }

  get modelCategoryName(): string {
    const m = this.selectedPreset.catalog;
    return m?.categoryName || (m?.collection === 'fuzzy' ? 'Fuzzy' : RAINBOW_CATALOG.series);
  }

  get modelMaterial(): string {
    return this.selectedPreset.catalog?.material || RAINBOW_CATALOG.material;
  }

  get modelWaterPercent(): string {
    const water = this.selectedPreset.catalog?.waterContent;
    return `${faDigits(water != null ? water : RAINBOW_CATALOG.waterContent)}٪`;
  }

  private loadTexture(url: string): Promise<HTMLImageElement> {
    const cached = this.textureCache.get(url);
    if (cached) return cached;
    const promise = this.loadImage(url);
    this.textureCache.set(url, promise);
    promise.catch(() => this.textureCache.delete(url));
    return promise;
  }

  resetCalibration(): void {
    this.calibration = cloneCalibration(this.selectedPreset.calibration);
    this.onCalibrationChanged();
  }

  setCalibrationNumber(key: NumericCalibrationKey, ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const value = Number(input.value);
    if (!Number.isFinite(value)) return;
    this.calibration[key] = value;
    this.onCalibrationChanged();
  }

  onBlendModeChange(ev: Event): void {
    const value = (ev.target as HTMLSelectElement).value as BlendMode;
    if (this.blendModes.some((m) => m.id === value)) {
      this.calibration.blendMode = value;
      this.onCalibrationChanged();
    }
  }

  onLimbusColorInput(ev: Event): void {
    const value = (ev.target as HTMLInputElement).value;
    const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value);
    if (!match) return;
    this.calibration.limbusColor = [
      parseInt(match[1], 16) / 255,
      parseInt(match[2], 16) / 255,
      parseInt(match[3], 16) / 255
    ];
    this.onCalibrationChanged();
  }

  onCalibrationChanged(): void {
    if (this.mode === 'live') {
      // The live loop picks up the new calibration on the next frame.
      this.renderCurrent(true);
      return;
    }
    this.renderCurrent();
  }

  toggleDebug(): void {
    this.showDebug = !this.showDebug;
    if (!this.showDebug) this.showDebugOverlay = false;
    this.drawDebugOverlay();
  }

  setAdaptiveIris(ev: Event): void {
    this.adaptiveIris = (ev.target as HTMLInputElement).checked;
    if (this.mode === 'live') {
      this.renderCurrent(true);
      return;
    }
    this.renderCurrent();
  }

  irisToneLabel(eye: EyeGeometry): string {
    const l = eye.irisLuminance;
    if (typeof l !== 'number' || !Number.isFinite(l)) return 'نامشخص';
    if (l < 0.05) return 'تیره';
    if (l < 0.11) return 'قهوه‌ای';
    if (l < 0.2) return 'فندقی';
    if (l < 0.32) return 'روشن';
    return 'خیلی روشن';
  }

  irisLuminanceText(eye: EyeGeometry): string {
    const l = eye.irisLuminance;
    if (typeof l !== 'number' || !Number.isFinite(l)) return '—';
    return `${(l * 100).toFixed(1)}٪`;
  }

  toggleDebugOverlay(ev?: Event): void {
    this.showDebugOverlay = ev ? (ev.target as HTMLInputElement).checked : !this.showDebugOverlay;
    this.drawDebugOverlay();
  }

  setTechTab(tab: 'calibration' | 'quality' | 'perf'): void {
    this.techTab = tab;
  }

  setEyeZoom(level: number): void {
    this.eyeZoomLevel = level;
    this.drawEyeZooms();
  }

  openEyeZoom(): void {
    if (!this.hasPhoto || !this.eyeZoomEyes.length) return;
    this.eyeZoomOpen = true;
  }

  closeEyeZoom(): void {
    this.eyeZoomOpen = false;
  }

  openSamplePicker(): void {
    this.samplePickerOpen = true;
  }

  closeSamplePicker(): void {
    this.samplePickerOpen = false;
  }

  chooseSample(sample: SampleItem): void {
    this.samplePickerOpen = false;
    this.selectSample(sample);
  }

  uploadFromPicker(): void {
    this.samplePickerOpen = false;
    this.openFilePicker();
  }

  toggleCamera(): void {
    if (this.mode === 'live') {
      this.stopCamera();
    } else if (this.cameraState !== 'starting') {
      void this.startCamera();
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.specSheetOpen) {
      this.closeSpecSheet();
    } else if (this.eyeZoomOpen) {
      this.closeEyeZoom();
    } else if (this.samplePickerOpen) {
      this.closeSamplePicker();
    } else if (this.showDebug) {
      this.toggleDebug();
    }
  }

  onSplitInput(ev: Event): void {
    const value = Number((ev.target as HTMLInputElement).value);
    if (Number.isFinite(value)) this.splitPercent = Math.min(100, Math.max(0, value));
    this.drawEyeZooms();
  }

  // ---------------------------------------------------------------- rendering

  private currentFrameSize(): { width: number; height: number } {
    if (this.mode === 'live') {
      const video = this.videoEl ? this.videoEl.nativeElement : null;
      return { width: video ? video.videoWidth : 0, height: video ? video.videoHeight : 0 };
    }
    return {
      width: this.sourceImage ? this.sourceImage.naturalWidth : 0,
      height: this.sourceImage ? this.sourceImage.naturalHeight : 0
    };
  }

  private renderCurrent(forceLiveWithCurrentAnalysis = false): void {
    const renderer = this.renderer;
    if (!renderer) return;

    if (this.mode === 'live') {
      const video = this.videoEl ? this.videoEl.nativeElement : null;
      if (!video || video.readyState < 2 || !video.videoWidth) return;
      renderer.render(video, video.videoWidth, video.videoHeight, this.currentAnalysis ? this.currentAnalysis.eyes : [], this.textureImage, {
        calibration: this.calibration,
        showDebug: this.showDebugOverlay,
        adaptiveIris: this.adaptiveIris
      });
      this.drawDebugOverlay();
      return;
    }

    if (!this.hasPhoto || !this.sourceImage) {
      this.drawDebugOverlay();
      return;
    }
    const eyes = this.currentAnalysis ? this.currentAnalysis.eyes : [];
    renderer.render(this.sourceImage, this.sourceImage.naturalWidth, this.sourceImage.naturalHeight, eyes, this.textureImage, {
      calibration: this.calibration,
      showDebug: this.showDebugOverlay,
      adaptiveIris: this.adaptiveIris
    });
    this.drawDebugOverlay();
    this.drawEyeZooms();
  }

  private updateMetrics(analysis: LensFrameAnalysis, live: boolean): void {
    let fps = 0;
    let frameCount = this.metrics.frameCount + 1;
    if (live) {
      const now = performance.now();
      if (this.lastLiveTs > 0) {
        const instant = 1000 / Math.max(1, now - this.lastLiveTs);
        this.fpsSmoothed = this.fpsSmoothed > 0 ? this.fpsSmoothed * 0.8 + instant * 0.2 : instant;
      }
      this.lastLiveTs = now;
      fps = this.fpsSmoothed;
    } else {
      frameCount = 1;
    }
    this.metrics = {
      detectMs: analysis.timeline.detectMs,
      geometryMs: analysis.timeline.geometryMs,
      qualityMs: analysis.timeline.qualityMs,
      totalMs: analysis.timeline.totalMs,
      fps,
      landmarkCount: analysis.landmarkCount,
      refine: analysis.landmarkCount >= 478,
      frameCount
    };
  }

  // ---------------------------------------------------------------- live camera

  async startCamera(): Promise<void> {
    if (this.mode === 'live' || this.cameraState === 'starting') return;
    const token = ++this.cameraToken;
    this.cameraState = 'starting';
    this.cameraError = '';
    try {
      await this.ensureEngine();
      if (token !== this.cameraToken || this.destroyed) return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('insecure-context');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: 960 },
          height: { ideal: 720 }
        }
      });
      if (token !== this.cameraToken || this.destroyed) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.cameraStream = stream;
      this.resetStageZoom();
      this.mode = 'live';
      this.currentAnalysis = null;
      this.metrics = { ...this.metrics, fps: 0, frameCount: 0 };
      this.lastLiveTs = 0;
      this.fpsSmoothed = 0;
      this.engine.resetTemporal();

      const video = this.videoEl.nativeElement;
      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        // Autoplay rejection is handled by the ready-state guard in the loop.
      }
      if (token !== this.cameraToken || this.destroyed) return;
      await this.waitForVideoReady(video);
      if (token !== this.cameraToken || this.destroyed) return;
      if (video.videoWidth && video.videoHeight) {
        this.aspectRatio = video.videoWidth / video.videoHeight;
      }
      this.cameraState = 'on';
      this.scheduleLiveTick(0);
    } catch (err) {
      if (token !== this.cameraToken || this.destroyed) return;
      const name = err instanceof Error ? (err.name && err.name !== 'Error' ? err.name : err.message) : '';
      if (name === 'insecure-context') {
        this.cameraError = 'دسترسی به دوربین فقط روی HTTPS یا localhost امکان‌پذیر است.';
      } else if (name === 'NotAllowedError' || name === 'SecurityError') {
        this.cameraError = 'اجازهٔ دسترسی به دوربین داده نشد. از تنظیمات مرورگر اجازه دهید و دوباره تلاش کنید.';
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        this.cameraError = 'دوربینی روی این دستگاه پیدا نشد.';
      } else if (name === 'NotReadableError') {
        this.cameraError = 'دوربین در اختیار برنامهٔ دیگری است یا قابل خواندن نیست.';
      } else if (name === 'engine-init-failed') {
        this.cameraError = this.engineError;
      } else {
        this.cameraError = 'روشن‌کردن دوربین ناموفق بود.';
      }
      this.stopStream();
      this.mode = 'photo';
      this.cameraState = 'error';
      this.currentAnalysis = this.photoAnalysis;
      if (this.hasPhoto && this.sourceImage) {
        this.aspectRatio = this.sourceImage.naturalWidth / this.sourceImage.naturalHeight;
      }
      this.renderCurrent();
    }
  }

  private waitForVideoReady(video: HTMLVideoElement): Promise<void> {
    return new Promise((resolve) => {
      if (video.readyState >= 2 && video.videoWidth > 0) {
        resolve();
        return;
      }
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        video.removeEventListener('loadeddata', done);
        resolve();
      };
      video.addEventListener('loadeddata', done);
      window.setTimeout(done, 1800);
    });
  }

  stopCamera(silent = false): void {
    this.cameraToken++;
    const wasLive = this.mode === 'live' || this.cameraState === 'starting';
    if (this.liveTimer !== null) {
      window.clearTimeout(this.liveTimer);
      this.liveTimer = null;
    }
    this.liveBusy = false;
    this.stopStream();
    this.resetStageZoom();
    const video = this.videoEl ? this.videoEl.nativeElement : null;
    if (video) video.srcObject = null;
    if (!wasLive && silent) return;
    this.mode = 'photo';
    this.cameraState = 'off';
    this.cameraError = '';
    this.engine.resetTemporal();
    this.currentAnalysis = this.photoAnalysis;
    if (this.hasPhoto && this.sourceImage) {
      this.aspectRatio = this.sourceImage.naturalWidth / this.sourceImage.naturalHeight;
      if (!silent) this.renderCurrent();
    } else if (!silent) {
      this.drawDebugOverlay();
    }
  }

  private stopStream(): void {
    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach((t) => t.stop());
      this.cameraStream = null;
    }
  }

  private scheduleLiveTick(delayMs: number): void {
    if (this.mode !== 'live' || this.destroyed) return;
    if (this.liveTimer !== null) window.clearTimeout(this.liveTimer);
    this.liveTimer = window.setTimeout(() => {
      this.liveTimer = null;
      void this.liveTick();
    }, delayMs);
  }

  private async liveTick(): Promise<void> {
    if (this.mode !== 'live' || this.liveBusy || this.destroyed) return;
    const video = this.videoEl ? this.videoEl.nativeElement : null;
    if (!video || video.readyState < 2 || !video.videoWidth || !this.engine.initialized) {
      this.scheduleLiveTick(50);
      return;
    }
    this.liveBusy = true;
    try {
      const analysis = await this.engine.analyze(video, { temporal: true });
      if (this.mode !== 'live' || this.destroyed) return;
      this.currentAnalysis = analysis;
      this.updateMetrics(analysis, true);
      this.renderCurrent(true);
      this.zone.run(() => undefined);
    } catch {
      // Transient per-frame failures are ignored; the loop keeps running.
    } finally {
      this.liveBusy = false;
      if (this.mode === 'live' && !this.destroyed) this.scheduleLiveTick(8);
    }
  }

  // ---------------------------------------------------------------- eye zoom tiles

  /**
   * Draws zoomed crops of both eyes (left half = before per split %, right half = lensed result)
   * so the lens colour on each eye — especially the second, smaller one — stays clearly visible.
   */
  private drawEyeZooms(): void {
    const renderer = this.renderer;
    const source = this.sourceImage;
    const canvases = this.eyeZoomCanvases ? this.eyeZoomCanvases.toArray() : [];
    const eyes = this.eyeZoomEyes;
    if (!renderer || !source || !canvases.length || !eyes.length) return;
    if (this.mode !== 'photo' || !this.hasPhoto) return;
    const result = renderer.canvas;
    const imgW = source.naturalWidth;
    const imgH = source.naturalHeight;
    if (!imgW || !imgH || result.width < 2 || result.height < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const split = Math.min(100, Math.max(0, this.splitPercent));

    for (let i = 0; i < canvases.length && i < eyes.length; i++) {
      const canvas = canvases[i].nativeElement;
      const eye = eyes[i];
      const cssSize = Math.max(48, Math.round(canvas.clientWidth || 150));
      const size = Math.round(cssSize * dpr);
      if (canvas.width !== size || canvas.height !== size) {
        canvas.width = size;
        canvas.height = size;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      const baseCrop = Math.max(eye.eyeWidthPx * 2.3, eye.irisDiameterPx * 4.2, 48);
      const crop = Math.min(Math.max(baseCrop / this.eyeZoomLevel, 16), imgW, imgH);
      const cx = Math.min(imgW - crop / 2, Math.max(crop / 2, eye.center.x));
      const cy = Math.min(imgH - crop / 2, Math.max(crop / 2, eye.center.y));
      const sx = cx - crop / 2;
      const sy = cy - crop / 2;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(result, sx, sy, crop, crop, 0, 0, size, size);

      const splitX = Math.round((size * split) / 100);
      if (splitX > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, splitX, size);
        ctx.clip();
        ctx.drawImage(source, sx, sy, crop, crop, 0, 0, size, size);
        ctx.restore();
      }
      if (splitX > 1 && splitX < size - 1) {
        const lineW = Math.max(2, Math.round(dpr * 1.5));
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillRect(splitX - Math.round(lineW / 2), 0, lineW, size);
      }
    }
  }

  // ---------------------------------------------------------------- debug overlay

  private drawDebugOverlay(): void {
    const overlay = this.overlayCanvas ? this.overlayCanvas.nativeElement : null;
    const box = this.compareBox ? this.compareBox.nativeElement : null;
    if (!overlay || !box) return;
    const rect = box.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(2, Math.round(rect.width * dpr));
    const ch = Math.max(2, Math.round(rect.height * dpr));
    if (overlay.width !== cw || overlay.height !== ch) {
      overlay.width = cw;
      overlay.height = ch;
    }
    const ctx = overlay.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    if (!this.showDebugOverlay) return;

    const frame = this.currentFrameSize();
    if (!frame.width || !frame.height) return;
    const sx = cw / frame.width;
    const sy = ch / frame.height;
    const k = (sx + sy) / 2;
    const X = (x: number) => x * sx;
    const Y = (y: number) => y * sy;
    const analysis = this.currentAnalysis;

    if (!analysis) return;
    if (!analysis.quality.faceDetected || !analysis.eyes.length) {
      this.drawPill(ctx, 'چهره یا عنبیه تشخیص داده نشد', cw / 2, ch - 26 * dpr, dpr, 'rgba(190, 40, 40, 0.9)', '#fff');
      return;
    }

    const drawEllipse = (
      center: { x: number; y: number },
      radii: { x: number; y: number },
      rotation: number,
      color: string,
      width: number,
      dash: number[]
    ) => {
      ctx.beginPath();
      ctx.setLineDash(dash);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.ellipse(X(center.x), Y(center.y), radii.x * sx, radii.y * sy, rotation, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    };

    for (const eye of analysis.eyes) {
      const cos = Math.cos(eye.rotation);
      const sin = Math.sin(eye.rotation);
      // 1) Landmark-only prior ellipse (blue, dashed)
      drawEllipse(eye.landmarkCenter, eye.landmarkRadii, eye.landmarkRotation, '#38bdf8', 1.4 * k, [5 * k, 4 * k]);
      // 2) Refined limbus ellipse (green)
      drawEllipse(eye.center, eye.radii, eye.rotation, '#4ade80', 2 * k, eye.refined ? [] : [3 * k, 3 * k]);
      // 3) Pupil boundary (yellow)
      drawEllipse(
        eye.center,
        { x: eye.radii.x * eye.pupilRadiusRatio, y: eye.radii.y * eye.pupilRadiusRatio },
        eye.rotation,
        '#fde047',
        1.5 * k,
        []
      );

      // 4) Image-gradient fit points (pink dots)
      for (const p of eye.fitPoints) {
        ctx.beginPath();
        ctx.arc(X(p.x), Y(p.y), 2.4 * k, 0, Math.PI * 2);
        ctx.fillStyle = '#fb7185';
        ctx.fill();
        ctx.lineWidth = 1 * k;
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.stroke();
      }

      // 5) Eyelid bounds (orange lines)
      const localToPixel = (lx: number, ly: number) => ({
        x: eye.center.x + cos * lx * eye.radii.x - sin * ly * eye.radii.y,
        y: eye.center.y + sin * lx * eye.radii.x + cos * ly * eye.radii.y
      });
      for (const ly of [eye.lidTop, eye.lidBottom]) {
        const a = localToPixel(-1.3, ly);
        const b = localToPixel(1.3, ly);
        ctx.beginPath();
        ctx.moveTo(X(a.x), Y(a.y));
        ctx.lineTo(X(b.x), Y(b.y));
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 1.6 * k;
        ctx.stroke();
      }

      // 6) Center cross
      const cx = X(eye.center.x);
      const cy = Y(eye.center.y);
      ctx.beginPath();
      ctx.moveTo(cx - 7 * k, cy);
      ctx.lineTo(cx + 7 * k, cy);
      ctx.moveTo(cx, cy - 7 * k);
      ctx.lineTo(cx, cy + 7 * k);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1.2 * k;
      ctx.stroke();

      // 7) Label — right-image eye gets its pill below the eye so the two pills do not overlap on small faces.
      const label = `${eye.side === 'image-left' ? 'R' : 'L'} · ${eye.refined ? 'refined' : 'landmark'} · fit ${Math.round(eye.fitScore * 100)}%`;
      const rawLabelY =
        eye.side === 'image-left'
          ? Y(eye.center.y - eye.radii.y * 1.45) - 12 * dpr
          : Y(eye.center.y + eye.radii.y * 1.45) + 14 * dpr;
      const labelY = Math.min(ch - 16 * dpr, Math.max(16 * dpr, rawLabelY));
      this.drawPill(ctx, label, Math.min(cw - 70 * dpr, Math.max(70 * dpr, cx)), labelY, dpr, 'rgba(12,14,16,0.78)', '#f8fafc');
    }
  }

  private drawPill(
    ctx: CanvasRenderingContext2D,
    text: string,
    cx: number,
    cy: number,
    dpr: number,
    background: string,
    foreground: string
  ): void {
    const fontSize = 11 * dpr;
    ctx.save();
    ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const width = ctx.measureText(text).width + 16 * dpr;
    const height = 22 * dpr;
    const x = Math.max(4 * dpr, Math.min(ctx.canvas.width - width - 4 * dpr, cx - width / 2));
    const y = Math.max(4 * dpr, Math.min(ctx.canvas.height - height - 4 * dpr, cy - height / 2));
    const radius = height / 2;
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.arcTo(x + width, y, x + width, y + radius, radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.arcTo(x + width, y + height, x + width - radius, y + height, radius);
    ctx.lineTo(x + radius, y + height);
    ctx.arcTo(x, y + height, x, y + height - radius, radius);
    ctx.lineTo(x, y + radius);
    ctx.arcTo(x, y, x + radius, y, radius);
    ctx.closePath();
    ctx.fillStyle = background;
    ctx.fill();
    ctx.fillStyle = foreground;
    ctx.fillText(text, x + width / 2, y + height / 2 + 0.5 * dpr);
    ctx.restore();
  }

  // ---------------------------------------------------------------- before/after slider

  // ---------------------------------------------------------------- image zoom & pan

  setStageZoom(next: number, anchorClientX?: number, anchorClientY?: number): void {
    if (this.mode !== 'photo' || !this.hasPhoto) return;
    const z = Math.min(this.zoomMax, Math.max(1, next));
    if (z === this.zoom) return;
    const box = this.compareBox ? this.compareBox.nativeElement : null;
    let ax = 0;
    let ay = 0;
    if (box && anchorClientX !== undefined && anchorClientY !== undefined) {
      const rect = box.getBoundingClientRect();
      ax = anchorClientX - (rect.left + rect.width / 2);
      ay = anchorClientY - (rect.top + rect.height / 2);
    }
    const k = z / this.zoom;
    this.panX = ax - (ax - this.panX) * k;
    this.panY = ay - (ay - this.panY) * k;
    this.zoom = z;
    if (z === 1) {
      this.panX = 0;
      this.panY = 0;
      this.panningZoom = false;
    }
    this.clampStagePan();
  }

  zoomInStage(): void {
    this.setStageZoom(this.zoom * 1.25);
  }

  zoomOutStage(): void {
    this.setStageZoom(this.zoom / 1.25);
  }

  resetStageZoom(): void {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.panningZoom = false;
  }

  onStageWheel(ev: WheelEvent): void {
    if (this.mode !== 'photo' || !this.hasPhoto || ev.ctrlKey) return;
    ev.preventDefault();
    const factor = ev.deltaY < 0 ? 1.15 : 1 / 1.15;
    this.setStageZoom(this.zoom * factor, ev.clientX, ev.clientY);
  }

  onStageDoubleClick(ev: MouseEvent): void {
    if (this.mode !== 'photo' || !this.hasPhoto) return;
    if (this.zoom > 1) {
      this.resetStageZoom();
      return;
    }
    this.setStageZoom(2, ev.clientX, ev.clientY);
  }

  private clampStagePan(): void {
    const box = this.compareBox ? this.compareBox.nativeElement : null;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const maxX = ((this.zoom - 1) * rect.width) / 2;
    const maxY = ((this.zoom - 1) * rect.height) / 2;
    this.panX = Math.min(maxX, Math.max(-maxX, this.panX));
    this.panY = Math.min(maxY, Math.max(-maxY, this.panY));
  }

  onStagePointerDown(ev: PointerEvent): void {
    if (this.mode !== 'photo' || !this.hasPhoto) return;
    if (this.zoom > 1) {
      this.panningZoom = true;
      this.panStart = { x: ev.clientX, y: ev.clientY, panX: this.panX, panY: this.panY };
      window.addEventListener('pointermove', this.onSplitPointerMove);
      window.addEventListener('pointerup', this.onSplitPointerUp);
      window.addEventListener('pointercancel', this.onSplitPointerUp);
      ev.preventDefault();
      return;
    }
    this.draggingSplit = true;
    this.updateSplitFromEvent(ev);
    window.addEventListener('pointermove', this.onSplitPointerMove);
    window.addEventListener('pointerup', this.onSplitPointerUp);
    window.addEventListener('pointercancel', this.onSplitPointerUp);
    ev.preventDefault();
  }

  private readonly onSplitPointerMove = (ev: PointerEvent): void => {
    if (this.panningZoom) {
      this.panX = this.panStart.panX + (ev.clientX - this.panStart.x);
      this.panY = this.panStart.panY + (ev.clientY - this.panStart.y);
      this.clampStagePan();
      return;
    }
    if (this.draggingSplit) this.updateSplitFromEvent(ev);
  };

  private readonly onSplitPointerUp = (): void => {
    this.stopSplitDrag();
  };

  private stopSplitDrag(): void {
    this.draggingSplit = false;
    this.panningZoom = false;
    window.removeEventListener('pointermove', this.onSplitPointerMove);
    window.removeEventListener('pointerup', this.onSplitPointerUp);
    window.removeEventListener('pointercancel', this.onSplitPointerUp);
  }

  private updateSplitFromEvent(ev: PointerEvent): void {
    const box = this.compareBox ? this.compareBox.nativeElement : null;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    if (rect.width < 2) return;
    const x = ((ev.clientX - rect.left) / rect.width) * 100;
    this.splitPercent = Math.round(Math.min(100, Math.max(0, x)));
    this.drawEyeZooms();
  }

  // ---------------------------------------------------------------- manufacturer spec sheet

  private todayIso(): string {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  private defaultSpecForm(): SpecForm {
    return {
      orderNo: '',
      date: this.todayIso(),
      brand: '',
      productName: '',
      sku: '',
      targetMarket: '',
      quantity: '',
      replacement: 'ماهانه',
      packType: 'بلیستر ۲ عددی',
      shelfLife: '۳ سال',
      material: '',
      waterContent: '',
      dkt: '',
      modulus: '',
      uvBlock: '',
      baseCurve: '',
      diameter: '',
      centerThickness: '',
      powerRange: '',
      cylAxis: '',
      addPower: '',
      colorName: '',
      colorRef: '',
      colorTolerance: 'ΔE ≤ 1.5',
      tintType: 'پوشاننده (Opaque)',
      printedIrisDiameter: '',
      pupilHole: '',
      limbusWidth: '',
      pigmentCoverage: '',
      pigmentType: 'اکسید آهن',
      encapsulation: 'کپسوله‌شده (Sandwich)',
      artworkRev: '',
      printMethod: '',
      sterilization: 'حرارت مرطوب (Autoclave)',
      standards: 'ISO 18369-1/-2/-3/-4 · ISO 11978 · ISO 13485 · ISO 14971 · ISO 10993 · ISO 11607',
      docs: 'گواهی ISO 13485 · گزارش تست ابعاد/توان/درصد آب هر بچ · ISO 10993 · CE (MDR 2017/745) یا FDA 510(k) یا ثبت IMED طبق بازار هدف',
      goldenSample: 'پیش از تولید انبوه، نمونهٔ فیزیکی (Golden Sample) به تأیید خریدار برسد',
      notes: ''
    };
  }

  private loadSpecForm(): void {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SPEC_STORAGE_KEY) : null;
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<SpecForm> | null;
      if (!parsed || typeof parsed !== 'object') return;
      const merged = this.defaultSpecForm();
      for (const key of Object.keys(merged) as SpecFormKey[]) {
        const value = parsed[key];
        if (typeof value === 'string') merged[key] = value;
      }
      this.specForm = merged;
    } catch {
      // Corrupt or unavailable storage: keep defaults.
    }
  }

  private persistSpecForm(): void {
    try {
      localStorage.setItem(SPEC_STORAGE_KEY, JSON.stringify(this.specForm));
    } catch {
      // Storage may be unavailable (private mode / quota); the form still works in memory.
    }
  }

  openSpecSheet(): void {
    this.specPrintError = '';
    this.specSheetOpen = true;
  }

  closeSpecSheet(): void {
    this.specSheetOpen = false;
  }

  setSpecField(key: SpecFormKey, ev: Event): void {
    const target = ev.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
    this.specForm[key] = target.value;
    this.persistSpecForm();
  }

  applyCatalogToSpec(): void {
    const m = this.selectedPreset.catalog;
    if (!m) return;
    const c = RAINBOW_CATALOG;
    const currentName = this.specForm.productName.trim();
    const autoName = !currentName || this.presets.some((p) => p.catalog && `${p.catalog.name} — ${p.catalog.colorLabel}` === currentName);
    this.specForm = {
      ...this.specForm,
      brand: `${m.brandName || c.brand} — ${c.manufacturer}`,
      productName: autoName ? `${m.name} — ${m.colorLabel}` : currentName,
      colorName: `${m.name} — ${m.colorLabel}`,
      material: m.material || c.material,
      waterContent: m.waterContent != null ? String(m.waterContent) : String(c.waterContent),
      baseCurve: String(m.bc ?? c.baseCurve),
      diameter: m.dia != null ? String(m.dia) : this.specForm.diameter,
      powerRange: m.sph === 'در کاتالوگ درج نشده' ? this.specForm.powerRange : m.sph,
      standards: `ISO 18369-1/-2/-3/-4 · ISO 11978 · ISO 13485 · ISO 14971 · ISO 10993 · ISO 11607 · ${c.certifications.join(' · ')} (سازنده: ${c.manufacturer})`,
      docs: `گواهی ISO 13485 · ${c.certifications.join(' · ')} · گزارش تست ابعاد/توان/درصد آب هر بچ · ISO 10993 · کاتالوگ Rainbow ${c.edition} (${c.website}) · نمونهٔ فیزیکی تأییدشده`,
      notes: this.specForm.notes.trim() || `مشخصات ثابت از کاتالوگ ${c.brand} ${c.edition} — ${m.categoryName || c.series}؛ سازنده ${c.manufacturer} (${c.country}).`
    };
    this.persistSpecForm();
  }

  resetSpecForm(): void {
    this.specForm = this.defaultSpecForm();
    this.specPrintError = '';
    this.persistSpecForm();
  }

  get specBlendLabel(): string {
    const found = BLEND_MODES.find((b) => b.id === this.calibration.blendMode);
    return found ? found.label : this.calibration.blendMode;
  }

  get specCoverageRange(): string {
    const eyes = this.eyeZoomEyes;
    if (!eyes.length) return `${Math.min(100, Math.round(this.calibration.opacity * 100))}٪`;
    const values = eyes.map((eye) => {
      const rho = Math.min(0.8, Math.max(0.015, typeof eye.irisLuminance === 'number' ? eye.irisLuminance : 0.16));
      const dark = this.adaptiveIris ? Math.min(1, Math.max(-0.85, (0.16 - rho) / 0.16)) : 0;
      const gain = 1 + 0.26 * dark;
      return Math.min(100, Math.max(0, Math.round(this.calibration.opacity * gain * 100)));
    });
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    return lo === hi ? `${lo}٪` : `${lo}٪ تا ${hi}٪`;
  }

  private specSnapshotRows(): Array<{ label: string; value: string }> {
    const c = this.calibration;
    const m = this.selectedPreset.catalog;
    const rows: Array<{ label: string; value: string }> = [
      {
        label: 'مدل کاتالوگ Rainbow (منبع رنگ/مدل)',
        value: m
          ? `${m.name} — ${m.colorLabel} · ${m.tones ? `${m.tones}T` : 'تک‌رنگ/بدون پسوند'} · DIA ${m.dia != null ? `${m.dia} mm` : '—'} · BC ${m.bc != null ? `${m.bc} mm` : '—'} · SPH ${m.sph}`
          : '—'
      },
      { label: 'رنگ/پریست انتخاب‌شده در رندر', value: `${this.selectedPreset.name} — ${this.selectedPreset.colorLabel} (${this.selectedPreset.swatch})` },
      { label: 'شدت رنگ لنز (opacity)', value: c.opacity.toFixed(2) },
      { label: 'حالت ترکیب رنگ', value: this.specBlendLabel },
      { label: 'حلقهٔ لیمبال', value: `شدت ${c.limbusStrength.toFixed(2)} · رنگ ${this.limbusColorHex} · نرمی ${c.limbusFeather.toFixed(3)}` },
      { label: 'حفظ بازتاب‌های طبیعی چشم', value: c.highlightPreserve.toFixed(2) },
      { label: 'اشباع / روشنایی رنگ لنز', value: `${c.saturation.toFixed(2)} / ${c.brightness.toFixed(2)}` },
      { label: 'نرمی مرز مردمک', value: c.pupilSoftness.toFixed(3) },
      { label: 'تطبیق علمی با عنبیه', value: this.adaptiveIris ? 'روشن' : 'خاموش' }
    ];
    for (const eye of this.eyeZoomEyes) {
      const side = eye.side === 'image-left' ? 'چپ تصویر' : 'راست تصویر';
      rows.push({
        label: `بازتاب عنبیهٔ طبیعی (${side})`,
        value: `${this.irisToneLabel(eye)} · ${this.irisLuminanceText(eye)}`
      });
    }
    rows.push({ label: 'پوشش مؤثر تخمینی رنگ لنز', value: this.specCoverageRange });
    return rows;
  }

  private buildSpecSheetHtml(): string {
    const f = this.specForm;
    const row = (label: string, value: string): string =>
      value.trim() ? `<tr><th>${label}</th><td>${escapeHtml(value.trim())}</td></tr>` : '';
    const rowLtr = (label: string, value: string): string =>
      value.trim() ? `<tr><th>${label}</th><td><span dir="ltr">${escapeHtml(value.trim())}</span></td></tr>` : '';
    const section = (title: string, rows: string): string =>
      rows ? `<section><h2>${title}</h2><table><tbody>${rows}</tbody></table></section>` : '';

    const m = this.selectedPreset.catalog;
    const catalogBrand = m?.brandName || RAINBOW_CATALOG.brand;
    const catalogSeries = m?.categoryName || RAINBOW_CATALOG.series;
    const catalogMaterial = m?.material || RAINBOW_CATALOG.material;
    const catalogWater = m?.waterContent != null ? m.waterContent : RAINBOW_CATALOG.waterContent;
    const sCatalog = m
      ? `<section><h2>۰. مرجع محصول در کاتالوگ سازنده (${escapeHtml(catalogBrand)} ${escapeHtml(RAINBOW_CATALOG.edition)} — ${escapeHtml(catalogSeries)})</h2><table><tbody>` +
        row('سازنده', `${RAINBOW_CATALOG.manufacturer} (${RAINBOW_CATALOG.country}) · ${RAINBOW_CATALOG.website}`) +
        row('مدل کاتالوگ', `${m.name} — ${m.colorLabel}`) +
        row('تعداد تن / مجموعه', `${m.tones ? `${m.tones}T (${m.tones === 1 ? 'تک‌رنگ' : m.tones === 2 ? 'دورنگ' : 'سه‌رنگ'})` : 'بدون پسوند T در کاتالوگ'} · ${escapeHtml(m.categoryName || (m.collection === 'fuzzy' ? 'Fuzzy (صفحات جدید)' : 'P-Con Series'))}`) +
        (m.dia != null && m.bc != null
          ? rowLtr('قطر کل DIA / خمیدگی پایه BC', `${m.dia} mm / ${m.bc} mm`)
          : row('قطر کل DIA / خمیدگی پایه BC', `${m.dia != null ? `${m.dia} mm` : 'در کاتالوگ درج نشده'} / ${m.bc != null ? `${m.bc} mm` : 'در کاتالوگ درج نشده'}`)) +
        rowLtr('بازهٔ توان SPH', m.sph) +
        rowLtr('ماده / درصد آب', `${catalogMaterial} / ${catalogWater}٪`) +
        row('گواهی‌های سازنده', RAINBOW_CATALOG.certifications.join(' · ')) +
        `</tbody></table></section>`
      : '';
    const s1 = section(
      '۱. سفارش و شناسهٔ محصول',
      row('شمارهٔ سفارش / PO', f.orderNo) +
        row('تاریخ', f.date) +
        row('برند / خریدار', f.brand) +
        row('نام محصول', f.productName) +
        row('کد SKU', f.sku) +
        row('بازار هدف', f.targetMarket) +
        row('تعداد سفارش', f.quantity) +
        row('دورهٔ تعویض', f.replacement) +
        row('بسته‌بندی', f.packType) +
        row('عمر مفید', f.shelfLife)
    );
    const s2 = section(
      '۲. مواد و مشخصات چشم‌پزشکی',
      row('جنس ماده', f.material) +
        row('درصد آب', f.waterContent ? `${f.waterContent}٪` : '') +
        row('Dk/t', f.dkt) +
        row('مدول الاستیسیته (MPa)', f.modulus) +
        row('فیلتر UV', f.uvBlock) +
        row('شعاع خمیدگی پایه BC (mm)', f.baseCurve) +
        row('قطر کل DIA (mm)', f.diameter) +
        row('ضخامت مرکز (mm)', f.centerThickness) +
        row('بازهٔ توان SPH', f.powerRange) +
        row('CYL / AXIS', f.cylAxis) +
        row('ADD (برای چندکانونه)', f.addPower)
    );
    const s3 = section(
      '۳. رنگ، طرح و چاپ',
      row('نام / کد رنگ', f.colorName) +
        row('مرجع رنگ (CIELAB / Pantone)', f.colorRef) +
        row('تلورانس رنگ', f.colorTolerance) +
        row('نوع تینت', f.tintType) +
        row('قطر چاپی عنبیه (mm)', f.printedIrisDiameter) +
        row('قطر سوراخ مردمک (mm)', f.pupilHole) +
        row('پهنای حلقهٔ لیمبال (mm)', f.limbusWidth) +
        row('درصد پوشش پیگمنت', f.pigmentCoverage ? `${f.pigmentCoverage}٪` : '') +
        row('نوع پیگمنت', f.pigmentType) +
        row('کپسوله‌سازی پیگمنت', f.encapsulation) +
        row('نسخهٔ فایل آرت‌ورک', f.artworkRev) +
        row('روش چاپ', f.printMethod)
    );
    const s4 = section(
      '۴. کیفیت، بسته‌بندی و انطباق',
      row('روش استریلیزاسیون', f.sterilization) +
        row('استانداردهای مرجع', f.standards) +
        row('مدارک موردنیاز', f.docs) +
        row('نمونهٔ تأییدشده', f.goldenSample) +
        row('یادداشت', f.notes)
    );

    const snapshotRows = this.specSnapshotRows()
      .map((r) => `<tr><th>${r.label}</th><td>${escapeHtml(r.value)}</td></tr>`)
      .join('');
    const title = f.productName.trim() || `${this.selectedPreset.name} — ${this.selectedPreset.colorLabel}`;
    const poLabel = f.orderNo.trim() ? `PO: ${escapeHtml(f.orderNo.trim())}` : 'پیش‌نویس';
    const swatch = escapeHtml(this.selectedPreset.swatch);

    return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>برگهٔ مشخصات محصول — ${escapeHtml(title)}</title>
<style>
  @page { size: A4; margin: 14mm 13mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { font-family: Tahoma, "Segoe UI", Arial, sans-serif; color: #1c1917; font-size: 11.5px; line-height: 1.8; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sheet { max-width: 820px; margin: 0 auto; padding: 22px 24px 30px; }
  .doc-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; border-bottom: 2px solid #1c1917; padding-bottom: 10px; margin-bottom: 16px; }
  .doc-head h1 { margin: 0 0 2px; font-size: 17px; font-weight: 700; }
  .doc-head .sub { font-size: 10.5px; color: #57534e; }
  .doc-meta { text-align: left; font-size: 10.5px; color: #57534e; white-space: nowrap; }
  .doc-meta b { color: #1c1917; }
  .product-line { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; font-size: 12.5px; font-weight: 700; }
  .swatch { width: 22px; height: 22px; border-radius: 50%; border: 1px solid #d6d3d1; flex: 0 0 auto; }
  section { margin: 0 0 14px; break-inside: avoid; }
  h2 { font-size: 12px; font-weight: 700; margin: 0 0 6px; padding: 5px 9px; background: #f4efe7; border-radius: 6px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #d6d3d1; padding: 5px 8px; vertical-align: top; text-align: right; font-weight: 400; }
  th { width: 34%; background: #faf8f4; color: #57534e; font-weight: 600; }
  td { word-break: break-word; }
  .appendix { margin-top: 18px; padding-top: 10px; border-top: 1px dashed #a8a29e; }
  .appendix h2 { background: #efeae1; }
  .note { font-size: 10px; color: #57534e; margin: 8px 0 0; }
  .sign { display: flex; justify-content: space-between; gap: 24px; margin-top: 26px; font-size: 10.5px; color: #57534e; }
  .sign div { flex: 1; border-top: 1px solid #a8a29e; padding-top: 5px; }
  @media print { .sheet { padding: 0; max-width: none; } }
</style>
</head>
<body>
<div class="sheet">
  <div class="doc-head">
    <div>
      <h1>برگهٔ مشخصات محصول لنز تماسی رنگی — سفارش به سازنده (OEM)</h1>
      <div class="sub">فرم پیش‌نویس سفارش · مرجع استانداردها: ISO 18369 · ISO 11978 · ISO 13485</div>
    </div>
    <div class="doc-meta"><b>${poLabel}</b><br />تاریخ: ${escapeHtml(f.date || '—')}</div>
  </div>
  <div class="product-line"><span class="swatch" style="background:${swatch}"></span><span>${escapeHtml(title)}</span></div>
  ${sCatalog}${s1}${s2}${s3}${s4}
  <div class="appendix">
    <h2>پیوست: خلاصهٔ شبیه‌سازی مرجع PoC (مشخصهٔ تولیدی نیست)</h2>
    <table><tbody>${snapshotRows}</tbody></table>
    <p class="note">اعداد این پیوست خروجی مدل شبیه‌سازی بصری سایت هستند و باید با نمونهٔ فیزیکی سازنده روی مرجع عنبیهٔ تیره و روشن کالیبره و به درصد پوشش و مختصات رنگ واقعی تبدیل شوند.</p>
  </div>
  <div class="sign"><div>امضای خریدار / تاریخ</div><div>امضای سازنده / تاریخ</div></div>
</div>
<script>window.addEventListener('load', function () { setTimeout(function () { window.print(); }, 250); });</script>
</body>
</html>`;
  }

  printSpecSheet(): void {
    this.specPrintError = '';
    const html = this.buildSpecSheetHtml();
    let win: Window | null = null;
    try {
      win = window.open('', '_blank', 'width=900,height=1100');
    } catch {
      win = null;
    }
    if (!win) {
      this.specPrintError = 'مرورگر اجازهٔ بازکردن پنجرهٔ چاپ را نداد. پاپ‌آپ را برای این صفحه مجاز کنید و دوباره تلاش کنید.';
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  downloadSpecJson(): void {
    const payload = {
      kind: 'lens-product-spec-draft',
      generatedAt: new Date().toISOString(),
      form: this.specForm,
      catalog: {
        source: `${RAINBOW_CATALOG.brand} ${RAINBOW_CATALOG.edition} — ${RAINBOW_CATALOG.series} (${RAINBOW_CATALOG.manufacturer}, ${RAINBOW_CATALOG.website})`,
        model: this.selectedPreset.catalog ?? null
      },
      pocSnapshot: {
        presetId: this.selectedPreset.id,
        presetName: this.selectedPreset.name,
        colorLabel: this.selectedPreset.colorLabel,
        swatch: this.selectedPreset.swatch,
        calibration: cloneCalibration(this.calibration),
        adaptiveIris: this.adaptiveIris,
        estimatedCoverageRange: this.specCoverageRange,
        eyes: this.eyeZoomEyes.map((eye) => ({
          side: eye.side,
          irisLuminance: typeof eye.irisLuminance === 'number' ? eye.irisLuminance : null,
          tone: this.irisToneLabel(eye)
        }))
      }
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const base = (this.specForm.sku || this.selectedPreset.id || 'lens').replace(/[^a-z0-9\-_]+/gi, '-').toLowerCase() || 'lens';
    this.saveBlob(blob, `lens-spec-${base}.json`);
  }

  // ---------------------------------------------------------------- export

  downloadResult(includeDebug: boolean): void {
    const renderer = this.renderer;
    if (!renderer) return;
    const base = renderer.canvas;
    const hasContent = this.mode === 'live' ? this.cameraState === 'on' : this.hasPhoto;
    if (!hasContent || base.width < 4 || base.height < 4) return;
    const filename = `lens-tryon-${this.selectedPreset.id}${includeDebug ? '-debug' : ''}.png`;

    if (!includeDebug || !this.showDebugOverlay) {
      base.toBlob((blob) => this.saveBlob(blob, filename), 'image/png');
      return;
    }
    const composite = document.createElement('canvas');
    composite.width = base.width;
    composite.height = base.height;
    const ctx = composite.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(base, 0, 0);
    const overlay = this.overlayCanvas ? this.overlayCanvas.nativeElement : null;
    if (overlay && overlay.width > 1 && overlay.height > 1) {
      ctx.drawImage(overlay, 0, 0, composite.width, composite.height);
    }
    composite.toBlob((blob) => this.saveBlob(blob, filename), 'image/png');
  }

  private saveBlob(blob: Blob | null, filename: string): void {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2500);
  }

  // ---------------------------------------------------------------- template helpers

  barBrightness(v: number): number {
    return Math.min(100, Math.max(0, v * 100));
  }

  barContrast(v: number): number {
    return Math.min(100, Math.max(0, (v / 0.4) * 100));
  }

  barSharpness(v: number): number {
    return Math.min(100, Math.max(0, Math.sqrt(v / 0.004) * 100));
  }

  barOpenness(v: number): number {
    return Math.min(100, Math.max(0, (v / 0.4) * 100));
  }

  swatchGradient(color: string): string {
    return (
      'radial-gradient(circle at 36% 32%, rgba(255,255,255,0.8), rgba(255,255,255,0) 36%), ' +
      `radial-gradient(circle at 50% 50%, ${color} 0 43%, #2b1d14 44% 53%, #efe9df 54% 100%)`
    );
  }

  issueIcon(issue: QualityIssue): string {
    if (issue.severity === 'error') return 'fa-circle-xmark';
    if (issue.severity === 'warn') return 'fa-triangle-exclamation';
    return 'fa-circle-info';
  }

}
