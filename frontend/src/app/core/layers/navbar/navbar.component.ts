import { AccountService } from './../../../account/account.service';
import { BasketService } from './../../../basket/basket.service';
import { ChangeDetectionStrategy, Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Observable, Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';
import { IBasket } from 'src/app/shared/models/basket';
import { IUser } from 'src/app/shared/models/user';
import { ISiteSettings, SiteSettingsService } from '../../site-settings.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Default,
  standalone: false,
  selector: 'app-navbar',
  templateUrl: './navbar.component.html',
  styleUrls: ['./navbar.component.scss']
})
export class NavbarComponent implements OnInit, OnDestroy {
  basket$: Observable<IBasket>;
  currentUser$: Observable<IUser>;
  settings$: Observable<ISiteSettings>;
  scrolled = false;
  menuOpen = false;
  searchOpen = false;
  isHome = false;

  @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;

  private routerSub: Subscription;

  constructor(
    private basketService: BasketService,
    private accountService: AccountService,
    private siteSettings: SiteSettingsService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.basket$ = this.basketService.basketItems$;
    this.currentUser$ = this.accountService.currentUser$;
    this.settings$ = this.siteSettings.settings$;
    this.siteSettings.load();
    this.scrolled = window.scrollY > 40;
    this.syncRoute(this.router.url);
    this.routerSub = this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((e) => {
      this.syncRoute((e as NavigationEnd).urlAfterRedirects || this.router.url);
      this.menuOpen = false;
      this.searchOpen = false;
    });
  }

  ngOnDestroy(): void {
    this.routerSub?.unsubscribe();
  }

  private syncRoute(url: string): void {
    const path = (url || '/').split('?')[0].split('#')[0];
    this.isHome = path === '/' || path === '';
  }

  @HostListener('window:scroll')
  onWindowScroll() {
    this.scrolled = window.scrollY > 40;
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    if (this.searchOpen) this.closeSearch();
    else if (this.menuOpen) this.closeMenu();
  }

  toggleMenu() {
    this.searchOpen = false;
    this.menuOpen = !this.menuOpen;
  }

  closeMenu() {
    this.menuOpen = false;
  }

  openSearch() {
    this.menuOpen = false;
    this.searchOpen = true;
    setTimeout(() => this.searchInput?.nativeElement?.focus(), 30);
  }

  closeSearch() {
    this.searchOpen = false;
  }

  submitSearch(event: Event) {
    event.preventDefault();
    const term = (this.searchInput?.nativeElement?.value || '').trim();
    this.searchOpen = false;
    void this.router.navigate(['/shop'], { queryParams: term ? { search: term } : {} });
  }

  logout() {
    this.closeMenu();
    this.accountService.logout();
  }
}
