import { ShopParams } from './../../shared/models/shopParams';
import { ShopService } from './../shop.service';
import { ChangeDetectionStrategy, Component, EventEmitter, OnInit, Output } from '@angular/core';
import { IBrand } from 'src/app/shared/models/brand';
import { IType } from 'src/app/shared/models/type';

export type FilterKey = 'type' | 'brand' | 'sort' | 'search' | 'price';

export interface FilterChip {
  key: FilterKey;
  label: string;
  value: string;
}

type FilterGroup = 'type' | 'brand' | 'sort' | 'price';

@Component({
  changeDetection: ChangeDetectionStrategy.Default,
  standalone: false,
  selector: 'app-shop-filters',
  templateUrl: './shop-filters.component.html',
  styleUrls: ['./shop-filters.component.scss']
})
export class ShopFiltersComponent implements OnInit {
  @Output() updateParams = new EventEmitter<boolean>();
  @Output() filterState = new EventEmitter<FilterChip[]>();

  public brands: IBrand[] = [];
  public types: IType[] = [];

  sortChoices = [
    { key: 'best', title: 'پرفروش‌ترین', sort: 2, typeSort: 1 },
    { key: 'new', title: 'جدیدترین', sort: 1, typeSort: 1 },
    { key: 'expensive', title: 'گران‌ترین', sort: 3, typeSort: 1 },
    { key: 'cheap', title: 'ارزان‌ترین', sort: 3, typeSort: 2 }
  ];

  public shopParams: ShopParams;
  selectedTypeId = 0;
  selectedBrandId = 0;
  activeSort = 1;
  activeSortType = 1;

  sections: Record<FilterGroup, boolean> = { sort: true, price: true, type: true, brand: true };
  brandQuery = '';

  // price range filter
  priceReady = false;
  priceBounds = { min: 0, max: 0 };
  priceMin = 0;
  priceMax = 0;
  priceFromText = '';
  priceToText = '';
  priceStep = 50000;

  private readonly faDigits = '۰۱۲۳۴۵۶۷۸۹';
  private readonly arDigits = '٠١٢٣٤٥٦٧٨٩';

  constructor(private shopService: ShopService) {}

  ngOnInit(): void {
    this.shopParams = this.shopService.getShopParams();
    this.syncFromParams();
    this.getBrands();
    this.getTypes();
    this.getPriceRange();
    this.emitState();
  }

  get filteredBrands(): IBrand[] {
    const q = this.brandQuery.trim().toLowerCase();
    if (!q) return this.brands;
    return this.brands.filter((b) => (b.title || '').toLowerCase().includes(q));
  }

  get activeSortKey(): string {
    const match = this.sortChoices.find((c) => c.sort === this.activeSort && c.typeSort === this.activeSortType);
    return match ? match.key : 'new';
  }

  get priceActive(): boolean {
    return (
      this.priceReady &&
      (this.priceMin > this.priceBounds.min || this.priceMax < this.priceBounds.max)
    );
  }

  get priceLowPct(): number {
    const span = this.priceBounds.max - this.priceBounds.min;
    if (span <= 0) return 0;
    return ((this.priceMin - this.priceBounds.min) / span) * 100;
  }

  get priceHighPct(): number {
    const span = this.priceBounds.max - this.priceBounds.min;
    if (span <= 0) return 100;
    return ((this.priceMax - this.priceBounds.min) / span) * 100;
  }

  get hasSelection(): boolean {
    return this.selectedTypeId > 0 || this.selectedBrandId > 0 || this.priceActive;
  }

  toggleSection(key: FilterGroup): void {
    this.sections[key] = !this.sections[key];
  }

  selectType(typeId: number): void {
    this.selectedTypeId = Number(typeId);
    this.shopParams.typeId = Number(typeId);
    this.apply();
  }

  selectBrand(brandId: number): void {
    this.selectedBrandId = Number(brandId);
    this.shopParams.brandId = Number(brandId);
    this.apply();
  }

  selectSort(choice: { sort: number; typeSort: number }): void {
    this.activeSort = Number(choice.sort);
    this.activeSortType = Number(choice.typeSort);
    this.shopParams.sort = this.activeSort;
    this.shopParams.typeSort = this.activeSortType;
    this.apply();
  }

  onChangeSort(sort: any): void {
    this.activeSort = Number(sort);
    this.shopParams.sort = Number(sort);
    this.apply();
  }

  onChangeSortType(sortType: any): void {
    this.activeSortType = Number(sortType);
    this.shopParams.typeSort = Number(sortType);
    this.apply();
  }

  // ---- price range handlers ----
  formatPrice(value: number): string {
    const num = Math.round(Number(value) || 0);
    return num.toLocaleString('fa-IR');
  }

  onPriceFromInput(event: Event): void {
    this.priceFromText = (event.target as HTMLInputElement).value;
  }

  onPriceToInput(event: Event): void {
    this.priceToText = (event.target as HTMLInputElement).value;
  }

  onPriceFromBlur(): void {
    if (!this.priceReady) return;
    const { min, max } = this.priceBounds;
    let from = this.parsePriceText(this.priceFromText, min);
    from = Math.min(Math.max(from, min), max);
    if (from > this.priceMax) this.priceMax = from;
    this.commitPrice(from, this.priceMax);
  }

  onPriceToBlur(): void {
    if (!this.priceReady) return;
    const { min, max } = this.priceBounds;
    let to = this.parsePriceText(this.priceToText, max);
    to = Math.min(Math.max(to, min), max);
    if (to < this.priceMin) this.priceMin = to;
    this.commitPrice(this.priceMin, to);
  }

  onPriceMinSlide(value: any): void {
    if (!this.priceReady) return;
    const { min, max } = this.priceBounds;
    let v = Number(value);
    if (isNaN(v)) return;
    v = Math.min(Math.max(v, min), max);
    if (v > this.priceMax) v = this.priceMax;
    this.priceMin = v;
    this.priceFromText = this.formatPrice(v);
  }

  onPriceMaxSlide(value: any): void {
    if (!this.priceReady) return;
    const { min, max } = this.priceBounds;
    let v = Number(value);
    if (isNaN(v)) return;
    v = Math.min(Math.max(v, min), max);
    if (v < this.priceMin) v = this.priceMin;
    this.priceMax = v;
    this.priceToText = this.formatPrice(v);
  }

  onPriceSlideEnd(): void {
    if (!this.priceReady) return;
    this.commitPrice(this.priceMin, this.priceMax);
  }

  private commitPrice(from: number, to: number): void {
    this.priceMin = Math.round(from);
    this.priceMax = Math.round(to);
    this.priceFromText = this.formatPrice(this.priceMin);
    this.priceToText = this.formatPrice(this.priceMax);
    const active = this.priceMin > this.priceBounds.min || this.priceMax < this.priceBounds.max;
    this.shopParams.minPrice = active ? this.priceMin : null;
    this.shopParams.maxPrice = active ? this.priceMax : null;
    this.apply();
  }

  private parsePriceText(text: string, fallback: number): number {
    const digits = this.toEnglishDigits(text);
    if (!digits) return fallback;
    return Number(digits);
  }

  private toEnglishDigits(value: string): string {
    return (value || '')
      .replace(/[۰-۹]/g, (d) => String(this.faDigits.indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String(this.arDigits.indexOf(d)))
      .replace(/[^\d]/g, '');
  }

  private syncPriceFromParams(): void {
    if (!this.priceReady) return;
    const { min, max } = this.priceBounds;
    const pMin = Number(this.shopParams?.minPrice);
    const pMax = Number(this.shopParams?.maxPrice);
    const from = pMin > 0 ? Math.min(Math.max(pMin, min), max) : min;
    const to = pMax > 0 ? Math.min(Math.max(pMax, min), max) : max;
    this.priceMin = Math.min(from, to);
    this.priceMax = Math.max(from, to);
    this.priceFromText = this.formatPrice(this.priceMin);
    this.priceToText = this.formatPrice(this.priceMax);
  }

  removeFilter(key: FilterKey): void {
    if (key === 'type') {
      this.selectedTypeId = 0;
      this.shopParams.typeId = 0;
    } else if (key === 'brand') {
      this.selectedBrandId = 0;
      this.shopParams.brandId = 0;
    } else if (key === 'search') {
      this.shopParams.search = '';
    } else if (key === 'sort') {
      this.activeSort = 1;
      this.activeSortType = 1;
      this.shopParams.sort = 1;
      this.shopParams.typeSort = 1;
    } else if (key === 'price') {
      this.shopParams.minPrice = null;
      this.shopParams.maxPrice = null;
      this.syncPriceFromParams();
    }
    this.apply();
  }

  resetAll(): void {
    const fresh = new ShopParams();
    this.shopParams.brandId = fresh.brandId;
    this.shopParams.typeId = fresh.typeId;
    this.shopParams.minPrice = fresh.minPrice;
    this.shopParams.maxPrice = fresh.maxPrice;
    this.shopParams.sort = fresh.sort;
    this.shopParams.typeSort = fresh.typeSort;
    this.shopParams.search = '';
    this.selectedTypeId = 0;
    this.selectedBrandId = 0;
    this.activeSort = 1;
    this.activeSortType = 1;
    this.brandQuery = '';
    this.syncPriceFromParams();
    this.apply();
  }

  refreshState(): void {
    this.shopParams = this.shopService.getShopParams();
    this.syncFromParams();
    this.emitState();
  }

  private syncFromParams(): void {
    this.selectedTypeId = Number(this.shopParams?.typeId) || 0;
    this.selectedBrandId = Number(this.shopParams?.brandId) || 0;
    this.activeSort = Number(this.shopParams?.sort) || 1;
    this.activeSortType = Number(this.shopParams?.typeSort) || 1;
    this.syncPriceFromParams();
  }

  private buildChips(): FilterChip[] {
    const chips: FilterChip[] = [];
    const search = (this.shopParams?.search || '').trim();
    if (search) chips.push({ key: 'search', label: 'جستجو', value: search });
    if (this.selectedTypeId > 0) {
      const type = this.types.find((t) => t.id === this.selectedTypeId);
      if (type) chips.push({ key: 'type', label: 'دسته‌بندی', value: type.title });
    }
    if (this.selectedBrandId > 0) {
      const brand = this.brands.find((b) => b.id === this.selectedBrandId);
      if (brand) chips.push({ key: 'brand', label: 'برند', value: brand.title });
    }
    if (this.priceActive) {
      chips.push({
        key: 'price',
        label: 'محدوده قیمت',
        value: `${this.formatPrice(this.priceMin)} تا ${this.formatPrice(this.priceMax)} تومان`
      });
    }
    if (this.activeSortKey !== 'new') {
      const sort = this.sortChoices.find((c) => c.key === this.activeSortKey);
      if (sort) chips.push({ key: 'sort', label: 'مرتب‌سازی', value: sort.title });
    }
    return chips;
  }

  private emitState(): void {
    this.filterState.emit(this.buildChips());
  }

  private apply(): void {
    this.shopParams.pageIndex = 1;
    this.shopService.updateShopParams(this.shopParams);
    this.emitState();
    this.updateParams.emit(true);
  }

  private getTypes(): void {
    this.shopService.getTypes(false).subscribe((res) => {
      this.types = res || [];
      this.emitState();
    });
  }

  private getBrands(): void {
    this.shopService.getBrands(false).subscribe((res) => {
      this.brands = res || [];
      this.emitState();
    });
  }

  private getPriceRange(): void {
    this.shopService.getPriceRange().subscribe({
      next: (res) => {
        const min = Number(res?.minPrice) || 0;
        const max = Number(res?.maxPrice) || 0;
        if (max <= min) {
          this.priceReady = false;
          return;
        }
        this.priceBounds = { min, max };
        this.priceStep = this.computePriceStep(max - min);
        this.priceReady = true;
        this.syncPriceFromParams();
        this.emitState();
      },
      error: () => {
        this.priceReady = false;
      }
    });
  }

  private computePriceStep(span: number): number {
    if (span <= 0) return 1;
    const nice = [1000, 2000, 5000, 10000, 20000, 25000, 50000, 100000, 200000, 250000, 500000, 1000000];
    const maxStep = span / 20;
    let best = 0;
    for (const s of nice) {
      if (s <= maxStep && span % s === 0) best = s;
    }
    return best || Math.max(1, Math.round(span / 100));
  }
}
