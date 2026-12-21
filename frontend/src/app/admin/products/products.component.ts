import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { environment } from 'src/environments/environment';
import {
  AdminProductBulkAction,
  AdminProductStatus,
  AdminService,
  IAdminProduct,
  IAdminProductCounts,
  IAdminTaxonomy
} from '../admin.service';

type SortKey = 'date' | 'title' | 'price' | 'stock';

@Component({
  standalone: false,
  selector: 'app-admin-products',
  templateUrl: './products.component.html',
  styleUrls: ['./products.component.scss']
})
export class ProductsComponent implements OnInit {
  products: IAdminProduct[] = [];
  counts: IAdminProductCounts = { all: 0, active: 0, inactive: 0, trash: 0 };
  total = 0;
  pageIndex = 1;
  pageSize = 20;
  status: AdminProductStatus = 'all';
  search = '';
  brandId: number | null = null;
  typeId: number | null = null;
  sort: SortKey = 'date';
  direction: 'asc' | 'desc' = 'desc';
  brands: IAdminTaxonomy[] = [];
  types: IAdminTaxonomy[] = [];
  loading = true;
  bulkBusy = false;
  bulkAction: AdminProductBulkAction = 'trash';
  selected = new Set<number>();
  permanentTarget: IAdminProduct | null = null;
  permanentBulk = false;

  tabs: { value: AdminProductStatus; label: string }[] = [
    { value: 'all', label: 'همه' },
    { value: 'active', label: 'فعال' },
    { value: 'inactive', label: 'غیرفعال' },
    { value: 'trash', label: 'سطل زباله' }
  ];
  pageSizes = [10, 20, 50];

  constructor(
    private admin: AdminService,
    private route: ActivatedRoute,
    private toast: ToastrService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const initial = this.route.snapshot.queryParamMap.get('status') as AdminProductStatus | null;
    if (initial && ['all', 'active', 'inactive', 'trash'].includes(initial)) {
      this.status = initial;
    }
    this.bulkAction = this.status === 'trash' ? 'restore' : 'trash';
    this.loadLookups();
    this.loadProducts();
  }

  private refresh(): void {
    this.cdr.detectChanges();
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.total / this.pageSize));
  }

  get hasFilters(): boolean {
    return !!(this.search.trim() || this.brandId || this.typeId);
  }

  get allSelected(): boolean {
    return this.products.length > 0 && this.products.every((p) => this.selected.has(p.id));
  }

  get bulkActions(): { value: AdminProductBulkAction; label: string }[] {
    return this.status === 'trash'
      ? [
          { value: 'restore', label: 'بازیابی از سطل زباله' },
          { value: 'delete', label: 'حذف همیشگی' }
        ]
      : [
          { value: 'trash', label: 'انتقال به سطل زباله' },
          { value: 'activate', label: 'فعال‌سازی' },
          { value: 'deactivate', label: 'غیرفعال‌سازی' }
        ];
  }

  loadLookups(): void {
    this.admin.getBrands().subscribe((res) => {
      this.brands = res;
      this.refresh();
    });
    this.admin.getTypes().subscribe((res) => {
      this.types = res;
      this.refresh();
    });
  }

  loadProducts(): void {
    this.loading = true;
    this.refresh();
    this.admin
      .getProducts({
        search: this.search.trim(),
        status: this.status,
        brandId: this.brandId,
        typeId: this.typeId,
        sort: this.sort,
        direction: this.direction,
        pageIndex: this.pageIndex,
        pageSize: this.pageSize
      })
      .subscribe({
        next: (res) => {
          if (!res.items.length && res.total > 0 && this.pageIndex > 1) {
            this.pageIndex--;
            this.loadProducts();
            return;
          }
          this.products = res.items;
          this.total = res.total;
          this.counts = res.counts;
          const visible = new Set(res.items.map((x) => x.id));
          Array.from(this.selected).forEach((id) => {
            if (!visible.has(id)) this.selected.delete(id);
          });
          this.loading = false;
          this.refresh();
        },
        error: () => {
          this.loading = false;
          this.refresh();
        }
      });
  }

  changeStatus(status: AdminProductStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.pageIndex = 1;
    this.selected.clear();
    this.bulkAction = status === 'trash' ? 'restore' : 'trash';
    this.loadProducts();
  }

  applyFilter(): void {
    this.pageIndex = 1;
    this.selected.clear();
    this.loadProducts();
  }

  clearFilters(): void {
    this.search = '';
    this.brandId = null;
    this.typeId = null;
    this.applyFilter();
  }

  toggleSort(key: SortKey): void {
    if (this.sort === key) {
      this.direction = this.direction === 'asc' ? 'desc' : 'asc';
    } else {
      this.sort = key;
      this.direction = key === 'title' ? 'asc' : 'desc';
    }
    this.pageIndex = 1;
    this.loadProducts();
  }

  toggleSelect(id: number, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    if (checked) this.selected.add(id);
    else this.selected.delete(id);
    this.refresh();
  }

  toggleAll(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    if (checked) this.products.forEach((p) => this.selected.add(p.id));
    else this.selected.clear();
    this.refresh();
  }

  changePage(delta: number): void {
    const next = this.pageIndex + delta;
    if (next < 1 || next > this.totalPages) return;
    this.pageIndex = next;
    this.selected.clear();
    this.loadProducts();
  }

  changePageSize(): void {
    this.pageIndex = 1;
    this.selected.clear();
    this.loadProducts();
  }

  applyBulk(): void {
    if (this.bulkBusy) return;
    if (!this.selected.size) {
      this.toast.warning('ابتدا حداقل یک محصول را انتخاب کنید');
      return;
    }
    if (this.bulkAction === 'delete') {
      this.permanentBulk = true;
      this.permanentTarget = null;
      this.refresh();
      return;
    }
    this.runBulk(Array.from(this.selected), this.bulkAction);
  }

  trashProduct(product: IAdminProduct): void {
    this.runBulk([product.id], 'trash');
  }

  restoreProduct(product: IAdminProduct): void {
    this.runBulk([product.id], 'restore');
  }

  quickToggleActive(product: IAdminProduct): void {
    this.runBulk([product.id], product.isActive ? 'deactivate' : 'activate');
  }

  private runBulk(ids: number[], action: AdminProductBulkAction): void {
    if (this.bulkBusy) return;
    this.bulkBusy = true;
    this.refresh();
    this.admin.bulkProducts(ids, action).subscribe({
      next: (res) => {
        this.bulkBusy = false;
        this.selected.clear();
        this.toast.success(this.bulkMessage(action, res.affected));
        this.loadProducts();
      },
      error: () => {
        this.bulkBusy = false;
        this.refresh();
      }
    });
  }

  private bulkMessage(action: AdminProductBulkAction, count: number): string {
    switch (action) {
      case 'trash':
        return `${count} محصول به سطل زباله منتقل شد`;
      case 'restore':
        return `${count} محصول بازیابی شد`;
      case 'delete':
        return `${count} محصول برای همیشه حذف شد`;
      case 'activate':
        return `${count} محصول فعال شد`;
      case 'deactivate':
        return `${count} محصول غیرفعال شد`;
    }
  }

  askPermanent(product: IAdminProduct): void {
    this.permanentTarget = product;
    this.permanentBulk = false;
    this.refresh();
  }

  cancelPermanent(): void {
    this.permanentTarget = null;
    this.permanentBulk = false;
    this.refresh();
  }

  confirmPermanent(): void {
    if (this.bulkBusy) return;
    const ids = this.permanentBulk
      ? Array.from(this.selected)
      : this.permanentTarget
        ? [this.permanentTarget.id]
        : [];
    if (!ids.length) {
      this.cancelPermanent();
      return;
    }
    this.bulkBusy = true;
    this.refresh();
    this.admin.bulkProducts(ids, 'delete').subscribe({
      next: (res) => {
        this.bulkBusy = false;
        this.permanentTarget = null;
        this.permanentBulk = false;
        this.selected.clear();
        this.toast.success(this.bulkMessage('delete', res.affected));
        this.loadProducts();
      },
      error: () => {
        this.bulkBusy = false;
        this.refresh();
      }
    });
  }

  stockLabel(product: IAdminProduct): string {
    if (!product.manageStock) return 'بدون پیگیری';
    const qty = product.stockQuantity ?? 0;
    return qty > 0 ? `${qty} عدد` : 'ناموجود';
  }

  stockClass(product: IAdminProduct): string {
    if (!product.manageStock) return 'muted';
    return (product.stockQuantity ?? 0) > 0 ? 'ok' : 'off';
  }

  private imageBase(): string {
    const url = environment.backendUrl || '';
    return url.replace(/\/api\/?$/, '/images/products/');
  }

  imageFor(product: IAdminProduct): string {
    if (product.imageUrl) return product.imageUrl;
    const pic = (product.pictureUrl || '').trim();
    if (!pic) return '';
    if (/^https?:\/\//i.test(pic)) return pic;
    return `${this.imageBase()}${pic}`;
  }

  onImageError(product: IAdminProduct): void {
    product.imageUrl = '';
    product.pictureUrl = '';
  }

  trackById(_: number, item: IAdminProduct): number {
    return item.id;
  }
}
