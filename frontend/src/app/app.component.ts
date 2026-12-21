import { AccountService } from './account/account.service';
import { IUser } from './shared/models/user';
import { environment } from 'src/environments/environment';
import { BasketService } from './basket/basket.service';
import { SiteSettingsService } from './core/site-settings.service';
import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';

@Component({ changeDetection: ChangeDetectionStrategy.Default, standalone: false,
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('scrollBar') scrollBar?: ElementRef<HTMLElement>;
  title = 'EduStoreClient';
  isHome = true;
  isAdmin = false;
  private routerSub: Subscription;
  private routerStartSub: Subscription;
  private navTrigger = 'imperative';
  private scrollRaf = 0;
  private cleanups: Array<() => void> = [];

  constructor(
    private basketService: BasketService,
    private accountService: AccountService,
    private siteSettings: SiteSettingsService,
    private router: Router,
    private zone: NgZone
  ) {}

  ngOnInit(): void {
    this.getBasket();
    this.getCurrentUser();
    this.siteSettings.load();
    this.syncRoute(this.router.url);
    this.routerStartSub = this.router.events
      .pipe(filter((e) => e instanceof NavigationStart))
      .subscribe((e) => {
        this.navTrigger = (e as NavigationStart).navigationTrigger || 'imperative';
      });
    this.routerSub = this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((e) => {
      const url = (e as NavigationEnd).urlAfterRedirects || this.router.url;
      this.syncRoute(url);
      // New navigations start at the top (or at the anchor section); browser back/forward keeps restored position.
      if (this.navTrigger !== 'popstate') {
        this.scrollAfterNavigation(url);
      }
    });
  }

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      const onScroll = () => this.scheduleProgress();
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll, { passive: true });
      this.cleanups.push(() => window.removeEventListener('scroll', onScroll));
      this.cleanups.push(() => window.removeEventListener('resize', onScroll));
      this.updateProgress();
    });
  }

  ngOnDestroy(): void {
    this.routerSub?.unsubscribe();
    this.routerStartSub?.unsubscribe();
    if (this.scrollRaf) cancelAnimationFrame(this.scrollRaf);
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
  }

  private scrollAfterNavigation(url: string): void {
    const hashIndex = (url || '').indexOf('#');
    if (hashIndex < 0) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      return;
    }
    const fragment = decodeURIComponent(url.slice(hashIndex + 1));
    if (!fragment) return;

    let attempts = 0;
    let expectedY = -1;
    const offset = () => (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--nav-h'), 10) || 104) + 8;
    const scrollToFragment = (correctAfterLayout = false) => {
      const el = document.getElementById(fragment);
      if (!el) {
        // Lazy-loaded route content may not be in the DOM yet; retry briefly.
        if (!correctAfterLayout && attempts++ < 15) setTimeout(() => scrollToFragment(), 80);
        return;
      }
      // On the delayed pass, only correct layout shifts if the visitor has not scrolled away manually.
      if (correctAfterLayout && Math.abs(window.scrollY - expectedY) > 24) return;
      const top = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - offset()));
      // 'instant' overrides the global CSS `scroll-behavior: smooth`, which can drop programmatic scrolls.
      window.scrollTo({ top, left: 0, behavior: 'instant' });
      expectedY = top;
    };
    setTimeout(() => scrollToFragment(), 60);
    // content/images above the anchor can still change page height shortly after render
    setTimeout(() => scrollToFragment(true), 750);
  }

  private scheduleProgress(): void {
    if (this.scrollRaf) return;
    this.scrollRaf = requestAnimationFrame(() => {
      this.scrollRaf = 0;
      this.updateProgress();
    });
  }

  private updateProgress(): void {
    const bar = this.scrollBar?.nativeElement;
    if (!bar) return;
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? Math.max(0, Math.min(1, window.scrollY / max)) : 0;
    bar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
  }

  private syncRoute(url: string): void {
    const path = (url || '/').split('?')[0].split('#')[0];
    this.isHome = path === '/' || path === '';
    this.isAdmin = path === '/admin' || path.startsWith('/admin/');
  }

  private getCurrentUser() {
    const user = <IUser>JSON.parse(localStorage.getItem(environment.keySaveUser));
    if (user) {
      this.accountService.setCurrentUser(user);
    }
  }

  private getBasket() {
    const basketId = localStorage.getItem(environment.keyLocalStorageBasket);
    if (basketId) {
      this.basketService.getBasket(basketId).subscribe();
    }
  }
}
