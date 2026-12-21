import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { animate, style, transition, trigger } from '@angular/animations';
import { Subscription } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { ShopService } from '../shop/shop.service';
import { BasketService } from '../basket/basket.service';
import { IProduct } from '../shared/models/product';
import { IBrand } from '../shared/models/brand';
import { IType } from '../shared/models/type';
import { DEFAULT_HERO_SLIDES, DEFAULT_HERO_SUBTITLE, IHeroSlide } from '../shared/models/hero-slide';
import { environment } from 'src/environments/environment';

@Component({
  changeDetection: ChangeDetectionStrategy.Default,
  standalone: false,
  selector: 'app-home',
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss'],
  animations: [
    trigger('heroText', [
      transition(':increment', [
        style({ opacity: 0, transform: 'translate3d(-26px, 0, 0)' }),
        animate('800ms 120ms cubic-bezier(0.22, 1, 0.36, 1)', style({ opacity: 1, transform: 'translate3d(0, 0, 0)' }))
      ]),
      transition(':decrement', [
        style({ opacity: 0, transform: 'translate3d(26px, 0, 0)' }),
        animate('800ms 120ms cubic-bezier(0.22, 1, 0.36, 1)', style({ opacity: 1, transform: 'translate3d(0, 0, 0)' }))
      ])
    ]),
    trigger('heroCard', [
      transition(':increment', [
        style({ opacity: 0, transform: 'translate3d(0, 16px, 0) scale(0.97)' }),
        animate('700ms 160ms cubic-bezier(0.22, 1, 0.36, 1)', style({ opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }))
      ]),
      transition(':decrement', [
        style({ opacity: 0, transform: 'translate3d(0, -16px, 0) scale(0.97)' }),
        animate('700ms 160ms cubic-bezier(0.22, 1, 0.36, 1)', style({ opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }))
      ])
    ])
  ]
})
export class HomeComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('brandTrack') brandTrack?: ElementRef<HTMLElement>;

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
  readonly defaultSubtitle = DEFAULT_HERO_SUBTITLE;
  readonly siteImg = environment.backendUrl.replace(/\/api\/?$/, '') + '/images/site/';
  featured: IProduct[] = [];
  heroIndex = 0;
  heroProduct: IProduct = null;
  heroAdded = false;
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

  heroSlides: IHeroSlide[] = DEFAULT_HERO_SLIDES;

  lenses = [
    { icon: 'fa-glasses', title: 'عدسی طبی نسخه‌دار', desc: 'نصب دقیق عدسی مطابق نسخهٔ چشم‌پزشک، از ساده تا چندکانونی.' },
    { icon: 'fa-shield-halved', title: 'فیلتر نور آبی', desc: 'کاهش خستگی چشم در ساعت‌های طولانی کار با نمایشگر.' },
    { icon: 'fa-sun', title: 'عدسی فتوسماتیک', desc: 'شفاف در فضای بسته، آفتابی در بیرون؛ همیشه همراه تو.' },
    { icon: 'fa-screwdriver-wrench', title: 'تنظیم و تعمیر فریم', desc: 'تنظیم پیچ و پل، تعویض لاستیک و پولیش حرفه‌ای فریم.' }
  ];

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

  constructor(private shopService: ShopService, private basketService: BasketService, private toast: ToastrService) {}

  ngOnInit(): void {
    this.loadProducts();
    this.loadTypes();
    this.loadBrands();
    this.loadHeroSlides();
    this.restartHeroTimer();
  }

  ngAfterViewInit(): void {
    this.restartBrandTimer();
  }

  ngOnDestroy(): void {
    this.stopHeroTimer();
    this.stopBrandTimer();
    if (this.brandRaf) cancelAnimationFrame(this.brandRaf);
    this.subs.unsubscribe();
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

  trackById(_index: number, item: IType) {
    return item.id;
  }

  trackProduct(_index: number, item: IProduct) {
    return item.id;
  }

  trackBrand(_index: number, item: IBrand) {
    return item.id;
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

  selectHero(index: number) {
    if (!this.heroSlides[index]) return;
    this.heroIndex = index;
    this.syncHeroProduct();
    this.heroAdded = false;
    this.restartHeroTimer();
  }

  private restartHeroTimer(): void {
    this.stopHeroTimer();
    if (this.heroSlides.length < 2) return;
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
    const count = this.heroSlides.length;
    if (count < 2 || document.hidden) return;
    const next = (this.heroIndex + 1) % count;
    this.heroIndex = next;
    this.syncHeroProduct();
    this.heroAdded = false;
  }

  /** Hero product card follows the active slide, cycling through featured products when slide count differs. */
  private syncHeroProduct(): void {
    const list = this.featured.slice(0, 4);
    this.heroProduct = list.length ? list[this.heroIndex % list.length] : null;
  }

  selectStudio(index: number) {
    const list = this.featured.slice(0, 4);
    if (!list[index]) return;
    this.studioIndex = index;
    this.studioProduct = list[index];
  }

  addHeroToBasket() {
    if (!this.heroProduct || this.heroAdded) return;
    const product = this.heroProduct;
    this.basketService.addItemToBasket(product).subscribe(() => {
      this.heroAdded = true;
      this.toast.success('به سبد خرید اضافه شد', product.title);
      setTimeout(() => (this.heroAdded = false), 1800);
    });
  }

  private loadProducts() {
    const sub$ = this.shopService.getProducts().subscribe({
      next: (res) => {
        this.featured = (res?.result || []).slice(0, 8);
        this.syncHeroProduct();
        this.studioProduct = this.featured[0] || null;
        this.studioIndex = 0;
        this.loading = false;
      },
      error: () => (this.loading = false)
    });
    this.subs.add(sub$);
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
          if (this.heroIndex >= items.length) this.heroIndex = 0;
          this.syncHeroProduct();
          this.restartHeroTimer();
        }
      },
      error: () => {}
    });
    this.subs.add(sub$);
  }
}
