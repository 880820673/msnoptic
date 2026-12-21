import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { environment } from 'src/environments/environment';
import { DEFAULT_HERO_SUBTITLE } from '../../shared/models/hero-slide';
import { AdminService, IAdminHeroSlide, IAdminHeroSlideRequest } from '../admin.service';

const IMAGE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/;
const POSITION = /^(?:(?:100|[1-9]?\d)%|left|right|center|top|bottom)(?:\s+(?:(?:100|[1-9]?\d)%|left|right|center|top|bottom))?$/;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

@Component({
  standalone: false,
  selector: 'app-admin-hero',
  templateUrl: './hero.component.html',
  styleUrls: ['./hero.component.scss']
})
export class HeroComponent implements OnInit {
  readonly siteImg = environment.backendUrl.replace(/\/api\/?$/, '') + '/images/site/';

  items: IAdminHeroSlide[] = [];
  counts = { all: 0, active: 0, inactive: 0 };
  loading = true;
  saving = false;
  uploading = false;
  editingId: number | null = null;
  confirmId: number | null = null;
  movingId: number | null = null;
  form: FormGroup;

  constructor(
    private admin: AdminService,
    private fb: FormBuilder,
    private toast: ToastrService,
    private cdr: ChangeDetectorRef
  ) {
    this.form = this.fb.group({
      image: ['', [Validators.required, Validators.pattern(IMAGE_NAME)]],
      alt: ['', [Validators.required, Validators.maxLength(200)]],
      position: ['50% 30%', [Validators.maxLength(40), Validators.pattern(POSITION)]],
      titleLight: ['نگاهت را', [Validators.required, Validators.maxLength(80)]],
      titleAccent: ['قاب بگیر', [Validators.required, Validators.maxLength(80)]],
      tagline: ['', [Validators.maxLength(100)]],
      subtitle: [DEFAULT_HERO_SUBTITLE, [Validators.maxLength(400)]],
      sortOrder: [1, [Validators.required, Validators.min(0), Validators.max(9999)]],
      isActive: [true]
    });
  }

  get editingItem(): IAdminHeroSlide | null {
    return this.editingId ? this.items.find((x) => x.id === this.editingId) || null : null;
  }

  get formImage(): string {
    return String(this.form.get('image')?.value || '').trim();
  }

  get previewUrl(): string {
    const img = this.formImage;
    if (!img || !IMAGE_NAME.test(img)) return '';
    return this.siteImg + img;
  }

  ngOnInit(): void {
    this.load();
  }

  private refresh(): void {
    this.cdr.detectChanges();
  }

  private nextSortOrder(): number {
    return this.items.reduce((max, x) => Math.max(max, x.sortOrder || 0), 0) + 1;
  }

  load(): void {
    this.loading = true;
    this.refresh();
    this.admin.getHeroSlides().subscribe({
      next: (res) => {
        this.items = res.items || [];
        this.counts = res.counts || { all: this.items.length, active: 0, inactive: 0 };
        if (!this.editingId) {
          this.form.patchValue({ sortOrder: this.nextSortOrder() }, { emitEvent: false });
        }
        this.loading = false;
        this.refresh();
      },
      error: () => {
        this.loading = false;
        this.refresh();
      }
    });
  }

  trackById(_: number, item: IAdminHeroSlide): number {
    return item.id;
  }

  resetForm(): void {
    this.editingId = null;
    this.form.reset({
      image: '',
      alt: '',
      position: '50% 30%',
      titleLight: 'نگاهت را',
      titleAccent: 'قاب بگیر',
      tagline: '',
      subtitle: DEFAULT_HERO_SUBTITLE,
      sortOrder: this.nextSortOrder(),
      isActive: true
    });
    this.form.markAsUntouched();
  }

  openEdit(item: IAdminHeroSlide): void {
    this.editingId = item.id;
    this.form.reset({
      image: item.image,
      alt: item.alt,
      position: item.position || '50% 30%',
      titleLight: item.titleLight,
      titleAccent: item.titleAccent,
      tagline: item.tagline || '',
      subtitle: item.subtitle || '',
      sortOrder: item.sortOrder,
      isActive: item.isActive
    });
    this.form.markAsUntouched();
    this.refresh();
  }

  cancelEdit(): void {
    this.resetForm();
    this.refresh();
  }

  fieldInvalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.invalid && c.touched;
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    if (!file || this.uploading) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      this.toast.error('حجم تصویر نباید بیشتر از ۵ مگابایت باشد');
      input.value = '';
      return;
    }
    this.uploading = true;
    this.refresh();
    this.admin.uploadHeroImage(file).subscribe({
      next: (res) => {
        this.uploading = false;
        input.value = '';
        this.form.patchValue({ image: res.image });
        this.form.get('image')?.markAsDirty();
        this.form.get('image')?.markAsTouched();
        this.toast.success('تصویر با موفقیت بارگذاری شد');
        this.refresh();
      },
      error: () => {
        this.uploading = false;
        input.value = '';
        this.refresh();
      }
    });
  }

  submit(): void {
    if (this.saving || this.uploading) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.refresh();
      return;
    }
    const raw = this.form.getRawValue();
    const body: IAdminHeroSlideRequest = {
      image: String(raw.image || '').trim(),
      alt: String(raw.alt || '').trim(),
      position: String(raw.position || '').trim(),
      titleLight: String(raw.titleLight || '').trim(),
      titleAccent: String(raw.titleAccent || '').trim(),
      tagline: String(raw.tagline || '').trim(),
      subtitle: String(raw.subtitle || '').trim(),
      sortOrder: Number(raw.sortOrder) || 0,
      isActive: !!raw.isActive
    };
    const isEdit = !!this.editingId;
    this.saving = true;
    this.refresh();
    const request$ = isEdit
      ? this.admin.updateHeroSlide(this.editingId!, body)
      : this.admin.createHeroSlide(body);
    request$.subscribe({
      next: () => {
        this.saving = false;
        this.toast.success(isEdit ? 'اسلاید ویرایش شد' : 'اسلاید جدید اضافه شد');
        this.resetForm();
        this.load();
      },
      error: () => {
        this.saving = false;
        this.refresh();
      }
    });
  }

  move(item: IAdminHeroSlide, direction: -1 | 1): void {
    if (this.movingId !== null) return;
    const index = this.items.findIndex((x) => x.id === item.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= this.items.length) return;
    const ids = this.items.map((x) => x.id);
    const tmp = ids[index];
    ids[index] = ids[target];
    ids[target] = tmp;
    this.movingId = item.id;
    this.refresh();
    this.admin.reorderHeroSlides(ids).subscribe({
      next: () => {
        this.movingId = null;
        this.toast.success('ترتیب اسلایدها به‌روزرسانی شد');
        this.load();
      },
      error: () => {
        this.movingId = null;
        this.refresh();
      }
    });
  }

  confirmDelete(item: IAdminHeroSlide): void {
    this.confirmId = item.id;
    this.refresh();
  }

  cancelDelete(): void {
    this.confirmId = null;
    this.refresh();
  }

  deleteItem(item: IAdminHeroSlide): void {
    this.admin.deleteHeroSlide(item.id).subscribe({
      next: () => {
        this.confirmId = null;
        this.toast.success('اسلاید حذف شد');
        if (this.editingId === item.id) this.resetForm();
        this.load();
      },
      error: () => {
        this.confirmId = null;
        this.refresh();
      }
    });
  }
}
