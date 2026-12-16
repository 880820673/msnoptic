import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { environment } from 'src/environments/environment';
import { BasketService } from '../basket/basket.service';
import { IProduct } from '../shared/models/product';
import { IPagination } from '../shared/models/pagination';
import { LensKind } from '../shared/three/frame-designs';

interface FrameShape {
  lens: string;
  bridge: string;
  doubleBridge?: string;
  temple: string;
  brow?: string;
  lensScale: number;
  browScale: number;
  hingeX: number;
  hingeY: number;
}

interface FrameDesign {
  shape: string;
  color: string;
  color2?: string;
  rim: number;
  brow?: string;
  doubleBridge?: boolean;
  accent?: string;
}

interface LensOption {
  key: string;
  title: string;
  desc: string;
  icon: string;
}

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
  @ViewChild('glasses') glassesSvgRef?: ElementRef<SVGSVGElement>;

  products: IProduct[] = [];
  selectedProduct: IProduct = null;
  loadingProducts = true;
  lensOnly = false;

  photoUrl: string = null;
  photoName = '';
  cameraOn = false;
  cameraStarting = false;
  private stream: MediaStream = null;

  prescriptionUrl: string = null;
  prescriptionName = '';

  design: FrameDesign = null;
  shape: FrameShape = null;

  lensType: LensKind = 'clear';
  lensOptions: LensOption[] = [
    { key: 'none', title: 'بدون عدسی', desc: 'فقط فریم', icon: 'fa-ban' },
    { key: 'clear', title: 'شفاف طبی', desc: 'عدسی معمولی', icon: 'fa-circle' },
    { key: 'sun', title: 'آفتابی', desc: 'دودی و ضد آفتاب', icon: 'fa-sun' },
    { key: 'blue', title: 'فیلتر نور آبی', desc: 'مناسب نمایشگر', icon: 'fa-laptop' }
  ];

  posX = 50;
  posY = 45;
  frameWidth = 36;
  rotation = 0;
  flipped = false;
  dragging = false;
  private dragStartClientX = 0;
  private dragStartClientY = 0;
  private dragStartX = 0;
  private dragStartY = 0;
  dragOver = false;

  adding = false;
  saving = false;
  private pendingProductId: number = null;

  private readonly shapes: { [key: string]: FrameShape } = {
    round: {
      lens: 'M 112 38 A 47 47 0 1 1 112 132 A 47 47 0 1 1 112 38 Z',
      bridge: 'M 164 74 Q 200 58 236 74',
      temple: 'M 54 64 Q 30 56 6 48',
      lensScale: 1.26,
      browScale: 1,
      hingeX: 56,
      hingeY: 65
    },
    square: {
      lens: 'M 76 44 H 148 Q 164 44 164 60 V 104 Q 164 122 146 122 H 78 Q 60 122 60 104 V 60 Q 60 44 76 44 Z',
      bridge: 'M 170 72 Q 200 58 230 72',
      temple: 'M 46 62 Q 26 55 6 48',
      lensScale: 1.26,
      browScale: 1,
      hingeX: 47,
      hingeY: 62
    },
    clubmaster: {
      lens: 'M 54 54 Q 64 38 112 38 Q 160 38 168 52 Q 168 90 154 108 Q 140 124 108 124 Q 76 124 66 104 Q 54 84 54 54 Z',
      brow: 'M 44 52 Q 58 26 112 28 Q 166 26 176 46 L 174 56 Q 116 42 48 64 Z',
      bridge: 'M 176 62 Q 200 48 224 62',
      temple: 'M 40 58 Q 24 52 6 46',
      lensScale: 1.26,
      browScale: 1.22,
      hingeX: 41,
      hingeY: 58
    },
    aviator: {
      lens: 'M 60 54 Q 80 34 112 36 Q 150 38 164 54 Q 160 92 138 112 Q 112 128 88 114 Q 62 96 60 54 Z',
      bridge: 'M 172 60 Q 200 46 228 60',
      doubleBridge: 'M 168 70 H 232',
      temple: 'M 46 56 Q 26 50 6 44',
      lensScale: 1.26,
      browScale: 1,
      hingeX: 48,
      hingeY: 56
    },
    cateye: {
      lens: 'M 50 46 Q 76 36 112 44 Q 148 50 168 44 Q 166 78 146 102 Q 124 124 96 116 Q 66 106 58 80 Q 52 62 50 46 Z',
      bridge: 'M 176 62 Q 200 50 224 62',
      temple: 'M 36 52 Q 22 47 6 42',
      lensScale: 1.26,
      browScale: 1,
      hingeX: 37,
      hingeY: 52
    },
    butterfly: {
      lens: 'M 42 36 Q 72 30 112 46 Q 148 54 170 46 Q 168 84 146 108 Q 122 128 92 118 Q 60 106 52 76 Q 46 54 42 36 Z',
      bridge: 'M 180 64 Q 200 52 220 64',
      temple: 'M 26 44 Q 16 41 5 38',
      lensScale: 1.26,
      browScale: 1,
      hingeX: 27,
      hingeY: 44
    },
    rect: {
      lens: 'M 74 34 H 150 Q 170 34 170 54 V 112 Q 170 134 148 134 H 76 Q 54 134 54 112 V 54 Q 54 34 74 34 Z',
      bridge: 'M 178 68 Q 200 56 222 68',
      temple: 'M 42 56 Q 24 50 6 44',
      lensScale: 1.26,
      browScale: 1,
      hingeX: 42,
      hingeY: 56
    }
  };

  private readonly designs: { [key: number]: FrameDesign } = {
    1: { shape: 'round', color: '#8b8c94', color2: '#c7c8d0', rim: 7 },
    2: { shape: 'square', color: '#e9a68e', color2: '#c47458', rim: 6 },
    3: { shape: 'clubmaster', color: '#c9a45c', color2: '#8a6a2c', rim: 4.5, brow: '#1b1916', accent: '#e2c27c' },
    4: { shape: 'aviator', color: '#a0602f', color2: '#d39a5c', rim: 5, doubleBridge: true },
    5: { shape: 'butterfly', color: '#16140f', color2: '#453d32', rim: 10, accent: '#d9b06a' },
    6: { shape: 'square', color: '#2f9e6e', color2: '#3d7fd2', rim: 8 },
    7: { shape: 'round', color: '#16151a', color2: '#3b3944', rim: 8, accent: '#b9bcc4' },
    8: { shape: 'cateye', color: '#6d7077', color2: '#a3a6ae', rim: 7 },
    9: { shape: 'cateye', color: '#3c6bb3', color2: '#2b4f86', rim: 7, accent: '#d4af37' },
    10: { shape: 'round', color: '#ef98b3', color2: '#f9c6d5', rim: 7, accent: '#f7d27a' },
    11: { shape: 'square', color: '#5c6269', color2: '#8d949c', rim: 7 },
    12: { shape: 'rect', color: '#171512', color2: '#3a342d', rim: 9, accent: '#e2a48e' }
  };

  constructor(
    private http: HttpClient,
    private basketService: BasketService,
    private toast: ToastrService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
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
    this.stopCamera();
    this.revokePhoto();
  }

  trackProduct(_index: number, item: IProduct): number {
    return item.id;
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
    const hadFrame = !!this.design;
    this.selectedProduct = product;
    this.lensOnly = false;
    const mapped = this.designs[product.id];
    if (mapped) {
      this.design = mapped;
      this.shape = this.shapes[mapped.shape];
    } else {
      const fallbackShape = product.id % 3 === 0 ? 'cateye' : product.id % 2 === 0 ? 'round' : 'square';
      this.design = { shape: fallbackShape, color: '#1a1916', color2: '#4a443b', rim: 8 };
      this.shape = this.shapes[fallbackShape];
    }
    if (!hadFrame) this.resetAdjustments();
  }

  chooseLensOnly(): void {
    this.lensOnly = true;
  }

  setLens(key: string): void {
    this.lensType = key as LensKind;
  }

  // ---------- photo & camera ----------
  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    input.value = '';
    if (file) this.handlePhotoFile(file);
  }

  handlePhotoFile(file: File): void {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.toast.error('فقط فایل تصویری مجاز است');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      this.toast.error('حجم عکس زیاد است', 'لطفاً عکسی کوچک‌تر از ۱۵ مگابایت انتخاب کن');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      this.stopCamera();
      this.revokePhoto();
      this.photoUrl = String(reader.result || '');
      this.photoName = file.name;
    };
    reader.onerror = () => this.toast.error('خواندن فایل عکس ممکن نشد');
    reader.readAsDataURL(file);
  }

  async startCamera(): Promise<void> {
    if (this.cameraOn || this.cameraStarting) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.toast.error('مرورگر از دوربین پشتیبانی نمی‌کند', 'لطفاً از آپلود عکس استفاده کن');
      return;
    }
    this.cameraStarting = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 1200 } },
        audio: false
      });
      this.stream = stream;
      this.revokePhoto();
      this.photoUrl = null;
      this.photoName = '';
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
          // autoplay may be blocked; stream stays attached for the next gesture
        }
      }
    } catch {
      this.cameraStarting = false;
      this.stopCamera();
      this.toast.error('دسترسی به دوربین ممکن نشد', 'اجازه دسترسی به دوربین را بده یا عکس آپلود کن');
    }
  }

  stopCamera(): void {
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    this.cameraOn = false;
    this.cameraStarting = false;
    const video = this.videoRef?.nativeElement;
    if (video) video.srcObject = null;
  }

  clearPhoto(notify = false): void {
    this.revokePhoto();
    this.photoUrl = null;
    this.photoName = '';
    if (notify) this.toast.info('عکس از روی صحنه برداشته شد');
  }

  private revokePhoto(): void {
    if (this.photoUrl && this.photoUrl.startsWith('blob:')) {
      URL.revokeObjectURL(this.photoUrl);
    }
  }

  // ---------- drag & drop photo ----------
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
    if (files && files.length) {
      this.handlePhotoFile(files[0]);
    }
  }

  // ---------- dragging the frame ----------
  startDrag(event: PointerEvent): void {
    if (this.lensOnly || !this.design) return;
    event.preventDefault();
    this.dragging = true;
    this.dragStartClientX = event.clientX;
    this.dragStartClientY = event.clientY;
    this.dragStartX = this.posX;
    this.dragStartY = this.posY;
  }

  @HostListener('window:pointermove', ['$event'])
  onPointerMove(event: PointerEvent): void {
    if (!this.dragging) return;
    const stage = this.stageRef?.nativeElement;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dx = ((event.clientX - this.dragStartClientX) / rect.width) * 100;
    const dy = ((event.clientY - this.dragStartClientY) / rect.height) * 100;
    this.posX = this.clamp(this.dragStartX + dx, 2, 98);
    this.posY = this.clamp(this.dragStartY + dy, 2, 98);
  }

  @HostListener('window:pointerup')
  @HostListener('window:pointercancel')
  onPointerUp(): void {
    this.dragging = false;
  }

  // ---------- adjustments ----------
  setWidth(value: string | number): void {
    this.frameWidth = this.clamp(Number(value), 14, 75);
  }

  bumpWidth(delta: number): void {
    this.frameWidth = this.clamp(this.frameWidth + delta, 14, 75);
  }

  setRotation(value: string | number): void {
    this.rotation = this.clamp(Number(value), -30, 30);
  }

  bumpRotation(delta: number): void {
    this.rotation = this.clamp(this.rotation + delta, -30, 30);
  }

  resetAdjustments(): void {
    this.posX = 50;
    this.posY = 45;
    this.frameWidth = 36;
    this.rotation = 0;
    this.flipped = false;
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
      const W = 900;
      const H = 1125;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('canvas-unsupported');

      ctx.fillStyle = '#efe9df';
      ctx.fillRect(0, 0, W, H);

      let drewSource = false;
      if (this.photoUrl) {
        const img = await this.loadImage(this.photoUrl);
        this.drawCover(ctx, img, img.naturalWidth || img.width, img.naturalHeight || img.height, W, H);
        drewSource = true;
      } else if (this.cameraOn) {
        const video = this.videoRef?.nativeElement;
        if (video && video.readyState >= 2 && video.videoWidth) {
          this.drawCover(ctx, video, video.videoWidth, video.videoHeight, W, H);
          drewSource = true;
        }
      }

      if (!drewSource) {
        this.drawGuidePlaceholder(ctx, W, H);
      }

      if (!this.lensOnly && this.shape && this.design) {
        const svgEl = this.glassesSvgRef?.nativeElement;
        if (svgEl) {
          const clone = svgEl.cloneNode(true) as SVGSVGElement;
          clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
          clone.setAttribute('width', '400');
          clone.setAttribute('height', '170');
          const xml = new XMLSerializer().serializeToString(clone);
          const svgUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
          const glassesImg = await this.loadImage(svgUrl);
          const ow = (this.frameWidth / 100) * W;
          const oh = ow * (170 / 400);
          ctx.save();
          ctx.translate((this.posX / 100) * W, (this.posY / 100) * H);
          ctx.rotate((this.rotation * Math.PI) / 180);
          ctx.scale(this.flipped ? -1 : 1, 1);
          ctx.drawImage(glassesImg, -ow / 2, -oh / 2, ow, oh);
          ctx.restore();
        }
      }

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('blob-failed');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `msn-optic-try-on-${this.selectedProduct?.id || 'frame'}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      this.toast.success('عکس تست فریم ذخیره شد', 'می‌توانی آن را با دوستانت به اشتراک بگذاری');
    } catch {
      this.toast.error('ذخیره عکس ممکن نشد', 'لطفاً دوباره تلاش کن');
    } finally {
      this.saving = false;
      this.cdr.detectChanges();
    }
  }

  private drawCover(ctx: CanvasRenderingContext2D, source: CanvasImageSource, sw: number, sh: number, cw: number, ch: number): void {
    if (!sw || !sh) return;
    const scale = Math.max(cw / sw, ch / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    ctx.drawImage(source, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
  }

  private drawGuidePlaceholder(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#f3eee6');
    bg.addColorStop(1, '#e8e0f4');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const cx = W / 2;
    const cy = H * 0.45;
    ctx.strokeStyle = 'rgba(20, 19, 15, 0.35)';
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 14]);
    ctx.beginPath();
    ctx.arc(cx - W * 0.15, cy, W * 0.115, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + W * 0.15, cy, W * 0.115, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(20, 19, 15, 0.16)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(cx, H * 0.46, W * 0.24, H * 0.25, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(20, 19, 15, 0.55)';
    ctx.textAlign = 'center';
    ctx.font = '500 30px Tahoma, sans-serif';
    ctx.fillText('عکس چهره خود را آپلود کنید', cx, H * 0.87);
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
