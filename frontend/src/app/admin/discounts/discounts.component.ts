import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import {
  AdminDiscountStatus,
  AdminService,
  IAdminDiscount,
  IAdminDiscountCounts,
  IAdminDiscountRequest
} from '../admin.service';

@Component({
  standalone: false,
  selector: 'app-admin-discounts',
  templateUrl: './discounts.component.html',
  styleUrls: ['./discounts.component.scss']
})
export class DiscountsComponent implements OnInit {
  items: IAdminDiscount[] = [];
  counts: IAdminDiscountCounts = { all: 0, active: 0, inactive: 0, expired: 0 };
  loading = true;
  saving = false;
  search = '';
  statusFilter: AdminDiscountStatus = 'all';
  editingId: number | null = null;
  confirmId: number | null = null;
  form: FormGroup;

  tabs: { value: AdminDiscountStatus; label: string }[] = [
    { value: 'all', label: 'همه' },
    { value: 'active', label: 'فعال' },
    { value: 'inactive', label: 'غیرفعال' },
    { value: 'expired', label: 'منقضی یا تکمیل‌شده' }
  ];

  constructor(
    private admin: AdminService,
    private fb: FormBuilder,
    private toast: ToastrService,
    private cdr: ChangeDetectorRef
  ) {
    this.form = this.fb.group({
      code: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9_-]{3,30}$/)]],
      description: ['', [Validators.maxLength(300)]],
      type: [1, [Validators.required]],
      amount: [null, [Validators.required, Validators.min(1)]],
      minOrderAmount: [0, [Validators.required, Validators.min(0), Validators.max(1000000000)]],
      maxUses: [null, [Validators.min(1), Validators.max(1000000)]],
      startsAt: [''],
      endsAt: [''],
      isActive: [true]
    });
  }

  get isPercentage(): boolean {
    return Number(this.form.get('type')?.value) === 1;
  }

  get editingItem(): IAdminDiscount | null {
    return this.editingId ? this.items.find((x) => x.id === this.editingId) || null : null;
  }

  ngOnInit(): void {
    this.load();
  }

  private refresh(): void {
    this.cdr.detectChanges();
  }

  load(): void {
    this.loading = true;
    this.refresh();
    this.admin.getDiscounts(this.statusFilter, this.search.trim()).subscribe({
      next: (res) => {
        this.items = res.items;
        this.counts = res.counts;
        this.loading = false;
        this.refresh();
      },
      error: () => {
        this.loading = false;
        this.refresh();
      }
    });
  }

  countFor(status: AdminDiscountStatus): number {
    return this.counts[status] ?? 0;
  }

  changeStatus(status: AdminDiscountStatus): void {
    if (this.statusFilter === status) return;
    this.statusFilter = status;
    this.confirmId = null;
    this.load();
  }

  applySearch(): void {
    this.confirmId = null;
    this.load();
  }

  clearFilters(): void {
    this.search = '';
    this.statusFilter = 'all';
    this.confirmId = null;
    this.load();
  }

  trackById(_: number, item: IAdminDiscount): number {
    return item.id;
  }

  stateLabel(state: string): string {
    if (state === 'active') return 'فعال';
    if (state === 'inactive') return 'غیرفعال';
    return 'منقضی / تکمیل‌شده';
  }

  stateClass(state: string): string {
    if (state === 'active') return 'ok';
    if (state === 'inactive') return 'off';
    return 'muted';
  }

  resetForm(): void {
    this.editingId = null;
    this.form.reset({
      code: '',
      description: '',
      type: 1,
      amount: null,
      minOrderAmount: 0,
      maxUses: null,
      startsAt: '',
      endsAt: '',
      isActive: true
    });
    this.form.markAsUntouched();
  }

  openEdit(item: IAdminDiscount): void {
    this.editingId = item.id;
    this.form.reset({
      code: item.code,
      description: item.description || '',
      type: item.type,
      amount: item.amount,
      minOrderAmount: item.minOrderAmount,
      maxUses: item.maxUses ?? null,
      startsAt: this.toLocalInput(item.startsAt),
      endsAt: this.toLocalInput(item.endsAt),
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

  submit(): void {
    if (this.saving) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.refresh();
      return;
    }
    const raw = this.form.getRawValue();
    const type = Number(raw.type);
    const amount = Number(raw.amount);
    if (type === 1 && amount > 100) {
      this.toast.error('درصد تخفیف نمی‌تواند بیشتر از ۱۰۰ باشد');
      return;
    }
    const startsAt = raw.startsAt ? this.toApiDate(String(raw.startsAt)) : null;
    const endsAt = raw.endsAt ? this.toApiDate(String(raw.endsAt)) : null;
    if (startsAt && endsAt && endsAt <= startsAt) {
      this.toast.error('تاریخ پایان باید بعد از تاریخ شروع باشد');
      return;
    }
    const body: IAdminDiscountRequest = {
      code: String(raw.code || '').trim().toUpperCase(),
      description: String(raw.description || '').trim(),
      type,
      amount,
      minOrderAmount: Number(raw.minOrderAmount) || 0,
      maxUses: raw.maxUses === null || raw.maxUses === undefined || raw.maxUses === '' ? null : Number(raw.maxUses),
      startsAt,
      endsAt,
      isActive: !!raw.isActive
    };
    const isEdit = !!this.editingId;
    this.saving = true;
    this.refresh();
    const request$ = isEdit
      ? this.admin.updateDiscount(this.editingId!, body)
      : this.admin.createDiscount(body);
    request$.subscribe({
      next: () => {
        this.saving = false;
        this.toast.success(isEdit ? 'کد تخفیف ویرایش شد' : 'کد تخفیف جدید ساخته شد');
        this.resetForm();
        this.load();
      },
      error: () => {
        this.saving = false;
        this.refresh();
      }
    });
  }

  confirmDelete(item: IAdminDiscount): void {
    this.confirmId = item.id;
    this.refresh();
  }

  cancelDelete(): void {
    this.confirmId = null;
    this.refresh();
  }

  deleteItem(item: IAdminDiscount): void {
    this.admin.deleteDiscount(item.id).subscribe({
      next: () => {
        this.confirmId = null;
        this.toast.success('کد تخفیف حذف شد');
        if (this.editingId === item.id) this.resetForm();
        this.load();
      },
      error: () => {
        this.confirmId = null;
        this.refresh();
      }
    });
  }

  private toLocalInput(value?: string | null): string {
    return value ? value.substring(0, 16) : '';
  }

  private toApiDate(value: string): string {
    return value.length === 16 ? `${value}:00` : value;
  }
}
