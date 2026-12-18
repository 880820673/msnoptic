import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { animate, style, transition, trigger } from '@angular/animations';
import { Subscription } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { ShopService } from '../shop/shop.service';
import { BasketService } from '../basket/basket.service';
import { IProduct } from '../shared/models/product';
import { IBrand } from '../shared/models/brand';
import { IType } from '../shared/models/type';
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
export class HomeComponent implements OnInit, OnDestroy {
  private subs = new Subscription();
  private heroTimer: ReturnType<typeof setInterval> | null = null;
  readonly heroMs = 6000;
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
  loading = true;

  heroSlides: { image: string; en: string; alt: string; pos: string }[] = [
    { image: 'cat-special.png', en: 'The Statement Edit', alt: 'مدل با عینک آفتابی بزرگ از کالکشن عینک مهندس', pos: '54% 32%' },
    { image: 'hero-amber.jpg', en: 'Golden Hour', alt: 'مدل با عینک آفتابی کهربایی در نور طلایی غروب', pos: '46% 22%' },
    { image: 'cat-nature.png', en: 'The Aviator Edit', alt: 'مدل با فریم خلبانی از کالکشن عینک مهندس', pos: '46% 21%' },
    { image: 'hero-man.jpg', en: 'The Tailor Edit', alt: 'آقای با عینک طبی طلایی از کالکشن عینک مهندس', pos: '46% 14%' }
  ];

  lenses = [
    { icon: 'fa-glasses', title: 'عدسی طبی نسخه‌دار', desc: 'نصب دقیق عدسی مطابق نسخهٔ چشم‌پزشک، از ساده تا چندکانونی.' },
    { icon: 'fa-shield-halved', title: 'فیلتر نور آبی', desc: 'کاهش خستگی چشم در ساعت‌های طولانی کار با نمایشگر.' },
    { icon: 'fa-sun', title: 'عدسی فتوسماتیک', desc: 'شفاف در فضای بسته، آفتابی در بیرون؛ همیشه همراه تو.' },
    { icon: 'fa-screwdriver-wrench', title: 'تنظیم و تعمیر فریم', desc: 'تنظیم پیچ و پل، تعویض لاستیک و پولیش حرفه‌ای فریم.' }
  ];

  lookbook = [
    {
      image: 'lookbook-detail.jpg',
      tag: 'Still Life',
      title: 'جزئیات دست‌ساز',
      desc: 'استات و پیچ‌های دقیق، روی سنگ تراورتن',
      alt: 'عینک اپتیکال روی سنگ تراورتن در نور طبیعی'
    },
    {
      image: 'lookbook-laptop.jpg',
      tag: 'Screen Days',
      title: 'روزهای نمایشگر',
      desc: 'با عدسی فیلتر نور آبی، راحت‌تر کار کن',
      alt: 'خانم با عینک شفاف در استودیوی روشن کنار گیاهان آپارتمانی'
    },
    {
      image: 'lookbook-man.jpg',
      tag: 'Slow Morning',
      title: 'صبح‌های آرام',
      desc: 'فریم سبک برای مطالعه و روزمرگی',
      alt: 'آقای با عینک طبی در حال مطالعه در کافه'
    }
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

  stats = [
    { value: 9, suffix: '', label: 'برند اورجینال' },
    { value: 24, suffix: '', label: 'ماه ضمانت اصالت' },
    { value: 7, suffix: '', label: 'روز مهلت بازگشت' },
    { value: 20, suffix: '٪', label: 'تخفیف اولین خرید' }
  ];

  aboutPoints = [
    'فریم‌های اورجینال با کد محصول و کارت ضمانت ۲۴ ماهه',
    'امکان نصب عدسی طبی نسخه‌دار، آفتابی و فیلتر نور آبی',
    'تست فریم مجازی روی چهره قبل از خرید',
    'بسته‌بندی هدیه‌ای همراه با کیف و دستمال مخصوص'
  ];

  constructor(private shopService: ShopService, private basketService: BasketService, private toast: ToastrService) {}

  ngOnInit(): void {
    this.loadProducts();
    this.loadTypes();
    this.loadBrands();
    this.restartHeroTimer();
  }

  ngOnDestroy(): void {
    this.stopHeroTimer();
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

  selectHero(index: number) {
    const list = this.featured.slice(0, 4);
    if (!list[index]) return;
    this.heroIndex = index;
    this.heroProduct = list[index];
    this.heroAdded = false;
    this.restartHeroTimer();
  }

  private restartHeroTimer(): void {
    this.stopHeroTimer();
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
    const count = Math.min(4, this.featured.length);
    if (count < 2 || document.hidden) return;
    const next = (this.heroIndex + 1) % count;
    this.heroIndex = next;
    this.heroProduct = this.featured[next];
    this.heroAdded = false;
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
        this.heroProduct = this.featured[0] || null;
        this.heroIndex = 0;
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
        if (res?.length) this.brands = res;
      },
      error: () => {}
    });
    this.subs.add(sub$);
  }
}
