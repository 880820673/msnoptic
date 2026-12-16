import { AccountService } from './account/account.service';
import { IUser } from './shared/models/user';
import { environment } from 'src/environments/environment';
import { BasketService } from './basket/basket.service';
import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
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
  private routerSub: Subscription;
  private scrollRaf = 0;
  private cleanups: Array<() => void> = [];

  constructor(
    private basketService: BasketService,
    private accountService: AccountService,
    private router: Router,
    private zone: NgZone
  ) {}

  ngOnInit(): void {
    this.getBasket();
    this.getCurrentUser();
    this.syncRoute(this.router.url);
    this.routerSub = this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((e) => {
      this.syncRoute((e as NavigationEnd).urlAfterRedirects || this.router.url);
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
    if (this.scrollRaf) cancelAnimationFrame(this.scrollRaf);
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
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
