import { ChangeDetectorRef, Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';
import { AccountService } from '../account/account.service';

@Component({
  standalone: false,
  selector: 'app-admin',
  templateUrl: './admin.component.html',
  styleUrls: ['./admin.component.scss']
})
export class AdminComponent implements OnInit, OnDestroy {
  quickOpen = false;
  productsOpen = true;
  mobileNavOpen = false;
  url = '';
  private sub?: Subscription;

  constructor(
    public accountService: AccountService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.url = this.router.url;
    this.productsOpen = this.isProductsSection(this.url);
    this.sub = this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((e) => {
      this.url = (e as NavigationEnd).urlAfterRedirects || this.router.url;
      this.quickOpen = false;
      this.mobileNavOpen = false;
      if (this.isProductsSection(this.url)) this.productsOpen = true;
      this.cdr.detectChanges();
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  get inProducts(): boolean {
    return this.isProductsSection(this.url);
  }

  private isProductsSection(url: string): boolean {
    const path = (url || '').split('?')[0];
    return path.startsWith('/admin/products') || path.startsWith('/admin/brands') || path.startsWith('/admin/types');
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.quickOpen) return;
    const target = event.target as HTMLElement | null;
    if (target && target.closest('.adm-quick')) return;
    this.quickOpen = false;
    this.cdr.detectChanges();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.quickOpen || this.mobileNavOpen) {
      this.quickOpen = false;
      this.mobileNavOpen = false;
      this.cdr.detectChanges();
    }
  }

  toggleProducts(): void {
    this.productsOpen = !this.productsOpen;
  }

  toggleMobileNav(): void {
    this.mobileNavOpen = !this.mobileNavOpen;
  }

  closeMobileNav(): void {
    this.mobileNavOpen = false;
  }

  toggleQuick(): void {
    this.quickOpen = !this.quickOpen;
  }

  logout(): void {
    this.accountService.logout();
  }
}
