import { ShopService } from './../shop.service';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { BreadcrumbService } from 'xng-breadcrumb';
import { IProduct } from 'src/app/shared/models/product';
import { IProductReview, IProductReviewRequest } from 'src/app/shared/models/review';
import { BasketService } from 'src/app/basket/basket.service';
import { ToastrService } from 'ngx-toastr';

@Component({
  changeDetection: ChangeDetectionStrategy.Default,
  standalone: false,
  selector: 'app-shop-detail',
  templateUrl: './shop-detail.component.html',
  styleUrls: ['./shop-detail.component.scss']
})
export class ShopDetailComponent implements OnInit {
  id: number;
  product: IProduct;
  related: IProduct[] = [];
  quantity = 1;
  loading = true;
  adding = false;
  view3d = false;
  activeImageIndex = 0;

  stars = [1, 2, 3, 4, 5];
  reviews: IProductReview[] = [];
  reviewCount = 0;
  reviewAverage = 0;
  reviewsLoading = false;
  reviewForm: FormGroup;
  submittingReview = false;
  reviewSubmitted = false;

  private readonly phonePattern = /^09\d{9}$/;

  constructor(
    private shopService: ShopService,
    private bc: BreadcrumbService,
    private route: ActivatedRoute,
    private title: Title,
    private basketService: BasketService,
    private toast: ToastrService,
    private router: Router,
    private fb: FormBuilder,
    private cdr: ChangeDetectorRef
  ) {
    this.id = Number(this.route.snapshot?.paramMap.get('id'));
    this.reviewForm = this.fb.group({
      authorName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      phoneNumber: ['', [Validators.required, Validators.pattern(this.phonePattern)]],
      rating: [5, [Validators.required, Validators.min(1), Validators.max(5)]],
      title: ['', [Validators.maxLength(120)]],
      comment: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(1000)]]
    });
  }

  ngOnInit(): void {
    this.loadProduct();
  }

  /** Cover image first, followed by the additional gallery images. */
  get galleryImages(): string[] {
    if (!this.product) return [];
    const list = [this.product.pictureUrl, ...(this.product.images || [])]
      .map((x) => (x || '').trim())
      .filter((x) => x.length > 0);
    return Array.from(new Set(list));
  }

  get activeImage(): string {
    const list = this.galleryImages;
    if (!list.length) return '';
    const index = Math.min(Math.max(this.activeImageIndex, 0), list.length - 1);
    return list[index];
  }

  /** All category titles of the product (primary first), joined for the spec table. */
  get categoryTitles(): string {
    if (!this.product) return '';
    const titles = (this.product.productTypes || [])
      .map((t) => (t?.title || '').trim())
      .filter((t) => t.length > 0);
    if (titles.length) return Array.from(new Set(titles)).join('، ');
    return this.product.productType || '';
  }

  get categoryIds(): number[] {
    if (!this.product) return [];
    const ids = [this.product.productTypeId, ...(this.product.productTypeIds || [])]
      .map((x) => Number(x))
      .filter((x) => Number.isFinite(x) && x > 0);
    return Array.from(new Set(ids));
  }

  selectImage(index: number): void {
    const list = this.galleryImages;
    if (index < 0 || index >= list.length) return;
    this.activeImageIndex = index;
    this.view3d = false;
    this.cdr.detectChanges();
  }

  private loadProduct() {
    this.loading = true;
    this.shopService.getProduct(this.id).subscribe({
      next: (res) => {
        this.product = res;
        this.activeImageIndex = 0;
        this.view3d = false;
        this.loading = false;
        this.title.setTitle(`${res?.title} | عینک مهندس`);
        this.bc.set('@ProductDetail', res?.title || 'جزئیات محصول');
        this.loadReviews();
        this.loadRelated(res);
        this.cdr.detectChanges();
      },
      error: () => {
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  private loadReviews() {
    this.reviewsLoading = true;
    this.shopService.getReviews(this.id).subscribe({
      next: (res) => {
        this.reviews = res?.items || [];
        this.reviewCount = res?.count || 0;
        this.reviewAverage = res?.average || 0;
        this.reviewsLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.reviewsLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  private loadRelated(product: IProduct) {
    this.shopService.getProducts().subscribe({
      next: (res) => {
        const all = res?.result || [];
        const ownIds = new Set<number>([product.productTypeId, ...(product.productTypeIds || [])]);
        const shared = (x: IProduct) => {
          const ids = [x.productTypeId, ...(x.productTypeIds || [])];
          return ids.some((id) => ownIds.has(id));
        };
        const sharedItems = all.filter((x) => x.id !== product.id && shared(x));
        sharedItems.sort((a, b) => Number(b.productTypeId === product.productTypeId) - Number(a.productTypeId === product.productTypeId));
        this.related = sharedItems.slice(0, 4);
        if (!this.related.length) {
          this.related = all.filter((x) => x.id !== product.id).slice(0, 4);
        }
        this.cdr.detectChanges();
      },
      error: () => {}
    });
  }

  changeQty(delta: number) {
    const next = this.quantity + delta;
    if (next >= 1 && next <= 10) this.quantity = next;
  }

  addToBasket(buyNow = false) {
    if (!this.product) return;
    this.adding = true;
    this.basketService.addItemToBasket(this.product, this.quantity).subscribe({
      next: () => {
        this.adding = false;
        this.toast.success('به سبد خرید اضافه شد', this.product.title);
        if (buyNow) this.router.navigate(['/basket']);
        this.cdr.detectChanges();
      },
      error: () => {
        this.adding = false;
        this.cdr.detectChanges();
      }
    });
  }

  setRating(value: number): void {
    this.reviewForm.get('rating')?.setValue(value);
    this.reviewForm.get('rating')?.markAsDirty();
    this.cdr.detectChanges();
  }

  ratingLabel(value: number): string {
    const labels: { [key: number]: string } = {
      1: 'خیلی ضعیف',
      2: 'ضعیف',
      3: 'متوسط',
      4: 'خوب',
      5: 'عالی'
    };
    return labels[Number(value)] || '';
  }

  fieldInvalid(name: string): boolean {
    const ctrl = this.reviewForm.get(name);
    return !!ctrl && ctrl.invalid && ctrl.touched;
  }

  normalizePhoneControl(): void {
    const ctrl = this.reviewForm.get('phoneNumber');
    if (!ctrl) return;
    const normalized = this.toEnglishDigits(String(ctrl.value || '')).replace(/\D/g, '');
    if (normalized !== ctrl.value) {
      ctrl.setValue(normalized);
      ctrl.markAsTouched();
      this.cdr.detectChanges();
    }
  }

  private toEnglishDigits(value: string): string {
    return (value || '')
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  }

  submitReview(): void {
    if (this.submittingReview) return;
    this.normalizePhoneControl();
    if (this.reviewForm.invalid) {
      this.reviewForm.markAllAsTouched();
      this.toast.error('لطفاً فیلدهای الزامی دیدگاه را کامل و صحیح وارد کنید');
      this.cdr.detectChanges();
      return;
    }
    const raw = this.reviewForm.getRawValue();
    const body: IProductReviewRequest = {
      authorName: String(raw.authorName || '').trim(),
      phoneNumber: String(raw.phoneNumber || '').trim(),
      rating: Number(raw.rating),
      title: String(raw.title || '').trim(),
      comment: String(raw.comment || '').trim()
    };
    this.submittingReview = true;
    this.reviewSubmitted = false;
    this.cdr.detectChanges();
    this.shopService.createReview(this.id, body).subscribe({
      next: (res) => {
        this.submittingReview = false;
        this.reviewSubmitted = true;
        this.reviewForm.reset({
          authorName: '',
          phoneNumber: '',
          rating: 5,
          title: '',
          comment: ''
        });
        this.reviewForm.markAsUntouched();
        this.reviewForm.markAsPristine();
        this.toast.success(res?.message || 'دیدگاه شما ثبت شد و پس از تأیید مدیر در صفحهٔ محصول نمایش داده می‌شود');
        this.cdr.detectChanges();
      },
      error: () => {
        this.submittingReview = false;
        this.cdr.detectChanges();
      }
    });
  }
}
