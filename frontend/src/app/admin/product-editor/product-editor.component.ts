import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { environment } from 'src/environments/environment';
import { AdminService, IAdminProduct, IAdminProductRequest, IAdminTaxonomy } from '../admin.service';

type EditorTab = 'general' | 'price' | 'stock' | 'images' | 'category';

@Component({
  standalone: false,
  selector: 'app-admin-product-editor',
  templateUrl: './product-editor.component.html',
  styleUrls: ['./product-editor.component.scss']
})
export class ProductEditorComponent implements OnInit {
  editingId: number | null = null;
  product: IAdminProduct | null = null;
  brands: IAdminTaxonomy[] = [];
  types: IAdminTaxonomy[] = [];
  loading = true;
  saving = false;
  uploading = false;
  uploadError = '';
  previewUrl = '';
  activeTab: EditorTab = 'general';
  confirmTrash = false;
  form: FormGroup;

  tabs: { id: EditorTab; label: string; icon: string }[] = [
    { id: 'general', label: 'عمومی', icon: 'fa-file-lines' },
    { id: 'price', label: 'قیمت', icon: 'fa-coins' },
    { id: 'stock', label: 'موجودی', icon: 'fa-boxes-stacked' },
    { id: 'images', label: 'تصاویر', icon: 'fa-image' },
    { id: 'category', label: 'دسته‌بندی', icon: 'fa-tags' }
  ];

  constructor(
    private fb: FormBuilder,
    private admin: AdminService,
    private route: ActivatedRoute,
    private router: Router,
    private toast: ToastrService,
    private cdr: ChangeDetectorRef
  ) {
    this.form = this.fb.group({
      title: ['', [Validators.required, Validators.maxLength(100)]],
      summary: ['', [Validators.maxLength(100)]],
      description: ['', [Validators.maxLength(500)]],
      price: [null as number | null, [Validators.required, Validators.min(1)]],
      sku: ['', [Validators.maxLength(50)]],
      manageStock: [false],
      stockQuantity: [{ value: null as number | null, disabled: true }, [Validators.min(0)]],
      productBrandId: [null as number | null, Validators.required],
      productTypeId: [null as number | null, Validators.required],
      pictureUrl: [''],
      isActive: [true]
    });
  }

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    const parsed = idParam ? Number(idParam) : NaN;
    this.editingId = Number.isFinite(parsed) && parsed > 0 ? parsed : null;

    this.form.get('manageStock')?.valueChanges.subscribe((manage: boolean) => {
      const qty = this.form.get('stockQuantity');
      if (!qty) return;
      if (manage) {
        qty.enable({ emitEvent: false });
        if (qty.value === null || qty.value === undefined) qty.setValue(0, { emitEvent: false });
      } else {
        qty.disable({ emitEvent: false });
      }
      this.refresh();
    });

    this.loadLookups();
    if (this.editingId) {
      this.loadProduct(this.editingId);
    } else {
      this.loading = false;
    }
  }

  get isEdit(): boolean {
    return this.editingId !== null;
  }

  get stockPreview(): string {
    if (!this.form.get('manageStock')?.value) return 'بدون پیگیری موجودی';
    const qty = Number(this.form.get('stockQuantity')?.value ?? 0);
    return qty > 0 ? `${qty} عدد در انبار` : 'موجودی صفر (ناموجود)';
  }

  private refresh(): void {
    this.cdr.detectChanges();
  }

  private loadLookups(): void {
    this.admin.getBrands().subscribe({
      next: (res) => {
        this.brands = res;
        if (!this.product && this.form.get('productBrandId')?.value == null && res.length) {
          this.form.patchValue({ productBrandId: res[0].id });
        }
        this.refresh();
      }
    });
    this.admin.getTypes().subscribe({
      next: (res) => {
        this.types = res;
        if (!this.product && this.form.get('productTypeId')?.value == null && res.length) {
          this.form.patchValue({ productTypeId: res[0].id });
        }
        this.refresh();
      }
    });
  }

  private loadProduct(id: number): void {
    this.loading = true;
    this.refresh();
    this.admin.getProduct(id).subscribe({
      next: (p) => {
        this.product = p;
        this.form.reset({
          title: p.title || '',
          summary: p.summary || '',
          description: p.description || '',
          price: p.price,
          sku: p.sku || '',
          manageStock: !!p.manageStock,
          stockQuantity: { value: p.manageStock ? (p.stockQuantity ?? 0) : 0, disabled: !p.manageStock },
          productBrandId: p.productBrandId,
          productTypeId: p.productTypeId,
          pictureUrl: p.pictureUrl || '',
          isActive: p.isActive
        });
        this.previewUrl = p.imageUrl || this.imageForPicture(p.pictureUrl || '');
        this.loading = false;
        this.refresh();
      },
      error: () => {
        this.loading = false;
        this.refresh();
      }
    });
  }

  private imageBase(): string {
    const url = environment.backendUrl || '';
    return url.replace(/\/api\/?$/, '/images/products/');
  }

  private imageForPicture(pic: string): string {
    const value = (pic || '').trim();
    if (!value) return '';
    if (/^https?:\/\//i.test(value)) return value;
    return `${this.imageBase()}${value}`;
  }

  setTab(tab: EditorTab): void {
    this.activeTab = tab;
  }

  tabHasError(tab: EditorTab): boolean {
    const map: Record<EditorTab, string[]> = {
      general: ['title', 'summary', 'description'],
      price: ['price'],
      stock: ['sku', 'stockQuantity'],
      images: [],
      category: ['productBrandId', 'productTypeId']
    };
    return map[tab].some((key) => {
      const ctrl = this.form.get(key);
      return !!ctrl && ctrl.invalid && ctrl.touched;
    });
  }

  fieldInvalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.invalid && c.touched;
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
        this.previewUrl = res.imageUrl || this.imageForPicture(res.pictureUrl);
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
    if (this.saving || this.uploading) return;
    if (this.product?.isDelete) {
      this.toast.warning('این محصول در سطل زباله است؛ ابتدا آن را بازیابی کنید');
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstInvalidTab();
      this.toast.warning('لطفاً خطاهای مشخص‌شده را برطرف کنید');
      this.refresh();
      return;
    }

    const raw = this.form.getRawValue();
    const body: IAdminProductRequest = {
      title: (raw.title || '').trim(),
      price: Number(raw.price),
      pictureUrl: raw.pictureUrl || '',
      productTypeId: Number(raw.productTypeId),
      productBrandId: Number(raw.productBrandId),
      description: raw.description || '',
      summary: raw.summary || '',
      sku: (raw.sku || '').trim(),
      manageStock: !!raw.manageStock,
      stockQuantity: raw.manageStock ? Math.max(0, Number(raw.stockQuantity ?? 0)) : null,
      isActive: !!raw.isActive
    };

    this.saving = true;
    this.refresh();
    const isEdit = !!this.editingId;
    const request$ = isEdit
      ? this.admin.updateProduct(this.editingId!, body)
      : this.admin.createProduct(body);

    request$.subscribe({
      next: (res) => {
        this.saving = false;
        if (isEdit) {
          this.toast.success('تغییرات محصول ذخیره شد');
          this.loadProduct(this.editingId!);
        } else {
          this.toast.success('محصول جدید اضافه شد');
          this.router.navigate(['/admin/products', res.id, 'edit']);
        }
      },
      error: () => {
        this.saving = false;
        this.refresh();
      }
    });
  }

  private focusFirstInvalidTab(): void {
    const order: { key: string; tab: EditorTab }[] = [
      { key: 'title', tab: 'general' },
      { key: 'summary', tab: 'general' },
      { key: 'description', tab: 'general' },
      { key: 'price', tab: 'price' },
      { key: 'sku', tab: 'stock' },
      { key: 'stockQuantity', tab: 'stock' },
      { key: 'productBrandId', tab: 'category' },
      { key: 'productTypeId', tab: 'category' }
    ];
    const first = order.find((o) => this.form.get(o.key)?.invalid);
    if (first) this.activeTab = first.tab;
  }

  openTrash(): void {
    this.confirmTrash = true;
    this.refresh();
  }

  cancelTrash(): void {
    this.confirmTrash = false;
    this.refresh();
  }

  doTrash(): void {
    if (!this.editingId || this.saving) return;
    this.saving = true;
    this.refresh();
    this.admin.deleteProduct(this.editingId).subscribe({
      next: () => {
        this.saving = false;
        this.confirmTrash = false;
        this.toast.success('محصول به سطل زباله منتقل شد');
        this.router.navigate(['/admin/products'], { queryParams: { status: 'trash' } });
      },
      error: () => {
        this.saving = false;
        this.confirmTrash = false;
        this.refresh();
      }
    });
  }

  restoreProduct(): void {
    if (!this.editingId || this.saving) return;
    this.saving = true;
    this.refresh();
    this.admin.restoreProduct(this.editingId).subscribe({
      next: () => {
        this.saving = false;
        this.toast.success('محصول از سطل زباله بازیابی شد');
        this.loadProduct(this.editingId!);
      },
      error: () => {
        this.saving = false;
        this.refresh();
      }
    });
  }
}
