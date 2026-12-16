import {
  AfterViewInit,
  Directive,
  ElementRef,
  Input,
  NgZone,
  OnDestroy,
  OnInit,
  Renderer2
} from '@angular/core';

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function toFaDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => FA_DIGITS[+d]);
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Scroll-reveal: adds `.rv` + variant class, then `.is-in` when the host enters the viewport.
 * Variants: up | down | right | left | zoom | fade | mask | mask-x | line
 */
@Directive({ selector: '[appReveal]', standalone: false })
export class RevealDirective implements OnInit, AfterViewInit, OnDestroy {
  @Input('appReveal') variant: string = 'up';
  @Input() appRevealDelay: number | string = 0;

  private observer?: IntersectionObserver;
  private raf = 0;
  private revealed = false;
  private boxChecked = false;
  private unlisten: Array<() => void> = [];

  constructor(private el: ElementRef<HTMLElement>, private renderer: Renderer2, private zone: NgZone) {}

  ngOnInit(): void {
    const host = this.el.nativeElement;
    const variant = (this.variant || 'up').trim() || 'up';
    this.renderer.addClass(host, 'rv');
    this.renderer.addClass(host, 'rv-' + variant);
    const delay = Number(this.appRevealDelay) || 0;
    if (delay > 0) host.style.setProperty('--rv-delay', delay + 'ms');
  }

  ngAfterViewInit(): void {
    const host = this.el.nativeElement;
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      host.classList.add('is-in');
      return;
    }
    const variant = (this.variant || 'up').trim() || 'up';
    // Clipped (mask) or zero-width (line) hosts report an empty box to IntersectionObserver in
    // Chromium, so they would never intersect. Watch their layout box on scroll instead.
    if (variant === 'mask' || variant === 'mask-x' || variant === 'line') {
      this.boxChecked = true;
      this.zone.runOutsideAngular(() => {
        const onScroll = () => this.schedule();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll, { passive: true });
        this.unlisten.push(() => window.removeEventListener('scroll', onScroll));
        this.unlisten.push(() => window.removeEventListener('resize', onScroll));
        requestAnimationFrame(() => requestAnimationFrame(() => this.checkBox(host)));
      });
      return;
    }
    this.observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            this.reveal(host);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -6% 0px' }
    );
    this.observer.observe(host);
  }

  private schedule(): void {
    if (this.revealed || this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.checkBox(this.el.nativeElement);
    });
  }

  private checkBox(host: HTMLElement): void {
    if (this.revealed) return;
    const rect = host.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    if (rect.width === 0 && rect.height === 0) return;
    if (rect.top < vh * 0.92 && rect.bottom > -40) {
      this.reveal(host);
    }
  }

  private reveal(host: HTMLElement): void {
    if (this.revealed) return;
    this.revealed = true;
    requestAnimationFrame(() => requestAnimationFrame(() => host.classList.add('is-in')));
    this.observer?.disconnect();
    this.unlisten.forEach((fn) => fn());
    this.unlisten = [];
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    if (this.raf) cancelAnimationFrame(this.raf);
    this.unlisten.forEach((fn) => fn());
    this.unlisten = [];
    void this.boxChecked;
  }
}

/**
 * Lightweight scroll parallax: writes `--py` (px) on the host so component CSS can
 * compose it inside its own transform. Disabled on touch devices / reduced motion.
 */
@Directive({ selector: '[appParallax]', standalone: false })
export class ParallaxDirective implements AfterViewInit, OnDestroy {
  @Input('appParallax') speed: number | string = 28;

  private raf = 0;
  private enabled = false;
  private unlisten: Array<() => void> = [];

  constructor(private el: ElementRef<HTMLElement>, private zone: NgZone) {}

  ngAfterViewInit(): void {
    const reduce = prefersReducedMotion();
    const coarse = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(hover: none), (max-width: 760px)').matches;
    if (reduce || coarse) return;

    this.enabled = true;
    this.zone.runOutsideAngular(() => {
      const onScroll = () => this.schedule();
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll, { passive: true });
      this.unlisten.push(() => window.removeEventListener('scroll', onScroll));
      this.unlisten.push(() => window.removeEventListener('resize', onScroll));
      this.schedule();
    });
  }

  private schedule(): void {
    if (!this.enabled || this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.update();
    });
  }

  private update(): void {
    const host = this.el.nativeElement;
    const parent = host.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    if (!vh) return;
    if (rect.bottom < -120 || rect.top > vh + 120) return;
    const progress = (rect.top + rect.height / 2 - vh / 2) / (vh / 2 + rect.height / 2);
    const clamped = Math.max(-1, Math.min(1, progress));
    const speed = Number(this.speed) || 28;
    host.style.setProperty('--py', (clamped * speed).toFixed(1) + 'px');
  }

  ngOnDestroy(): void {
    this.enabled = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.unlisten.forEach((fn) => fn());
    this.unlisten = [];
  }
}

/**
 * Animated counter with Persian digits, triggered once when scrolled into view.
 */
@Directive({ selector: '[appCountUp]', standalone: false })
export class CountUpDirective implements AfterViewInit, OnDestroy {
  @Input('appCountUp') value: number | string = 0;
  @Input() countSuffix = '';
  @Input() countDuration: number | string = 1700;

  private observer?: IntersectionObserver;
  private raf = 0;
  private done = false;

  constructor(private el: ElementRef<HTMLElement>) {}

  ngAfterViewInit(): void {
    const target = Number(this.value) || 0;
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      this.render(target);
      return;
    }
    this.render(0);
    this.observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            this.start(target);
            this.observer?.disconnect();
          }
        });
      },
      { threshold: 0.4 }
    );
    this.observer.observe(this.el.nativeElement);
  }

  private start(target: number): void {
    if (this.done) return;
    this.done = true;
    const duration = Number(this.countDuration) || 1700;
    const startAt = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - startAt) / duration);
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      this.render(Math.round(eased * target));
      if (t < 1) {
        this.raf = requestAnimationFrame(tick);
      } else {
        this.render(target);
      }
    };
    this.raf = requestAnimationFrame(tick);
  }

  private render(n: number): void {
    this.el.nativeElement.textContent = toFaDigits(n) + (this.countSuffix || '');
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    if (this.raf) cancelAnimationFrame(this.raf);
  }
}
