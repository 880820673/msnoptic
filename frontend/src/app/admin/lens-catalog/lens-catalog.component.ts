import { ChangeDetectorRef, Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import {
  AdminLensAssetType,
  AdminLensProductStatus,
  AdminService,
  IAdminLensAsset,
  IAdminLensAuditEntry,
  IAdminLensBrand,
  IAdminLensBrandRequest,
  IAdminLensCategory,
  IAdminLensCategoryRequest,
  IAdminLensProduct,
  IAdminLensProductRequest,
  IAdminLensSummary
} from '../admin.service';

type LensAdminTab = 'products' | 'brands' | 'categories' | 'audit';

interface BrandForm extends IAdminLensBrandRequest {
  id: number | null;
}

interface CategoryForm extends IAdminLensCategoryRequest {
  id: number | null;
}

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;
const COLOR_HEX_PATTERN = /^#[0-9a-f]{6}$/i;
const MAX_ASSET_BYTES = 5 * 1024 * 1024;
const ALLOWED_ASSET_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const COLOR_FAMILIES = ['قهوه‌ای', 'خاکستری', 'آبی', 'سبز', 'عاجی', 'زیتونی'];

const ASSET_TYPE_LABELS: Record<string, string> = {
  texture: 'بافت رندر (Texture)',
  mask: 'ماسک رندر (Mask)',
  reference: 'تصویر مرجع (Reference)',
  image: 'تصویر محصول (Image)'
};

const ACTION_LABELS: Record<string, string> = {
  create: 'ایجاد',
  update: 'ویرایش',
  delete: 'حذف',
  publish: 'انتشار',
  unpublish: 'لغو انتشار',
  'upload-asset': 'بارگذاری دارایی',
  'activate-asset': 'فعال‌سازی نسخه',
  'delete-asset': 'حذف دارایی'
};

const ENTITY_LABELS: Record<string, string> = {
  product: 'محصول',
  brand: 'برند',
  category: 'دسته‌بندی',
  asset: 'دارایی'
};

@Component({
  standalone: false,
  selector: 'app-admin-lens-catalog',
  templateUrl: './lens-catalog.component.html',
  styleUrls: ['./lens-catalog.component.scss']
})
export class LensCatalogComponent implements OnInit {
  @ViewChild('assetFileInput') assetFileInput?: ElementRef<HTMLInputElement>;

  readonly colorFamilies = COLOR_FAMILIES;
  readonly assetTypes: Array<{ value: AdminLensAssetType; label: string }> = [
    { value: 'texture', label: ASSET_TYPE_LABELS['texture'] },
    { value: 'mask', label: ASSET_TYPE_LABELS['mask'] },
    { value: 'reference', label: ASSET_TYPE_LABELS['reference'] },
    { value: 'image', label: ASSET_TYPE_LABELS['image'] }
  ];
  readonly tonesOptions = ['', '1T', '2T', '3T'];

  tab: LensAdminTab = 'products';
  summary: IAdminLensSummary | null = null;

  // ---- metadata (brands & categories)
  brands: IAdminLensBrand[] = [];
  categories: IAdminLensCategory[] = [];
  brandsLoading = false;
  categoriesLoading = false;

  // ---- products
  products: IAdminLensProduct[] = [];
  productCounts = { all: 0, published: 0, draft: 0 };
  productLoading = false;
  productSearch = '';
  filterBrandId: number | null = null;
  filterCategoryId: number | null = null;
  filterStatus: AdminLensProductStatus = 'all';
  private productSearchTimer: ReturnType<typeof setTimeout> | null = null;

  editingProductId: number | null = null;
  productSaving = false;
  productToDelete: IAdminLensProduct | null = null;
  productForm: IAdminLensProductRequest = this.emptyProductForm();

  // ---- assets
  assetProductId: number | null = null;
  assetProductName = '';
  assetType: AdminLensAssetType = 'texture';
  assetMetadata = '';
  assetFile: File | null = null;
  assetUploading = false;
  assetBusyId: number | null = null;
  assetToDelete: IAdminLensAsset | null = null;
  previewAsset: IAdminLensAsset | null = null;

  // ---- brands
  brandForm: BrandForm = this.emptyBrandForm();
  brandSaving = false;
  brandToDelete: IAdminLensBrand | null = null;

  // ---- categories
  categoryForm: CategoryForm = this.emptyCategoryForm();
  categorySaving = false;
  categoryToDelete: IAdminLensCategory | null = null;

  // ---- audit
  audit: IAdminLensAuditEntry[] = [];
  auditTotal = 0;
  auditLoading = false;
  auditSearch = '';
  auditEntityType = 'all';
  private auditSearchTimer: ReturnType<typeof setTimeout> | null = null;
  private auditSeq = 0;

  constructor(
    private admin: AdminService,
    private toast: ToastrService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadSummary();
    this.loadBrands();
    this.loadCategories();
    this.loadProducts();
  }

  private refresh(): void {
    this.cdr.detectChanges();
  }

  // ---------------------------------------------------------------- tabs

  setTab(tab: LensAdminTab): void {
    this.tab = tab;
    if (tab === 'brands' && !this.brands.length) this.loadBrands();
    if (tab === 'categories' && !this.categories.length) this.loadCategories();
    if (tab === 'audit') this.loadAudit();
    this.refresh();
  }

  reloadAll(): void {
    this.loadSummary();
    this.loadBrands();
    this.loadCategories();
    this.loadProducts();
    if (this.tab === 'audit') this.loadAudit();
  }

  // ---------------------------------------------------------------- summary

  loadSummary(): void {
    this.admin.getLensSummary().subscribe({
      next: (res) => {
        this.summary = res;
        this.refresh();
      },
      error: () => {}
    });
  }

  // ---------------------------------------------------------------- brands

  loadBrands(): void {
    this.brandsLoading = true;
    this.admin.getLensBrands().subscribe({
      next: (res) => {
        this.brands = res?.items || [];
        this.brandsLoading = false;
        this.applyDefaultBrandAndCategory();
        this.refresh();
      },
      error: () => {
        this.brandsLoading = false;
        this.refresh();
      }
    });
  }

  emptyBrandForm(): BrandForm {
    return { id: null, name: '', slug: '', description: '', isActive: true };
  }

  newBrand(): void {
    this.brandForm = this.emptyBrandForm();
    this.refresh();
  }

  editBrand(brand: IAdminLensBrand): void {
    this.brandForm = {
      id: brand.id,
      name: brand.name,
      slug: brand.slug,
      description: brand.description || '',
      isActive: !!brand.isActive
    };
    this.refresh();
  }

  cancelBrandEdit(): void {
    this.brandForm = this.emptyBrandForm();
    this.refresh();
  }

  saveBrand(): void {
    if (this.brandSaving) return;
    const name = (this.brandForm.name || '').trim();
    if (!name) {
      this.toast.error('نام برند الزامی است');
      return;
    }
    let slug = (this.brandForm.slug || '').trim().toLowerCase();
    if (!slug) slug = this.slugify(name);
    if (!slug || !SLUG_PATTERN.test(slug) || slug.length > 60) {
      this.toast.error('نامک (slug) برند نامعتبر است؛ فقط حروف انگلیسی کوچک، عدد و خط تیره (حداکثر ۶۰ کاراکتر)');
      return;
    }
    this.brandForm.slug = slug;
    const body: IAdminLensBrandRequest = {
      name,
      slug,
      description: (this.brandForm.description || '').trim(),
      isActive: !!this.brandForm.isActive
    };
    const editingId = this.brandForm.id;
    this.brandSaving = true;
    this.refresh();
    const request$ = editingId ? this.admin.updateLensBrand(editingId, body) : this.admin.createLensBrand(body);
    request$.subscribe({
      next: () => {
        this.brandSaving = false;
        this.toast.success(editingId ? 'برند ویرایش شد' : 'برند جدید اضافه شد');
        this.brandForm = this.emptyBrandForm();
        this.loadBrands();
        this.loadSummary();
        this.loadProducts();
      },
      error: () => {
        this.brandSaving = false;
        this.refresh();
      }
    });
  }

  deleteBrand(brand: IAdminLensBrand): void {
    this.admin.deleteLensBrand(brand.id).subscribe({
      next: () => {
        this.brandToDelete = null;
        this.toast.success('برند حذف شد');
        if (this.brandForm.id === brand.id) this.brandForm = this.emptyBrandForm();
        if (this.filterBrandId === brand.id) this.filterBrandId = null;
        this.loadBrands();
        this.loadSummary();
        this.loadProducts();
      },
      error: () => {
        this.brandToDelete = null;
        this.refresh();
      }
    });
  }

  // ---------------------------------------------------------------- categories

  loadCategories(): void {
    this.categoriesLoading = true;
    this.admin.getLensCategories().subscribe({
      next: (res) => {
        this.categories = res?.items || [];
        this.categoriesLoading = false;
        this.applyDefaultBrandAndCategory();
        this.refresh();
      },
      error: () => {
        this.categoriesLoading = false;
        this.refresh();
      }
    });
  }

  emptyCategoryForm(): CategoryForm {
    return { id: null, name: '', slug: '', description: '', parentId: null, isActive: true, sortOrder: 10 };
  }

  get categoryParentOptions(): IAdminLensCategory[] {
    return this.categories.filter((c) => c.id !== this.categoryForm.id);
  }

  parentName(parentId: number | null | undefined): string {
    if (!parentId) return '—';
    return this.categories.find((c) => c.id === parentId)?.name || `#${parentId}`;
  }

  newCategory(): void {
    this.categoryForm = this.emptyCategoryForm();
    this.refresh();
  }

  editCategory(category: IAdminLensCategory): void {
    this.categoryForm = {
      id: category.id,
      name: category.name,
      slug: category.slug,
      description: category.description || '',
      parentId: category.parentId ?? null,
      isActive: !!category.isActive,
      sortOrder: category.sortOrder ?? 0
    };
    this.refresh();
  }

  cancelCategoryEdit(): void {
    this.categoryForm = this.emptyCategoryForm();
    this.refresh();
  }

  saveCategory(): void {
    if (this.categorySaving) return;
    const name = (this.categoryForm.name || '').trim();
    if (!name) {
      this.toast.error('نام دسته‌بندی الزامی است');
      return;
    }
    let slug = (this.categoryForm.slug || '').trim().toLowerCase();
    if (!slug) slug = this.slugify(name);
    if (!slug || !SLUG_PATTERN.test(slug) || slug.length > 60) {
      this.toast.error('نامک (slug) دسته‌بندی نامعتبر است؛ فقط حروف انگلیسی کوچک، عدد و خط تیره (حداکثر ۶۰ کاراکتر)');
      return;
    }
    const sortOrder = Number(this.categoryForm.sortOrder);
    if (!Number.isFinite(sortOrder) || sortOrder < 0 || sortOrder > 9999) {
      this.toast.error('ترتیب نمایش باید بین ۰ تا ۹۹۹۹ باشد');
      return;
    }
    this.categoryForm.slug = slug;
    const editingId = this.categoryForm.id;
    const body: IAdminLensCategoryRequest = {
      name,
      slug,
      description: (this.categoryForm.description || '').trim(),
      parentId: this.categoryForm.parentId || null,
      isActive: !!this.categoryForm.isActive,
      sortOrder: Math.round(sortOrder)
    };
    this.categorySaving = true;
    this.refresh();
    const request$ = editingId ? this.admin.updateLensCategory(editingId, body) : this.admin.createLensCategory(body);
    request$.subscribe({
      next: () => {
        this.categorySaving = false;
        this.toast.success(editingId ? 'دسته‌بندی ویرایش شد' : 'دسته‌بندی جدید اضافه شد');
        this.categoryForm = this.emptyCategoryForm();
        this.loadCategories();
        this.loadSummary();
        this.loadProducts();
      },
      error: () => {
        this.categorySaving = false;
        this.refresh();
      }
    });
  }

  deleteCategory(category: IAdminLensCategory): void {
    this.admin.deleteLensCategory(category.id).subscribe({
      next: () => {
        this.categoryToDelete = null;
        this.toast.success('دسته‌بندی حذف شد');
        if (this.categoryForm.id === category.id) this.categoryForm = this.emptyCategoryForm();
        if (this.filterCategoryId === category.id) this.filterCategoryId = null;
        this.loadCategories();
        this.loadSummary();
        this.loadProducts();
      },
      error: () => {
        this.categoryToDelete = null;
        this.refresh();
      }
    });
  }

  // ---------------------------------------------------------------- products

  emptyProductForm(): IAdminLensProductRequest {
    return {
      brandId: 0,
      categoryId: 0,
      name: '',
      slug: '',
      colorName: '',
      colorFamily: '',
      colorHex: '#8b7a47',
      description: '',
      modelCode: '',
      tones: '',
      diameterMm: null,
      baseCurveMm: null,
      powerRange: '',
      material: '2-HEMA',
      waterContent: 38,
      isNew: false,
      isPublished: false,
      sortOrder: 100
    };
  }

  private applyDefaultBrandAndCategory(): void {
    if (!this.productForm.brandId && this.brands.length) {
      this.productForm.brandId = this.brands[0].id;
    }
    if (!this.productForm.categoryId && this.categories.length) {
      this.productForm.categoryId = this.categories[0].id;
    }
  }

  get hasProductFilters(): boolean {
    return !!(this.productSearch.trim() || this.filterBrandId || this.filterCategoryId || this.filterStatus !== 'all');
  }

  get maxSortOrder(): number {
    return this.products.reduce((max, p) => Math.max(max, p.sortOrder || 0), 0);
  }

  loadProducts(): void {
    this.productLoading = true;
    this.refresh();
    this.admin
      .getLensProducts({
        search: this.productSearch.trim(),
        brandId: this.filterBrandId,
        categoryId: this.filterCategoryId,
        status: this.filterStatus
      })
      .subscribe({
        next: (res) => {
          this.products = res?.items || [];
          this.productCounts = res?.counts || { all: this.products.length, published: 0, draft: 0 };
          this.productLoading = false;
          if (this.assetProductId) {
            const current = this.products.find((p) => p.id === this.assetProductId);
            if (current) this.assetProductName = current.name;
          }
          this.refresh();
        },
        error: () => {
          this.productLoading = false;
          this.refresh();
        }
      });
  }

  onProductSearchChange(value: string): void {
    this.productSearch = value || '';
    if (this.productSearchTimer) clearTimeout(this.productSearchTimer);
    this.productSearchTimer = setTimeout(() => {
      this.productSearchTimer = null;
      this.loadProducts();
    }, 300);
  }

  onFilterChange(): void {
    this.loadProducts();
  }

  resetProductFilters(): void {
    if (this.productSearchTimer) {
      clearTimeout(this.productSearchTimer);
      this.productSearchTimer = null;
    }
    this.productSearch = '';
    this.filterBrandId = null;
    this.filterCategoryId = null;
    this.filterStatus = 'all';
    this.loadProducts();
  }

  newProduct(): void {
    this.editingProductId = null;
    this.productForm = this.emptyProductForm();
    this.applyDefaultBrandAndCategory();
    this.productForm.sortOrder = this.maxSortOrder + 1;
    this.refresh();
    this.scrollToForm();
  }

  editProduct(product: IAdminLensProduct): void {
    this.editingProductId = product.id;
    this.productForm = {
      brandId: product.brandId,
      categoryId: product.categoryId,
      name: product.name || '',
      slug: product.slug || '',
      colorName: product.colorName || '',
      colorFamily: product.colorFamily || '',
      colorHex: product.colorHex || '#8b7a47',
      description: product.description || '',
      modelCode: product.modelCode || '',
      tones: product.tones || '',
      diameterMm: product.diameterMm ?? null,
      baseCurveMm: product.baseCurveMm ?? null,
      powerRange: product.powerRange || '',
      material: product.material || '',
      waterContent: product.waterContent ?? null,
      isNew: !!product.isNew,
      isPublished: !!product.isPublished,
      sortOrder: product.sortOrder ?? 0
    };
    this.refresh();
    this.scrollToForm();
  }

  cancelProductEdit(): void {
    this.editingProductId = null;
    this.productForm = this.emptyProductForm();
    this.applyDefaultBrandAndCategory();
    this.productForm.sortOrder = this.maxSortOrder + 1;
    this.refresh();
  }

  suggestProductSlug(): void {
    const slug = this.slugify(this.productForm.name);
    if (!slug) {
      this.toast.info('برای نام‌های فارسی نامک را دستی وارد کنید؛ مثلاً sole-hazel-3t');
      return;
    }
    this.productForm.slug = slug;
    this.refresh();
  }

  private buildProductRequest(): IAdminLensProductRequest {
    const f = this.productForm;
    return {
      brandId: Number(f.brandId) || 0,
      categoryId: Number(f.categoryId) || 0,
      name: (f.name || '').trim(),
      slug: (f.slug || '').trim().toLowerCase(),
      colorName: (f.colorName || '').trim(),
      colorFamily: (f.colorFamily || '').trim(),
      colorHex: (f.colorHex || '').trim().toLowerCase(),
      description: (f.description || '').trim(),
      modelCode: (f.modelCode || '').trim(),
      tones: (f.tones || '').trim().toUpperCase(),
      diameterMm: this.toNumberOrNull(f.diameterMm),
      baseCurveMm: this.toNumberOrNull(f.baseCurveMm),
      powerRange: (f.powerRange || '').trim(),
      material: (f.material || '').trim(),
      waterContent: this.toNumberOrNull(f.waterContent),
      isNew: !!f.isNew,
      isPublished: !!f.isPublished,
      sortOrder: Math.round(Number(f.sortOrder) || 0)
    };
  }

  saveProduct(): void {
    if (this.productSaving) return;
    const body = this.buildProductRequest();
    if (!body.name) {
      this.toast.error('نام محصول الزامی است');
      return;
    }
    if (!body.brandId || !body.categoryId) {
      this.toast.error('انتخاب برند و دسته‌بندی الزامی است');
      return;
    }
    if (!body.colorName) {
      this.toast.error('نام رنگ الزامی است');
      return;
    }
    if (!body.slug) {
      body.slug = this.slugify(body.name);
      if (!body.slug) {
        this.toast.error('نامک (slug) را وارد کنید؛ فقط حروف انگلیسی کوچک، عدد و خط تیره');
        return;
      }
      this.productForm.slug = body.slug;
    }
    if (!SLUG_PATTERN.test(body.slug) || body.slug.length > 80) {
      this.toast.error('نامک (slug) نامعتبر است؛ فقط حروف انگلیسی کوچک، عدد و خط تیره (حداکثر ۸۰ کاراکتر)');
      return;
    }
    if (!COLOR_HEX_PATTERN.test(body.colorHex)) {
      this.toast.error('کد رنگ باید به شکل #rrggbb باشد؛ نمونه: #8b7a47');
      return;
    }
    if (body.sortOrder < 0 || body.sortOrder > 9999 || !Number.isFinite(body.sortOrder)) {
      this.toast.error('ترتیب نمایش باید بین ۰ تا ۹۹۹۹ باشد');
      return;
    }
    if (body.diameterMm != null && (body.diameterMm < 5 || body.diameterMm > 25)) {
      this.toast.error('قطر لنز (DIA) باید بین ۵ تا ۲۵ میلی‌متر باشد');
      return;
    }
    if (body.baseCurveMm != null && (body.baseCurveMm < 5 || body.baseCurveMm > 15)) {
      this.toast.error('خمیدگی پایه (BC) باید بین ۵ تا ۱۵ میلی‌متر باشد');
      return;
    }
    if (body.waterContent != null && (body.waterContent < 0 || body.waterContent > 100)) {
      this.toast.error('درصد آب باید بین ۰ تا ۱۰۰ باشد');
      return;
    }

    const editingId = this.editingProductId;
    this.productSaving = true;
    this.refresh();
    const request$ = editingId ? this.admin.updateLensProduct(editingId, body) : this.admin.createLensProduct(body);
    request$.subscribe({
      next: (res) => {
        this.productSaving = false;
        this.toast.success(editingId ? 'محصول لنز ویرایش شد' : 'محصول لنز جدید ایجاد شد');
        if (!editingId && res?.id) {
          this.editingProductId = res.id;
          this.openAssets(res.id, body.name, false);
        }
        this.loadProducts();
        this.loadSummary();
      },
      error: () => {
        this.productSaving = false;
        this.refresh();
      }
    });
  }

  togglePublish(product: IAdminLensProduct): void {
    const next = !product.isPublished;
    this.admin.setLensProductPublished(product.id, next).subscribe({
      next: (res) => {
        const published = res?.isPublished ?? next;
        product.isPublished = published;
        if (this.editingProductId === product.id) this.productForm.isPublished = published;
        this.toast.success(
          published ? 'محصول منتشر شد و در کاتالوگ عمومی نمایش داده می‌شود' : 'انتشار محصول لغو شد و از کاتالوگ عمومی پنهان شد'
        );
        this.loadProducts();
        this.loadSummary();
      },
      error: () => this.refresh()
    });
  }

  deleteProduct(product: IAdminLensProduct): void {
    this.admin.deleteLensProduct(product.id).subscribe({
      next: () => {
        this.productToDelete = null;
        this.toast.success('محصول لنز حذف شد');
        if (this.editingProductId === product.id) this.cancelProductEdit();
        if (this.assetProductId === product.id) this.closeAssets();
        this.loadProducts();
        this.loadSummary();
        this.loadBrands();
        this.loadCategories();
      },
      error: () => {
        this.productToDelete = null;
        this.refresh();
      }
    });
  }

  // ---------------------------------------------------------------- assets

  openAssets(productId: number, productName: string, scroll = true): void {
    this.assetProductId = productId;
    this.assetProductName = productName;
    this.assetType = 'texture';
    this.assetMetadata = '';
    this.assetFile = null;
    this.assetToDelete = null;
    this.previewAsset = null;
    if (this.assetFileInput) this.assetFileInput.nativeElement.value = '';
    this.refresh();
    if (scroll) {
      setTimeout(() => {
        if (typeof document === 'undefined') return;
        document.querySelector('.adm-lens-assets')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }

  openAssetsForProduct(product: IAdminLensProduct): void {
    this.openAssets(product.id, product.name);
  }

  closeAssets(): void {
    this.assetProductId = null;
    this.assetProductName = '';
    this.assetFile = null;
    this.assetMetadata = '';
    this.assetToDelete = null;
    this.previewAsset = null;
    this.refresh();
  }

  get assetProduct(): IAdminLensProduct | null {
    if (!this.assetProductId) return null;
    return this.products.find((p) => p.id === this.assetProductId) || null;
  }

  get assetProductAssets(): IAdminLensAsset[] {
    return this.assetProduct?.assets || [];
  }

  assetTypeLabel(type: string): string {
    return ASSET_TYPE_LABELS[type] || type;
  }

  assetSizeLabel(bytes?: number): string {
    if (bytes == null) return '—';
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(bytes < 102400 ? 1 : 0)} KB`;
  }

  assetVersionCount(type: string): number {
    return this.assetProductAssets.filter((a) => a.assetType === type).length;
  }

  onAssetFileSelected(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files && input.files[0];
    if (!file) {
      this.assetFile = null;
      return;
    }
    if (!ALLOWED_ASSET_TYPES.includes((file.type || '').toLowerCase())) {
      this.toast.error('فرمت تصویر باید JPG، PNG یا WebP باشد');
      this.assetFile = null;
      input.value = '';
      return;
    }
    if (file.size > MAX_ASSET_BYTES) {
      this.toast.error('حجم تصویر نباید بیشتر از ۵ مگابایت باشد');
      this.assetFile = null;
      input.value = '';
      return;
    }
    this.assetFile = file;
    this.refresh();
  }

  uploadAsset(): void {
    if (this.assetUploading || !this.assetProductId) return;
    if (!this.assetFile) {
      this.toast.error('ابتدا فایل تصویر (JPG، PNG یا WebP تا ۵ مگابایت) را انتخاب کنید');
      return;
    }
    const productId = this.assetProductId;
    const type = this.assetType;
    const file = this.assetFile;
    this.assetUploading = true;
    this.refresh();
    this.admin.uploadLensAsset(productId, type, file, this.assetMetadata.trim()).subscribe({
      next: (asset) => {
        this.assetUploading = false;
        this.assetFile = null;
        this.assetMetadata = '';
        if (this.assetFileInput) this.assetFileInput.nativeElement.value = '';
        this.toast.success(`نسخهٔ ${asset.version} از ${this.assetTypeLabel(asset.assetType)} بارگذاری و به‌عنوان نسخهٔ فعلی فعال شد`);
        this.loadProducts();
        this.loadSummary();
      },
      error: () => {
        this.assetUploading = false;
        this.refresh();
      }
    });
  }

  activateAsset(asset: IAdminLensAsset): void {
    if (this.assetBusyId !== null) return;
    this.assetBusyId = asset.id;
    this.refresh();
    this.admin.activateLensAsset(asset.id).subscribe({
      next: () => {
        this.assetBusyId = null;
        this.toast.success(`نسخهٔ ${asset.version} از ${this.assetTypeLabel(asset.assetType)} به‌عنوان نسخهٔ فعلی فعال شد`);
        this.loadProducts();
        this.loadSummary();
      },
      error: () => {
        this.assetBusyId = null;
        this.refresh();
      }
    });
  }

  deleteAsset(asset: IAdminLensAsset): void {
    this.admin.deleteLensAsset(asset.id).subscribe({
      next: (res) => {
        this.assetToDelete = null;
        this.toast.success(
          res?.promotedVersion
            ? `نسخهٔ ${asset.version} حذف شد؛ نسخهٔ ${res.promotedVersion} به‌عنوان نسخهٔ فعلی فعال شد`
            : `نسخهٔ ${asset.version} از ${this.assetTypeLabel(asset.assetType)} حذف شد`
        );
        this.loadProducts();
        this.loadSummary();
      },
      error: () => {
        this.assetToDelete = null;
        this.refresh();
      }
    });
  }

  openPreview(asset: IAdminLensAsset): void {
    this.previewAsset = asset;
    this.refresh();
  }

  closePreview(): void {
    this.previewAsset = null;
    this.refresh();
  }

  // ---------------------------------------------------------------- audit

  loadAudit(): void {
    const seq = ++this.auditSeq;
    this.auditLoading = true;
    this.refresh();
    this.admin
      .getLensAuditLog({ limit: 200, entityType: this.auditEntityType, search: this.auditSearch.trim() })
      .subscribe({
        next: (res) => {
          if (seq !== this.auditSeq) return;
          this.audit = res?.items || [];
          this.auditTotal = res?.total ?? this.audit.length;
          this.auditLoading = false;
          this.refresh();
        },
        error: () => {
          if (seq !== this.auditSeq) return;
          this.auditLoading = false;
          this.refresh();
        }
      });
  }

  onAuditSearchChange(value: string): void {
    this.auditSearch = value || '';
    if (this.auditSearchTimer) clearTimeout(this.auditSearchTimer);
    this.auditSearchTimer = setTimeout(() => {
      this.auditSearchTimer = null;
      this.loadAudit();
    }, 300);
  }

  onAuditFilterChange(): void {
    this.loadAudit();
  }

  actionLabel(action: string): string {
    return ACTION_LABELS[action] || action;
  }

  actionBadgeClass(action: string): string {
    if (action === 'delete' || action === 'delete-asset' || action === 'unpublish') return 'off';
    if (action === 'publish' || action === 'create' || action === 'activate-asset' || action === 'upload-asset') return 'ok';
    if (action === 'update') return 'admin';
    return 'muted';
  }

  entityLabel(entityType: string): string {
    return ENTITY_LABELS[entityType] || entityType;
  }

  formatDate(value: string | null | undefined): string {
    if (!value) return '—';
    const date = new Date(value);
    if (isNaN(date.getTime())) return value;
    try {
      return date.toLocaleString('fa-IR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch {
      return date.toLocaleString();
    }
  }

  // ---------------------------------------------------------------- helpers

  private slugify(value: string): string {
    return (value || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80)
      .replace(/-+$/g, '');
  }

  private toNumberOrNull(value: number | string | null | undefined): number | null {
    if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) return null;
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }

  private scrollToForm(): void {
    setTimeout(() => {
      if (typeof document === 'undefined') return;
      document.querySelector('.adm-lens-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }

  trackById(_: number, item: { id: number }): number {
    return item.id;
  }
}
