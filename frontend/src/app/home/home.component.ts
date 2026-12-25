import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, HostListener, OnDestroy, OnInit, QueryList, ViewChild, ViewChildren } from '@angular/core';
import { animate, style, transition, trigger } from '@angular/animations';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ShopService } from '../shop/shop.service';
import { BasketService } from '../basket/basket.service';
import { LensCatalogApiService } from '../shared/lens-catalog/lens-catalog.service';
import { IProduct } from '../shared/models/product';
import { IBrand } from '../shared/models/brand';
import { IType } from '../shared/models/type';
import { DEFAULT_HERO_SLIDES, IHeroSlide } from '../shared/models/hero-slide';
import { environment } from 'src/environments/environment';

interface IHeroShowcaseItem {
  id: string;
  name: string;
  sub: string;
  price: number;
  image: string;
  blurImage: string;
  productId: number;
  swatches: string[];
  product?: IProduct;
}

interface IHeroLensFamily {
  name: string;
  count: number;
  hex: string;
  colorName: string;
  image: string;
}

interface IRainbowLens {
  name: string;
  slug: string;
  short: string;
  color: string;
  c2: string;
  dia: string;
  bc: string;
  sph: string;
  desc: string;
  eye: string;
  model: string;
}

@Component({
  changeDetection: ChangeDetectionStrategy.Default,
  standalone: false,
  selector: 'app-home',
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss'],
  animations: [
    trigger('heroText', [
      transition(':increment', [
        style({ opacity: 0, transform: 'translate3d(0, 14px, 0)' }),
        animate('500ms cubic-bezier(0.22, 1, 0.36, 1)', style({ opacity: 1, transform: 'translate3d(0, 0, 0)' }))
      ]),
      transition(':decrement', [
        style({ opacity: 0, transform: 'translate3d(0, -14px, 0)' }),
        animate('500ms cubic-bezier(0.22, 1, 0.36, 1)', style({ opacity: 1, transform: 'translate3d(0, 0, 0)' }))
      ])
    ])
  ]
})
export class HomeComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('brandTrack') brandTrack?: ElementRef<HTMLElement>;
  @ViewChild('rbwBar') rbwBar?: ElementRef<HTMLElement>;
  @ViewChildren('rbwEye') rbwEyes?: QueryList<ElementRef<HTMLElement>>;

  private subs = new Subscription();
  private heroTimer: ReturnType<typeof setInterval> | null = null;
  private brandTimer: ReturnType<typeof setInterval> | null = null;
  private brandRaf = 0;
  private brandHover = false;
  private brandFocus = false;
  private readonly brandMs = 3800;
  private readonly brandLogosById: { [key: number]: string } = {
    1: 'rayban.svg',
    2: 'persol.svg',
    3: 'dior.svg',
    4: 'fendi.svg',
    5: 'bulgari.svg',
    6: 'gucci.svg',
    7: 'swarovski.svg',
    8: 'milano.svg',
    9: 'mango.svg'
  };
  readonly heroMs = 6000;
  readonly siteImg = environment.backendUrl.replace(/\/api\/?$/, '') + '/images/site/';
  featured: IProduct[] = [];
  heroIndex = 0;
  heroView: 'list' | 'grid' | 'detail' = 'list';
  heroHover = false;
  detailIn = false;
  detailSwatch = 0;
  adding = false;
  added = false;
  toastOn = false;
  toastText = '';
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private detailTimer: ReturnType<typeof setTimeout> | null = null;
  private bumpTimer: ReturnType<typeof setTimeout> | null = null;
  readonly heroItems: IHeroShowcaseItem[] = [
    {
      id: 'lumen',
      name: 'LUMEN',
      sub: 'عینک آفتابی اورسایز داندی',
      price: 3100000,
      image: 'assets/images/hero/glasses-lumen.png',
      blurImage: 'assets/images/hero/blur-lumen.png',
      productId: 12,
      swatches: ['#b07a3a', '#8d8d8c', '#e7dcc4']
    },
    {
      id: 'kael',
      name: 'KAEL',
      sub: 'عینک آفتابی مربعی مه‌آلود',
      price: 2850000,
      image: 'assets/images/hero/glasses-kael.png',
      blurImage: 'assets/images/hero/blur-kael.png',
      productId: 11,
      swatches: ['#8d8d8c', '#23261f', '#c9b79a']
    },
    {
      id: 'mirei',
      name: 'MIREI',
      sub: 'عینک آفتابی گربه‌ای کرم',
      price: 2950000,
      image: 'assets/images/hero/glasses-mirei.png',
      blurImage: 'assets/images/hero/blur-mirei.png',
      productId: 8,
      swatches: ['#e7dcc4', '#b07a3a', '#7c5a3a']
    },
    {
      id: 'oden',
      name: 'ODEN',
      sub: 'عینک آفتابی گرد کهربایی',
      price: 2700000,
      image: 'assets/images/hero/glasses-oden.png',
      blurImage: 'assets/images/hero/blur-oden.png',
      productId: 10,
      swatches: ['#b07a3a', '#8d8d8c', '#e7dcc4']
    }
  ];
  studioIndex = 0;
  studioProduct: IProduct = null;
  types: IType[] = [
    { id: 1, title: 'عینک طبی زنانه' },
    { id: 2, title: 'عینک طبی مردانه' },
    { id: 3, title: 'عینک کامپیوتر' },
    { id: 4, title: 'عینک آفتابی زنانه' },
    { id: 5, title: 'عینک آفتابی مردانه' }
  ];
  brands: IBrand[] = [];
  brandIndex = 0;
  brandProgress = 0;
  loading = true;

  /** Soft pastel tints for the glass category bubbles (frame types). */
  readonly frameTints = ['#ecdad6', '#e6e1d2', '#dbe5ec', '#e3def0', '#dfe7dc', '#d9dde4'];
  lensFamilies: IHeroLensFamily[] = [];

  heroSlides: IHeroSlide[] = DEFAULT_HERO_SLIDES;

  /** Rainbow colour-lens teaser (design ported from the supplied play.html). */
  readonly rainbowMs = 5200;
  readonly rainbowLenses: IRainbowLens[] = [
    {
      name: 'SOLE HAZEL 3T',
      slug: 'sole-hazel-3t',
      short: 'هیزل',
      color: 'عسلی گرم',
      c2: '#d9b477',
      dia: '۱۴.۲ میلی‌متر',
      bc: '۸.۶ میلی‌متر',
      sph: '۰.۰۰ تا ۱۰.۰۰',
      desc: 'قهوه‌ای عسلیِ گرم با حاشیهٔ نرم؛ روی چشم تیره رنگ را روشن می‌کند و حالتی طبیعی دارد.',
      eye: 'assets/images/rainbow/eye-sole-hazel-3t.jpg',
      model: 'assets/images/rainbow/model-sole-hazel-3t.webp'
    },
    {
      name: 'VEGA GRAY',
      slug: 'vega-gray',
      short: 'وگا گری',
      color: 'خاکستری دودی',
      c2: '#b9c4b4',
      dia: '۱۴.۵ میلی‌متر',
      bc: '۸.۶ میلی‌متر',
      sph: '۰.۰۰ تا ۱۰.۰۰',
      desc: 'خاکستریِ مایل به سبز با لبهٔ محو؛ روی چشم قهوه‌ای هم طبیعی می‌نشیند و نگاه را روشن‌تر نشان می‌دهد.',
      eye: 'assets/images/rainbow/eye-vega-gray.jpg',
      model: 'assets/images/rainbow/model-vega-gray.webp'
    },
    {
      name: 'VEGA BLUE',
      slug: 'vega-blue',
      short: 'وگا بلو',
      color: 'آبی یخی',
      c2: '#a3c8dd',
      dia: '۱۴.۵ میلی‌متر',
      bc: '۸.۶ میلی‌متر',
      sph: '۰.۰۰ تا ۱۰.۰۰',
      desc: 'آبیِ یخی با مرکز شفاف؛ چشم را بازتر نشان می‌دهد و با آرایش صورتی و نقره‌ای خوب جفت می‌شود.',
      eye: 'assets/images/rainbow/eye-vega-blue.jpg',
      model: 'assets/images/rainbow/model-vega-blue.webp'
    },
    {
      name: 'WHITE GRAY 3T',
      slug: 'white-gray-3t',
      short: 'وایت گری',
      color: 'بنفش دودی',
      c2: '#c6b6d8',
      dia: '۱۴.۲ میلی‌متر',
      bc: '۸.۶ میلی‌متر',
      sph: 'فقط پلانو (۰.۰۰)',
      desc: 'خاکستریِ بنفش‌زده با هالهٔ روشن دور عنبیه؛ گزینه‌ای نرم برای عصر و نور کم.',
      eye: 'assets/images/rainbow/eye-white-gray-3t.jpg',
      model: 'assets/images/rainbow/model-white-gray-3t.webp'
    },
    {
      name: 'SOLE GREEN 3T',
      slug: 'sole-green-3t',
      short: 'سول گرین',
      color: 'سبز زیتونی',
      c2: '#b0c48f',
      dia: '۱۴.۲ میلی‌متر',
      bc: '۸.۶ میلی‌متر',
      sph: '۰.۰۰ تا ۱۰.۰۰',
      desc: 'سبز زیتونیِ مات با حاشیهٔ محو؛ روی چشم روشن و قهوه‌ای، ته‌رنگ خاص و طبیعی می‌سازد.',
      eye: 'assets/images/rainbow/eye-sole-green-3t.jpg',
      model: 'assets/images/rainbow/model-sole-green-3t.webp'
    }
  ];
  rainbowIndex = 0;
  rainbowFront = 0;
  rainbowLayers: string[] = ['assets/images/rainbow/model-sole-hazel-3t.webp', ''];
  rainbowPlaying = true;
  rainbowReduced = false;
  rainbowToastOn = false;
  rainbowToast = '';
  private rbwAnim: Animation | null = null;
  private rbwPointerX: number | null = null;
  private rbwPointerY: number | null = null;
  private rbwToastTimer: ReturnType<typeof setTimeout> | null = null;
  private rbwScrollTimer: ReturnType<typeof setTimeout> | null = null;

  categoryMeta: { [key: number]: { desc: string; image: string; tag: string; en: string } } = {
    1: {
      tag: 'زنانه',
      en: 'Women — Optical',
      desc: 'فریم‌های ظریف و شیک با امکان نصب عدسی طبی نسخه‌دار؛ سبک و راحت برای هر روز.',
      image: 'cat-study.png'
    },
    2: {
      tag: 'مردانه',
      en: 'Men — Optical',
      desc: 'فریم‌های کلاسیک و مدرن مردانه با تناسب دقیق، متریال مقاوم و طراحی ماندگار.',
      image: 'cat-nature.png'
    },
    3: {
      tag: 'کامپیوتر',
      en: 'Blue Light — Screen',
      desc: 'فریم‌های سبک و امروزی با امکان نصب عدسی فیلتر نور آبی برای کار طولانی با نمایشگر.',
      image: 'cat-computer.png'
    }
  };

  tryonSteps = [
    { n: '01', title: 'عکس چهره‌ات را بده', desc: 'یک عکس روبه‌رو از صورتت آپلود کن یا دوربین را روشن کن.' },
    { n: '02', title: 'فریم را انتخاب و تنظیم کن', desc: 'فریم دلخواه را انتخاب کن و اندازه، زاویه و جای آن را با انگشت یا ماوس تنظیم کن.' },
    { n: '03', title: 'ذخیره کن و خرید کن', desc: 'عکس تست را ذخیره کن و اگر پسندیدی، همان فریم را به سبد خرید اضافه کن.' }
  ];

  studioPerks = [
    { n: '01', title: 'چرخش ۳۶۰ درجه', desc: 'فریم را با ماوس یا لمس بچرخان و از هر زاویه ببین.' },
    { n: '02', title: 'تغییر عدسی', desc: 'شفاف، آفتابی، فیلتر نور آبی یا بدون عدسی.' },
    { n: '03', title: 'همگام با تست مجازی', desc: 'همان فریمی که روی صورتت امتحان می‌کنی، اینجا هم می‌بینی.' }
  ];

  features = [
    { icon: 'fa-certificate', title: 'ضمانت اصالت کالا', desc: 'تمامی فریم‌ها اورجینال و همراه با کارت ضمانت ۲۴ ماهه هستند.' },
    { icon: 'fa-truck-fast', title: 'ارسال سریع و مطمئن', desc: 'ارسال به سراسر کشور با بسته‌بندی ویژه و امکان تحویل اکسپرس.' },
    { icon: 'fa-rotate-left', title: '۷ روز مهلت بازگشت', desc: 'اگر فریم به سلیقه‌ات نبود، بدون دغدغه تعویض یا بازگردان.' },
    { icon: 'fa-camera-retro', title: 'تست فریم مجازی', desc: 'قبل از خرید، فریم را روی عکس چهره خودت امتحان کن.' }
  ];

  testimonials = [
    { name: 'نگار محمدی', role: 'عکاس', text: 'قبل از خرید با تست فریم مجازی امتحانش کردم؛ دقیقاً همان چیزی بود که روی صورتم تصور می‌کردم. کیفیت فریم و بسته‌بندی هم فوق‌العاده بود.' },
    { name: 'امیرحسین رضایی', role: 'برنامه‌نویس', text: 'فریم ری‌بن کلاب‌مستر را سفارش دادم؛ اصل بودنش با کد محصول و کارت ضمانت مشخص بود. ارسال هم فقط دو روز طول کشید.' },
    { name: 'سارا کریمی', role: 'طراح گرافیک', text: 'پشتیبانی خیلی حرفه‌ای بود؛ در انتخاب فرم مناسب صورتم کمکم کردند و نتیجه از انتظارم بهتر شد.' }
  ];

  constructor(
    private shopService: ShopService,
    private basketService: BasketService,
    private lensCatalog: LensCatalogApiService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.rainbowReduced = this.prefersReducedMotion();
    this.rainbowPlaying = !this.rainbowReduced;
    this.rainbowLayers = [this.rainbowLenses[0].model, ''];
    if (typeof Image !== 'undefined') {
      this.rainbowLenses.forEach((l) => {
        const img = new Image();
        img.src = l.model;
      });
    }
    this.loadProducts();
    this.loadTypes();
    this.loadBrands();
    this.loadHeroSlides();
    this.loadLensFamilies();
    this.restartHeroTimer();
  }

  ngAfterViewInit(): void {
    this.restartBrandTimer();
    this.selectRainbow(0, true);
  }

  ngOnDestroy(): void {
    this.stopHeroTimer();
    this.stopBrandTimer();
    if (this.brandRaf) cancelAnimationFrame(this.brandRaf);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    if (this.detailTimer) clearTimeout(this.detailTimer);
    if (this.bumpTimer) clearTimeout(this.bumpTimer);
    if (this.rbwAnim) {
      this.rbwAnim.onfinish = null;
      this.rbwAnim.cancel();
      this.rbwAnim = null;
    }
    if (this.rbwToastTimer) clearTimeout(this.rbwToastTimer);
    if (this.rbwScrollTimer) clearTimeout(this.rbwScrollTimer);
    this.subs.unsubscribe();
  }

  get activeRainbow(): IRainbowLens {
    return this.rainbowLenses[this.rainbowIndex] || this.rainbowLenses[0];
  }

  trackRainbow(_index: number, item: IRainbowLens): string {
    return item.slug;
  }

  /** Selects a Rainbow lens, cross-fades the model layer and restarts the auto-play bar. */
  selectRainbow(index: number, skipScroll = false): void {
    const n = this.rainbowLenses.length;
    if (!n) return;
    const i = ((index % n) + n) % n;
    this.rainbowIndex = i;
    const lens = this.rainbowLenses[i];
    const current = this.rainbowLayers[this.rainbowFront];
    if (current !== lens.model) {
      const back = 1 - this.rainbowFront;
      this.rainbowLayers[back] = lens.model;
      this.rainbowFront = back;
    }
    this.startRainbowBar();
    if (!skipScroll) this.scrollRainbowEye(i);
  }

  stepRainbow(dir: number): void {
    this.selectRainbow(this.rainbowIndex + dir);
  }

  toggleRainbowPlay(): void {
    const next = !this.rainbowPlaying;
    this.rainbowPlaying = next;
    if (!this.rbwAnim) {
      if (next) this.startRainbowBar();
      return;
    }
    if (next) {
      if (this.rbwAnim.playState === 'finished') this.startRainbowBar();
      else this.rbwAnim.play();
    } else {
      this.rbwAnim.pause();
    }
  }

  restartRainbow(): void {
    this.rainbowPlaying = true;
    this.selectRainbow(0);
    this.flashRainbow('تیزر از ابتدا پخش می‌شود');
  }

  onRainbowKeydown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const tag = (event.target as HTMLElement | null)?.tagName || '';
    const k = event.key;
    if (k === 'ArrowLeft') {
      event.preventDefault();
      this.stepRainbow(1);
    } else if (k === 'ArrowRight') {
      event.preventDefault();
      this.stepRainbow(-1);
    } else if (k === 'Home') {
      event.preventDefault();
      this.selectRainbow(0);
    } else if (k === 'End') {
      event.preventDefault();
      this.selectRainbow(this.rainbowLenses.length - 1);
    } else if (k === ' ' || k === 'Spacebar') {
      if (tag === 'BUTTON' || tag === 'A') return;
      event.preventDefault();
      this.toggleRainbowPlay();
    } else if (k >= '1' && k <= '5' && k.length === 1) {
      this.selectRainbow(+k - 1);
    } else if (k === 'r' || k === 'R') {
      this.restartRainbow();
    }
  }

  onRainbowPointerDown(event: PointerEvent): void {
    if ((event.target as HTMLElement | null)?.closest?.('button, a')) return;
    this.rbwPointerX = event.clientX;
    this.rbwPointerY = event.clientY;
  }

  onRainbowPointerUp(event: PointerEvent): void {
    if (this.rbwPointerX === null) return;
    const dx = event.clientX - this.rbwPointerX;
    const dy = event.clientY - (this.rbwPointerY ?? event.clientY);
    this.rbwPointerX = null;
    this.rbwPointerY = null;
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) this.stepRainbow(dx < 0 ? 1 : -1);
  }

  onRainbowPointerCancel(): void {
    this.rbwPointerX = null;
    this.rbwPointerY = null;
  }

  private startRainbowBar(): void {
    const bar = this.rbwBar?.nativeElement;
    if (!bar) return;
    if (this.rbwAnim) {
      this.rbwAnim.onfinish = null;
      this.rbwAnim.cancel();
      this.rbwAnim = null;
    }
    bar.style.width = '0%';
    if (this.rainbowReduced || typeof bar.animate !== 'function') return;
    const anim = bar.animate([{ width: '0%' }, { width: '100%' }], {
      duration: this.rainbowMs,
      easing: 'linear',
      fill: 'forwards'
    });
    anim.onfinish = () => {
      if (!this.rainbowPlaying) return;
      if (typeof document !== 'undefined' && document.hidden) {
        this.startRainbowBar();
        return;
      }
      this.selectRainbow(this.rainbowIndex + 1);
    };
    if (!this.rainbowPlaying) anim.pause();
    this.rbwAnim = anim;
  }

  private scrollRainbowEye(index: number): void {
    if (this.rbwScrollTimer) clearTimeout(this.rbwScrollTimer);
    this.rbwScrollTimer = setTimeout(() => {
      const el = this.rbwEyes?.toArray()[index]?.nativeElement;
      const rail = el?.parentElement;
      if (!el || !rail || typeof rail.scrollTo !== 'function') return;
      const er = el.getBoundingClientRect();
      const rr = rail.getBoundingClientRect();
      const maxLeft = Math.max(0, rail.scrollWidth - rail.clientWidth);
      const maxTop = Math.max(0, rail.scrollHeight - rail.clientHeight);
      const left = Math.min(maxLeft, Math.max(0, rail.scrollLeft + (er.left - rr.left) - (rail.clientWidth - er.width) / 2));
      const top = Math.min(maxTop, Math.max(0, rail.scrollTop + (er.top - rr.top) - (rail.clientHeight - er.height) / 2));
      try {
        rail.scrollTo({ left, top, behavior: this.rainbowReduced ? 'auto' : 'smooth' });
      } catch {
        rail.scrollLeft = left;
        rail.scrollTop = top;
      }
    }, 0);
  }

  private flashRainbow(message: string): void {
    this.rainbowToast = message;
    this.rainbowToastOn = true;
    if (this.rbwToastTimer) clearTimeout(this.rbwToastTimer);
    this.rbwToastTimer = setTimeout(() => (this.rainbowToastOn = false), 1900);
  }

  @HostListener('document:keydown.escape')
  onDocumentEscape(): void {
    if (this.heroView === 'detail') this.closeDetail();
  }

  categoryFor(type: IType, index: number) {
    return this.categoryMeta[type?.id] || this.categoryMeta[index + 1] || this.categoryMeta[1];
  }

  frameImage(type: IType): string {
    const title = type?.title || '';
    if (title.includes('آفتابی')) return title.includes('زنانه') ? 'cat-frame-sun-women.png' : 'cat-frame-sun-men.png';
    if (type?.id === 2) return 'cat-frame-men.png';
    if (type?.id === 3) return 'cat-frame-screen.png';
    return 'cat-frame-women.png';
  }

  frameTint(index: number): string {
    return this.frameTints[index % this.frameTints.length];
  }

  trackLensFamily(_index: number, item: IHeroLensFamily) {
    return item.name;
  }

  /** Minimal 3D tilt for the category bubbles (skipped for touch / reduced motion). */
  onCatMove(event: PointerEvent) {
    if (event.pointerType === 'touch' || this.prefersReducedMotion()) return;
    const el = event.currentTarget as HTMLElement | null;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    el.style.setProperty('--cry', (px * 20).toFixed(2) + 'deg');
    el.style.setProperty('--crx', (-py * 18).toFixed(2) + 'deg');
    el.classList.add('is-tilting');
  }

  onCatLeave(event: PointerEvent) {
    const el = event.currentTarget as HTMLElement | null;
    if (!el) return;
    el.classList.remove('is-tilting');
    el.style.removeProperty('--cry');
    el.style.removeProperty('--crx');
  }

  private loadLensFamilies() {
    const sub$ = this.lensCatalog.getModels().subscribe({
      next: (res) => {
        const counts = new Map<string, number>();
        (res?.filters?.colorFamilies || []).forEach((f) => counts.set(f.name, f.count));
        const picks = new Map<string, IHeroLensFamily>();
        (res?.items || []).forEach((m) => {
          const name = (m.colorFamily || '').trim();
          if (!name || picks.has(name)) return;
          picks.set(name, {
            name,
            count: counts.get(name) || 0,
            hex: m.colorHex || '#9da793',
            colorName: m.colorName || name,
            image: this.lensCatalog.resolveAssetUrl(m.textureUrl || m.imageUrl)
          });
        });
        const order = ['آبی', 'قهوه‌ای', 'سبز', 'خاکستری', 'زیتونی', 'عاجی'];
        const rank = (name: string) => {
          const i = order.indexOf(name);
          return i < 0 ? 99 : i;
        };
        this.lensFamilies = [...picks.values()].sort((a, b) => rank(a.name) - rank(b.name));
      },
      error: () => {}
    });
    this.subs.add(sub$);
  }

  trackById(_index: number, item: IType) {
    return item.id;
  }

  trackProduct(_index: number, item: IProduct) {
    return item.id;
  }

  trackBrand(_index: number, item: IBrand) {
    return item.id;
  }

  trackHero(_index: number, item: IHeroShowcaseItem) {
    return item.id;
  }

  onHeroPairClick(index: number, event: Event) {
    if (this.heroSlotClass(index) === 'is-center') {
      this.openDetail(index);
      return;
    }
    event.preventDefault();
    this.selectHero(index);
  }

  /** Opens the product detail stage (same flow as clicking the centre frame in the Velour template). */
  openDetail(index: number) {
    const count = this.heroItems.length;
    if (!count) return;
    this.heroIndex = ((index % count) + count) % count;
    this.heroView = 'detail';
    this.detailSwatch = 0;
    this.added = false;
    this.adding = false;
    this.detailIn = false;
    this.stopHeroTimer();
    if (this.detailTimer) clearTimeout(this.detailTimer);
    this.detailTimer = setTimeout(() => (this.detailIn = true), 40);
  }

  closeDetail() {
    if (this.heroView !== 'detail') return;
    this.detailIn = false;
    this.heroView = 'list';
    this.restartHeroTimer();
  }

  selectSwatch(index: number) {
    this.detailSwatch = index;
  }

  addDetailToBag() {
    if (this.adding || this.added) return;
    const item = this.detailItem;
    const product = item?.product;
    if (!product) {
      void this.router.navigate(['/shop']);
      return;
    }
    this.adding = true;
    this.runFlyAnimation(item);
    this.basketService.addItemToBasket(product).subscribe({
      next: () => {
        this.adding = false;
        this.added = true;
        this.showToast('به سبد خرید اضافه شد');
      },
      error: () => {
        this.adding = false;
        this.showToast('افزودن به سبد انجام نشد؛ دوباره تلاش کن');
      }
    });
  }

  private runFlyAnimation(item: IHeroShowcaseItem) {
    if (this.prefersReducedMotion()) {
      this.bumpBag();
      return;
    }
    const fig = document.querySelector('.vh-dfig') as HTMLElement | null;
    const bag = document.querySelector('.nav-tools .bag-btn') as HTMLElement | null;
    if (!fig || !bag) {
      this.bumpBag();
      return;
    }
    const figR = fig.getBoundingClientRect();
    const bagR = bag.getBoundingClientRect();
    const w = Math.min(figR.width * 0.62, 300);
    const fly = document.createElement('div');
    fly.className = 'vh-fly';
    fly.style.cssText = `position:fixed;left:${figR.left + figR.width / 2 - w / 2}px;top:${figR.top + figR.height / 2 - w * 0.375}px;width:${w}px;height:${w * 0.75}px;z-index:180;pointer-events:none;will-change:transform,opacity;`;
    const img = document.createElement('img');
    img.src = item.image;
    img.alt = '';
    img.style.cssText = 'display:block;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 10px 10px rgba(70,75,60,.2));';
    fly.appendChild(img);
    document.body.appendChild(fly);
    const dx = bagR.left + bagR.width / 2 - (figR.left + figR.width / 2);
    const dy = bagR.top + bagR.height / 2 - (figR.top + figR.height / 2);
    const anim = fly.animate(
      [
        { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 },
        { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 70}px) scale(.62) rotate(-16deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(.08) rotate(30deg)`, opacity: 0.2 }
      ],
      { duration: 850, easing: 'cubic-bezier(.45,.05,.35,1)' }
    );
    const done = () => {
      fly.remove();
      this.bumpBag();
    };
    anim.onfinish = done;
    anim.oncancel = done;
  }

  private bumpBag() {
    if (this.bumpTimer) clearTimeout(this.bumpTimer);
    this.bumpTimer = setTimeout(() => {
      const count = document.querySelector('.nav-tools .bag-count') as HTMLElement | null;
      if (!count) return;
      count.classList.remove('bump');
      void count.offsetWidth;
      count.classList.add('bump');
      setTimeout(() => count.classList.remove('bump'), 560);
    }, 60);
  }

  private showToast(message: string) {
    this.toastText = message;
    this.toastOn = true;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => (this.toastOn = false), 2200);
  }

  brandLogo(brand: IBrand): string {
    const byId = this.brandLogosById[brand?.id];
    if (byId) return 'assets/images/brands/' + byId;
    const title = brand?.title || '';
    if (title.includes('پرسول')) return 'assets/images/brands/persol.svg';
    if (title.includes('دیور')) return 'assets/images/brands/dior.svg';
    if (title.includes('فندی')) return 'assets/images/brands/fendi.svg';
    if (title.includes('بولگاری')) return 'assets/images/brands/bulgari.svg';
    if (title.includes('گوچی')) return 'assets/images/brands/gucci.svg';
    if (title.includes('سوارووسکی')) return 'assets/images/brands/swarovski.svg';
    if (title.includes('میلانو')) return 'assets/images/brands/milano.svg';
    if (title.includes('مانگو')) return 'assets/images/brands/mango.svg';
    return 'assets/images/brands/rayban.svg';
  }

  onBrandEnter(): void {
    this.brandHover = true;
    this.syncBrandTimer();
  }

  onBrandLeave(): void {
    this.brandHover = false;
    this.syncBrandTimer();
  }

  onBrandFocusIn(): void {
    this.brandFocus = true;
    this.syncBrandTimer();
  }

  onBrandFocusOut(event: FocusEvent): void {
    const host = event.currentTarget as HTMLElement | null;
    const next = event.relatedTarget as Node | null;
    if (!host || !next || !host.contains(next)) {
      this.brandFocus = false;
      this.syncBrandTimer();
    }
  }

  onBrandKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.nextBrand();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.prevBrand();
    }
  }

  onBrandScroll(): void {
    if (this.brandRaf) return;
    this.brandRaf = requestAnimationFrame(() => {
      this.brandRaf = 0;
      const m = this.brandMetrics();
      if (!m) return;
      const rawIdx = m.el.scrollLeft / m.step;
      const idx = Math.min(m.maxIndex, Math.max(0, Math.round(rawIdx)));
      const progress = m.max > 0 ? Math.min(100, Math.max(0, (m.el.scrollLeft / m.max) * 100)) : 0;
      if (Math.abs(rawIdx - idx) * m.step < 2 && idx !== this.brandIndex) this.brandIndex = idx;
      if (Math.abs(progress - this.brandProgress) > 0.4) this.brandProgress = progress;
    });
  }

  nextBrand(): void {
    const m = this.brandMetrics();
    if (!m || m.max <= 0) return;
    const next = this.brandIndex >= m.maxIndex ? 0 : this.brandIndex + 1;
    this.brandIndex = next;
    this.scrollBrandTo(Math.min(m.max, next * m.step));
  }

  prevBrand(): void {
    const m = this.brandMetrics();
    if (!m || m.max <= 0) return;
    const prev = this.brandIndex <= 0 ? m.maxIndex : this.brandIndex - 1;
    this.brandIndex = prev;
    this.scrollBrandTo(Math.min(m.max, prev * m.step));
  }

  private scrollBrandTo(left: number): void {
    const el = this.brandTrack?.nativeElement;
    if (!el) return;
    el.scrollTo({ left, behavior: this.prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  private brandMetrics(): { el: HTMLElement; step: number; max: number; maxIndex: number } | null {
    const el = this.brandTrack?.nativeElement;
    if (!el) return null;
    const first = el.querySelector('.brand-slide') as HTMLElement | null;
    const step = first ? first.getBoundingClientRect().width : el.clientWidth;
    if (!step) return null;
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    const perView = Math.max(1, Math.round(el.clientWidth / step));
    const maxIndex = Math.max(0, this.brands.length - perView);
    return { el, step, max, maxIndex };
  }

  private restartBrandTimer(): void {
    this.stopBrandTimer();
    if (this.prefersReducedMotion()) return;
    this.brandTimer = setInterval(() => this.advanceBrands(), this.brandMs);
  }

  private stopBrandTimer(): void {
    if (this.brandTimer) {
      clearInterval(this.brandTimer);
      this.brandTimer = null;
    }
  }

  private syncBrandTimer(): void {
    if (this.brandHover || this.brandFocus) {
      this.stopBrandTimer();
    } else {
      this.restartBrandTimer();
    }
  }

  private advanceBrands(): void {
    if (this.brandHover || this.brandFocus) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const m = this.brandMetrics();
    if (!m || m.max <= 0 || this.brands.length < 2) return;
    const next = this.brandIndex >= m.maxIndex ? 0 : this.brandIndex + 1;
    this.brandIndex = next;
    this.scrollBrandTo(Math.min(m.max, next * m.step));
  }

  private prefersReducedMotion(): boolean {
    return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  get activeHeroItem(): IHeroShowcaseItem {
    return this.heroItems[this.heroIndex] || this.heroItems[0];
  }

  get detailItem(): IHeroShowcaseItem {
    return this.activeHeroItem;
  }

  get detailProduct(): IProduct | null {
    return this.detailItem?.product || null;
  }

  get detailBlurLeft(): string {
    const count = this.heroItems.length;
    return this.heroItems[(this.heroIndex + 1) % count]?.blurImage || this.detailItem.image;
  }

  get detailBlurRight(): string {
    const count = this.heroItems.length;
    return this.heroItems[(this.heroIndex - 1 + count) % count]?.blurImage || this.detailItem.image;
  }

  get activeHeroSlide(): IHeroSlide | null {
    if (!this.heroSlides.length) return null;
    return this.heroSlides[this.heroIndex % this.heroSlides.length];
  }

  /** Ring offset of a showcase item relative to the active one (0 = center, ±1 = sides, ±2 = hidden). */
  heroSlotClass(index: number): string {
    const count = this.heroItems.length;
    let d = (index - this.heroIndex + count) % count;
    if (d > count / 2) d -= count;
    if (d === 0) return 'is-center';
    if (d === -1) return 'is-left';
    if (d === 1) return 'is-right';
    return d < 0 ? 'is-left is-far' : 'is-right is-far';
  }

  heroSlotImage(index: number): string {
    return this.heroSlotClass(index) === 'is-center' ? this.heroItems[index].image : this.heroItems[index].blurImage;
  }

  selectHero(index: number) {
    const count = this.heroItems.length;
    if (!count) return;
    this.heroIndex = ((index % count) + count) % count;
    this.heroView = 'list';
    this.restartHeroTimer();
  }

  stepHero(dir: number) {
    if (this.heroView !== 'list') return;
    this.selectHero(this.heroIndex + dir);
  }

  setHeroView(view: 'list' | 'grid') {
    if (this.heroView === view) return;
    this.heroView = view;
    this.restartHeroTimer();
  }

  onHeroEnter(): void {
    this.heroHover = true;
  }

  onHeroLeave(): void {
    this.heroHover = false;
  }

  onHeroKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.heroView === 'detail') {
      this.closeDetail();
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || this.heroView !== 'list') return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.stepHero(1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.stepHero(-1);
    }
  }

  private restartHeroTimer(): void {
    this.stopHeroTimer();
    if (this.heroItems.length < 2) return;
    if (typeof window === 'undefined' || !window.matchMedia) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.heroTimer = setInterval(() => this.advanceHero(), this.heroMs);
  }

  private stopHeroTimer(): void {
    if (this.heroTimer) {
      clearInterval(this.heroTimer);
      this.heroTimer = null;
    }
  }

  private advanceHero(): void {
    const count = this.heroItems.length;
    if (count < 2 || document.hidden || this.heroHover || this.heroView !== 'list') return;
    this.heroIndex = (this.heroIndex + 1) % count;
  }

  selectStudio(index: number) {
    const list = this.featured.slice(0, 4);
    if (!list[index]) return;
    this.studioIndex = index;
    this.studioProduct = list[index];
  }

  private loadProducts() {
    const sub$ = this.shopService.getProducts().subscribe({
      next: (res) => {
        this.featured = (res?.result || []).slice(0, 8);
        this.studioProduct = this.featured[0] || null;
        this.studioIndex = 0;
        this.loading = false;
      },
      error: () => (this.loading = false)
    });
    this.subs.add(sub$);
    this.heroItems.forEach((item) => {
      if (!item.productId) return;
      const sub = this.shopService.getProduct(item.productId).subscribe({
        next: (product) => {
          if (product?.id) item.product = product;
        },
        error: () => {}
      });
      this.subs.add(sub);
    });
  }

  private loadTypes() {
    const sub$ = this.shopService.getTypes(false).subscribe({
      next: (res) => {
        if (res?.length) this.types = res;
      },
      error: () => {}
    });
    this.subs.add(sub$);
  }

  private loadBrands() {
    const sub$ = this.shopService.getBrands(false).subscribe({
      next: (res) => {
        if (res?.length) {
          this.brands = res;
          this.brandIndex = 0;
          this.brandProgress = 0;
          setTimeout(() => {
            const el = this.brandTrack?.nativeElement;
            if (el) el.scrollLeft = 0;
            this.onBrandScroll();
          });
        }
      },
      error: () => {}
    });
    this.subs.add(sub$);
  }

  private loadHeroSlides() {
    const sub$ = this.shopService.getHeroSlides().subscribe({
      next: (res) => {
        const items = (res?.items || []).filter((s) => s && s.image);
        if (items.length) {
          this.heroSlides = items;
          this.restartHeroTimer();
        }
      },
      error: () => {}
    });
    this.subs.add(sub$);
  }
}
