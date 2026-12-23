import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  faDigits,
  LensCatalogApiModel,
  LensCatalogApiService,
  LensCatalogFilters,
  lensSwatchGradient
} from '../../shared/lens-catalog/lens-catalog.service';

@Component({
  selector: 'app-lens-catalog',
  standalone: true,
  imports: [CommonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.Default,
  templateUrl: './lens-catalog.component.html',
  styleUrls: ['./lens-catalog.component.scss']
})
export class LensCatalogComponent implements OnInit, OnDestroy {
  readonly faDigits = faDigits;
  readonly swatchGradient = lensSwatchGradient;

  loading = true;
  error = '';
  items: LensCatalogApiModel[] = [];
  filters: LensCatalogFilters = { brands: [], categories: [], colorFamilies: [] };
  total = 0;
  count = 0;

  brand = '';
  category = '';
  colorFamily = '';
  search = '';

  readonly skeletons = [1, 2, 3, 4, 5, 6, 7, 8];

  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private requestSeq = 0;

  constructor(
    private readonly api: LensCatalogApiService,
    private readonly route: ActivatedRoute,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParamMap;
    this.brand = (qp.get('brand') || '').trim();
    this.category = (qp.get('category') || '').trim();
    this.colorFamily = (qp.get('colorFamily') || '').trim();
    this.search = (qp.get('search') || '').trim();
    this.load();
  }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.requestSeq++;
  }

  get hasActiveFilters(): boolean {
    return !!(this.brand || this.category || this.colorFamily || this.search.trim());
  }

  get resultLabel(): string {
    if (this.loading) return 'در حال دریافت مدل‌ها…';
    if (!this.hasActiveFilters) return `${faDigits(this.total)} مدل لنز رنگی`;
    return `${faDigits(this.count)} از ${faDigits(this.total)} مدل`;
  }

  get activeSummary(): string {
    const parts: string[] = [];
    const brand = this.filters.brands.find((b) => b.slug === this.brand);
    if (brand) parts.push(`برند: ${brand.name}`);
    const category = this.filters.categories.find((c) => c.slug === this.category);
    if (category) parts.push(`دسته‌بندی: ${category.name}`);
    if (this.colorFamily) parts.push(`خانوادهٔ رنگ: ${this.colorFamily}`);
    if (this.search.trim()) parts.push(`جستجو: «${this.search.trim()}»`);
    return parts.join(' · ');
  }

  selectBrand(slug: string): void {
    if (this.brand === slug) return;
    this.brand = slug;
    this.onFilterChanged();
  }

  selectCategory(slug: string): void {
    if (this.category === slug) return;
    this.category = slug;
    this.onFilterChanged();
  }

  selectColorFamily(name: string): void {
    if (this.colorFamily === name) return;
    this.colorFamily = name;
    this.onFilterChanged();
  }

  onSearchInput(ev: Event): void {
    this.search = (ev.target as HTMLInputElement).value || '';
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.searchTimer = null;
      this.syncUrl();
      this.load();
    }, 300);
  }

  submitSearch(ev: Event): void {
    ev.preventDefault();
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    this.syncUrl();
    this.load();
  }

  clearFilters(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    this.brand = '';
    this.category = '';
    this.colorFamily = '';
    this.search = '';
    this.syncUrl();
    this.load();
  }

  retry(): void {
    this.load();
  }

  private onFilterChanged(): void {
    this.syncUrl();
    this.load();
  }

  private syncUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        brand: this.brand || null,
        category: this.category || null,
        colorFamily: this.colorFamily || null,
        search: this.search.trim() || null
      },
      replaceUrl: true
    });
  }

  load(): void {
    const seq = ++this.requestSeq;
    this.loading = true;
    this.error = '';
    this.api
      .getModels({
        brand: this.brand || undefined,
        category: this.category || undefined,
        colorFamily: this.colorFamily || undefined,
        search: this.search.trim() || undefined
      })
      .subscribe({
        next: (res) => {
          if (seq !== this.requestSeq) return;
          this.items = res?.items ?? [];
          this.filters = res?.filters ?? { brands: [], categories: [], colorFamilies: [] };
          this.count = res?.count ?? this.items.length;
          this.total = res?.total ?? this.items.length;
          this.loading = false;
        },
        error: () => {
          if (seq !== this.requestSeq) return;
          this.loading = false;
          this.items = [];
          this.error = 'دریافت کاتالوگ لنزهای رنگی ناموفق بود. اتصال خود را بررسی کنید و دوباره تلاش کنید.';
        }
      });
  }

  textureOf(item: LensCatalogApiModel): string {
    return this.api.resolveAssetUrl(item.textureUrl || item.imageUrl);
  }

  coverOf(item: LensCatalogApiModel): string {
    return this.api.resolveAssetUrl(item.imageUrl);
  }

  coverCode(item: LensCatalogApiModel): string {
    return (item.modelCode || item.slug || '').toUpperCase();
  }

  diaLabel(item: LensCatalogApiModel): string {
    return item.diameterMm != null ? `${faDigits(String(item.diameterMm))} mm` : '—';
  }

  bcLabel(item: LensCatalogApiModel): string {
    return item.baseCurveMm != null ? `${faDigits(String(item.baseCurveMm))}` : '—';
  }

  tonesLabel(item: LensCatalogApiModel): string {
    return item.tones ? item.tones.toUpperCase() : '—';
  }

  trackById(_: number, item: LensCatalogApiModel): number {
    return item.id;
  }
}
