import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { environment } from 'src/environments/environment';
import { AdminService, IAdminProduct, IAdminProductRequest, IAdminTaxonomy } from '../admin.service';

@Component({
  standalone: false,
  selector: 'app-admin-products',
  templateUrl: './products.component.html',
  styleUrls: ['./products.component.scss']
})
export class ProductsComponent implements OnInit {
  products: IAdminProduct[] = [];
  brands: IAdminTaxonomy[] = [];
  types: IAdminTaxonomy[] = [];
  total = 0;
  pageIndex = 1;
  pageSize = 10;
  search = '';
  loading = true;
  saving = false;
  showForm = false;
  editingId: number | null = null;
  confirmId: number | null = null;
  uploading = false;
  uploadError = '';
  previewUrl = '';
  form: FormGroup;

  constructor(
    private admin: AdminService,
    private fb: FormBuilder,
    private toast: ToastrService,
    private cdr: ChangeDetectorRef
  ) {
    this.form = this.fb.group({
      title: ['', [Validators.required, Validators.maxLength(100)]],
      price: [null, [Validators.required, Validators.min(1)]],
      pictureUrl: ['', Validators.maxLength(100)],
      productTypeId: [null, Validators.required],
      productBrandId: [null, Validators.required],
      summary: ['', Validators.maxLength(100)],
      description: ['', Validators.maxLength(500)],
      isActive: [true]
    });
  }

  ngOnInit(): void {
    this.loadLookups();
    this.loadProducts();
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.total / this.pageSize));
  }

  private refresh(): void {
    this.cdr.detectChanges();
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
    this.admin.getProducts(this.search.trim(), this.pageIndex, this.pageSize).subscribe({
      next: (res) => {
        this.products = res.items;
        this.total = res.total;
        this.loading = false;
        this.refresh();
      },
      error: () => {
        this.loading = false;
        this.refresh();
      }
    });
  }

  applySearch(): void {
    this.pageIndex = 1;
    this.loadProducts();
  }

  clearSearch(): void {
    this.search = '';
    this.applySearch();
  }

  changePage(delta: number): void {
    const next = this.pageIndex + delta;
    if (next < 1 || next > this.totalPages) return;
    this.pageIndex = next;
    this.loadProducts();
  }

  private imageBase(): string {
    const url = environment.backendUrl || '';
    return url.replace(/\/api\/?$/, '/images/products/');
  }

  imageFor(product: { pictureUrl?: string; imageUrl?: string }): string {
    if (product.imageUrl) return product.imageUrl;
    const pic = (product.pictureUrl || '').trim();
    if (!pic) return '';
    if (/^https?:\/\//i.test(pic)) return pic;
    return `${this.imageBase()}${pic}`;
  }

  openCreate(): void {
    this.editingId = null;
    this.form.reset({
      title: '',
      price: null,
      pictureUrl: '',
      productTypeId: this.types[0]?.id ?? null,
      productBrandId: this.brands[0]?.id ?? null,
      summary: '',
      description: '',
      isActive: true
    });
    this.previewUrl = '';
    this.uploadError = '';
    this.showForm = true;
  }

  openEdit(product: IAdminProduct): void {
    this.editingId = product.id;
    this.form.reset({
      title: product.title,
      price: product.price,
      pictureUrl: product.pictureUrl || '',
      productTypeId: product.productTypeId,
      productBrandId: product.productBrandId,
      summary: product.summary || '',
      description: product.description || '',
      isActive: product.isActive
    });
    this.previewUrl = this.imageFor(product);
    this.uploadError = '';
    this.showForm = true;
  }

  closeForm(): void {
    this.showForm = false;
    this.editingId = null;
    this.uploading = false;
    this.uploadError = '';
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    this.uploadError = '';

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
    const extOk = /\.(jpe?g|png|webp|gif)$/i.test(file.name);
    if (!allowedTypes.includes(file.type) && !extOk) {
      this.uploadError = 'فرمت تصویر باید JPG، PNG، WebP یا GIF باشد';
      this.refresh();
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.uploadError = 'حجم تصویر نباید بیشتر از ۵ مگابایت باشد';
      this.refresh();
      return;
    }

    this.uploading = true;
    this.refresh();
    this.admin.uploadProductImage(file).subscribe({
      next: (res) => {
        this.uploading = false;
        this.form.patchValue({ pictureUrl: res.pictureUrl });
        this.previewUrl = `${this.imageBase()}${res.pictureUrl}`;
        this.refresh();
      },
      error: () => {
        this.uploading = false;
        this.uploadError = 'آپلود تصویر ناموفق بود؛ دوباره تلاش کنید';
        this.refresh();
      }
    });
  }

  clearPicture(): void {
    this.form.patchValue({ pictureUrl: '' });
    this.previewUrl = '';
    this.uploadError = '';
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.refresh();
      return;
    }
    const body = this.form.getRawValue() as IAdminProductRequest;
    body.price = Number(body.price);
    body.productTypeId = Number(body.productTypeId);
    body.productBrandId = Number(body.productBrandId);
    this.saving = true;
    const isEdit = !!this.editingId;
    const req$ = isEdit
      ? this.admin.updateProduct(this.editingId!, body)
      : this.admin.createProduct(body);
    req$.subscribe({
      next: () => {
        this.saving = false;
        this.toast.success(isEdit ? 'محصول با موفقیت ویرایش شد' : 'محصول جدید اضافه شد');
        this.closeForm();
        if (!isEdit && this.pageIndex !== 1) {
          this.pageIndex = 1;
        }
        this.loadProducts();
      },
      error: () => {
        this.saving = false;
        this.refresh();
      }
    });
  }

  confirmDelete(product: IAdminProduct): void {
    this.confirmId = product.id;
  }

  cancelDelete(): void {
    this.confirmId = null;
  }

  deleteProduct(product: IAdminProduct): void {
    this.admin.deleteProduct(product.id).subscribe({
      next: () => {
        this.confirmId = null;
        this.toast.success('محصول حذف شد');
        if (this.products.length === 1 && this.pageIndex > 1) this.pageIndex--;
        this.loadProducts();
      },
      error: () => {
        this.confirmId = null;
        this.refresh();
      }
    });
  }

  fieldInvalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.invalid && c.touched;
  }
}
