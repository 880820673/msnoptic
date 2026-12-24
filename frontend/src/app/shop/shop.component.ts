import { IProduct } from './../shared/models/product';
import { IPagination } from './../shared/models/pagination';
import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Subscription } from 'rxjs';
import { ShopService } from './shop.service';
import { HostListener } from '@angular/core';
import { ShopParams } from '../shared/models/shopParams';
import { ActivatedRoute } from '@angular/router';
import { FilterChip, FilterKey, ShopFiltersComponent } from './shop-filters/shop-filters.component';

@Component({
  changeDetection: ChangeDetectionStrategy.Default,
  standalone: false,
  selector: 'app-shop',
  templateUrl: './shop.component.html',
  styleUrls: ['./shop.component.scss']
})
export class ShopComponent implements OnInit, AfterViewInit, OnDestroy {
  private sub$ = new Subscription();
  public data: IPagination<IProduct>;
  shopParams: ShopParams;
  sidenavOpen = false;
  filtersOpen = false;
  loading = true;
  activeChips: FilterChip[] = [];
  @ViewChild('search', { static: false }) searchTerm: ElementRef;
  @ViewChild(ShopFiltersComponent, { static: false }) filters: ShopFiltersComponent;

  constructor(private shopService: ShopService, private route: ActivatedRoute) {
    const params = this.shopService.getShopParams();
    const typeId = Number(this.route.snapshot.queryParamMap.get('typeId'));
    const brandId = Number(this.route.snapshot.queryParamMap.get('brandId'));
    const search = (this.route.snapshot.queryParamMap.get('search') || '').trim();
    if (typeId > 0) params.typeId = typeId;
    if (brandId > 0) params.brandId = brandId;
    if (search) {
      params.search = search;
      params.pageIndex = 1;
    }
    this.shopService.updateShopParams(params);
  }

  updateParams(updated: boolean) {
    if (updated) {
      this.getProducts();
      if (window.innerWidth < 1024) this.filtersOpen = false;
    }
  }

  onFilterState(chips: FilterChip[]) {
    this.activeChips = chips;
  }

  removeChip(key: FilterKey) {
    if (key === 'search' && this.searchTerm) this.searchTerm.nativeElement.value = '';
    this.filters?.removeFilter(key);
  }

  ngOnDestroy(): void {
    this.sub$.unsubscribe();
  }

  ngOnInit(): void {
    this.onWindowResize();
    this.shopParams = this.shopService.getShopParams();
    this.sub$.add(
      this.route.queryParamMap.subscribe((qm) => {
        const term = (qm.get('search') || '').trim();
        if (term && term !== this.shopParams.search) {
          this.shopParams.search = term;
          this.shopParams.pageIndex = 1;
          this.shopService.updateShopParams(this.shopParams);
          if (this.searchTerm) this.searchTerm.nativeElement.value = term;
          this.filters?.refreshState();
          this.getProducts();
        }
      })
    );
    this.getProducts();
  }

  ngAfterViewInit(): void {
    const term = this.shopService.getShopParams().search;
    if (this.searchTerm && term) this.searchTerm.nativeElement.value = term;
  }

  onPageChange(data: any) {
    this.shopParams.pageIndex = data.page;
    this.shopService.updateShopParams(this.shopParams);
    this.getProducts();
  }

  onReset() {
    this.shopParams = new ShopParams();
    this.shopService.updateShopParams(this.shopParams);
    if (this.searchTerm) this.searchTerm.nativeElement.value = '';
    this.filters?.refreshState();
    this.getProducts();
  }

  onSearch() {
    this.shopParams.search = this.searchTerm?.nativeElement?.value;
    this.shopParams.pageIndex = 1;
    this.shopService.updateShopParams(this.shopParams);
    this.filters?.refreshState();
    this.getProducts();
  }

  trackById(index: number, item: IProduct) {
    return item.id;
  }

  @HostListener('window:resize')
  public onWindowResize() {
    this.sidenavOpen = window.innerWidth >= 960;
  }

  private getProducts() {
    this.loading = true;
    const sub$ = this.shopService.getProducts().subscribe({
      next: (res) => {
        this.data = res;
        this.loading = false;
      },
      error: () => (this.loading = false)
    });
    this.sub$.add(sub$);
  }
}
