import { ShopParams } from './../../shared/models/shopParams';
import { ShopService } from './../shop.service';
import { ChangeDetectionStrategy, Component, EventEmitter, OnInit, Output } from '@angular/core';
import { IBrand } from 'src/app/shared/models/brand';
import { IType } from 'src/app/shared/models/type';

@Component({
  changeDetection: ChangeDetectionStrategy.Default,
  standalone: false,
  selector: 'app-shop-filters',
  templateUrl: './shop-filters.component.html',
  styleUrls: ['./shop-filters.component.scss']
})
export class ShopFiltersComponent implements OnInit {
  @Output() updateParams = new EventEmitter<boolean>();
  public brands: IBrand[] = [];
  public types: IType[] = [];
  sortOptions = [
    { key: 1, title: 'جدیدترین' },
    { key: 2, title: 'پرفروش‌ترین' },
    { key: 3, title: 'محبوب‌ترین' }
  ];
  sortTypeOptions = [
    { key: 1, title: 'زیاد به کم' },
    { key: 2, title: 'کم به زیاد' }
  ];
  public shopParams: ShopParams;
  selectedTypeId = 0;
  selectedBrandId = 0;
  activeSort = 1;
  activeSortType = 1;

  constructor(private shopService: ShopService) {}

  ngOnInit(): void {
    this.shopParams = this.shopService.getShopParams();
    this.selectedTypeId = this.shopParams.typeId || 0;
    this.selectedBrandId = this.shopParams.brandId || 0;
    this.activeSort = this.shopParams.sort || 1;
    this.activeSortType = this.shopParams.typeSort || 1;
    this.getBrands();
    this.getTypes();
  }

  selectType(typeId: number) {
    this.selectedTypeId = Number(typeId);
    this.shopParams.typeId = Number(typeId);
    this.apply();
  }

  selectBrand(brandId: number) {
    this.selectedBrandId = Number(brandId);
    this.shopParams.brandId = Number(brandId);
    this.apply();
  }

  onChangeSort(sort: any) {
    this.activeSort = Number(sort);
    this.shopParams.sort = Number(sort);
    this.apply();
  }

  onChangeSortType(sortType: any) {
    this.activeSortType = Number(sortType);
    this.shopParams.typeSort = Number(sortType);
    this.apply();
  }

  resetAll() {
    const fresh = new ShopParams();
    this.shopParams.brandId = fresh.brandId;
    this.shopParams.typeId = fresh.typeId;
    this.shopParams.sort = fresh.sort;
    this.shopParams.typeSort = fresh.typeSort;
    this.shopParams.search = '';
    this.selectedTypeId = 0;
    this.selectedBrandId = 0;
    this.activeSort = 1;
    this.activeSortType = 1;
    this.apply();
  }

  private apply() {
    this.shopParams.pageIndex = 1;
    this.shopService.updateShopParams(this.shopParams);
    this.updateParams.emit(true);
  }

  private getTypes() {
    this.shopService.getTypes(false).subscribe((res) => {
      this.types = res || [];
    });
  }

  private getBrands() {
    this.shopService.getBrands(false).subscribe((res) => {
      this.brands = res || [];
    });
  }
}
