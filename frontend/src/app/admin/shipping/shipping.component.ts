import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import {
  AdminService,
  IAdminDeliveryMethod,
  IAdminDeliveryMethodRequest
} from '../admin.service';

@Component({
  standalone: false,
  selector: 'app-admin-shipping',
  templateUrl: './shipping.component.html',
  styleUrls: ['./shipping.component.scss']
})
export class ShippingComponent implements OnInit {
  items: IAdminDeliveryMethod[] = [];
  loading = true;
  saving = false;
  editingId: number | null = null;
  confirmId: number | null = null;
  form: FormGroup;

  constructor(
    private admin: AdminService,
    private fb: FormBuilder,
    private toast: ToastrService,
    private cdr: ChangeDetectorRef
  ) {
    this.form = this.fb.group({
      shortName: ['', [Validators.required, Validators.maxLength(80)]],
      deliveryTime: ['', [Validators.required, Validators.maxLength(80)]],
      description: ['', [Validators.maxLength(500)]],
      price: [0, [Validators.required, Validators.min(0), Validators.max(100000000)]],
      isActive: [true]
    });
  }

  get editingItem(): IAdminDeliveryMethod | null {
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
    this.admin.getDeliveryMethodsAdmin().subscribe({
      next: (res) => {
        this.items = res.items;
        this.loading = false;
        this.refresh();
      },
      error: () => {
        this.loading = false;
        this.refresh();
      }
    });
  }

  trackById(_: number, item: IAdminDeliveryMethod): number {
    return item.id;
  }

  resetForm(): void {
    this.editingId = null;
    this.form.reset({
      shortName: '',
      deliveryTime: '',
      description: '',
      price: 0,
      isActive: true
    });
    this.form.markAsUntouched();
  }

  openEdit(item: IAdminDeliveryMethod): void {
    this.editingId = item.id;
    this.form.reset({
      shortName: item.shortName,
      deliveryTime: item.deliveryTime,
      description: item.description || '',
      price: item.price,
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
    const body: IAdminDeliveryMethodRequest = {
      shortName: String(raw.shortName || '').trim(),
      deliveryTime: String(raw.deliveryTime || '').trim(),
      description: String(raw.description || '').trim(),
      price: Number(raw.price) || 0,
      isActive: !!raw.isActive
    };
    const isEdit = !!this.editingId;
    this.saving = true;
    this.refresh();
    const request$ = isEdit
      ? this.admin.updateDeliveryMethod(this.editingId!, body)
      : this.admin.createDeliveryMethod(body);
    request$.subscribe({
      next: () => {
        this.saving = false;
        this.toast.success(isEdit ? 'روش ارسال ویرایش شد' : 'روش ارسال جدید اضافه شد');
        this.resetForm();
        this.load();
      },
      error: () => {
        this.saving = false;
        this.refresh();
      }
    });
  }

  confirmDelete(item: IAdminDeliveryMethod): void {
    this.confirmId = item.id;
    this.refresh();
  }

  cancelDelete(): void {
    this.confirmId = null;
    this.refresh();
  }

  deleteItem(item: IAdminDeliveryMethod): void {
    this.admin.deleteDeliveryMethod(item.id).subscribe({
      next: () => {
        this.confirmId = null;
        this.toast.success('روش ارسال حذف شد');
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
