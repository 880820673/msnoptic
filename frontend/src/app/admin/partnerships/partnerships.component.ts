import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import {
  AdminPartnershipStatus,
  AdminService,
  IAdminPartnership,
  IAdminPartnershipCounts,
  PARTNERSHIP_STATUSES,
  partnershipStatusClass,
  partnershipStatusLabel
} from '../admin.service';

@Component({
  standalone: false,
  selector: 'app-admin-partnerships',
  templateUrl: './partnerships.component.html',
  styleUrls: ['./partnerships.component.scss']
})
export class PartnershipsComponent implements OnInit {
  items: IAdminPartnership[] = [];
  counts: IAdminPartnershipCounts = { all: 0, new: 0, inprogress: 0, approved: 0, rejected: 0 };
  loading = true;
  saving = false;
  search = '';
  statusFilter: AdminPartnershipStatus = 'all';
  confirmId: number | null = null;
  editTarget: IAdminPartnership | null = null;
  form: FormGroup;
  statuses = PARTNERSHIP_STATUSES;

  tabs: { value: AdminPartnershipStatus; label: string }[] = [
    { value: 'all', label: 'همه' },
    { value: 'new', label: 'جدید' },
    { value: 'inprogress', label: 'در حال بررسی' },
    { value: 'approved', label: 'تأیید شده' },
    { value: 'rejected', label: 'رد شده' }
  ];

  constructor(
    private admin: AdminService,
    private fb: FormBuilder,
    private toast: ToastrService,
    private cdr: ChangeDetectorRef
  ) {
    this.form = this.fb.group({
      status: [1, [Validators.required]],
      adminNote: ['', [Validators.maxLength(1000)]]
    });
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
    this.admin.getPartnerships(this.statusFilter, this.search.trim()).subscribe({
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

  countFor(status: AdminPartnershipStatus): number {
    return this.counts[status] ?? 0;
  }

  changeStatus(status: AdminPartnershipStatus): void {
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

  trackById(_: number, item: IAdminPartnership): number {
    return item.id;
  }

  statusLabel(status: number): string {
    return partnershipStatusLabel(status);
  }

  statusClass(status: number): string {
    return partnershipStatusClass(status);
  }

  openEdit(item: IAdminPartnership): void {
    this.editTarget = item;
    this.form.reset({
      status: item.status,
      adminNote: item.adminNote || ''
    });
    this.form.markAsUntouched();
    this.refresh();
  }

  closeEdit(): void {
    if (this.saving) return;
    this.editTarget = null;
    this.refresh();
  }

  fieldInvalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.invalid && c.touched;
  }

  submit(): void {
    if (this.saving || !this.editTarget) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.refresh();
      return;
    }
    const raw = this.form.getRawValue();
    const target = this.editTarget;
    this.saving = true;
    this.refresh();
    this.admin
      .updatePartnership(target.id, {
        status: Number(raw.status),
        adminNote: String(raw.adminNote || '').trim()
      })
      .subscribe({
        next: () => {
          this.saving = false;
          this.editTarget = null;
          this.toast.success('درخواست همکاری به‌روزرسانی شد');
          this.load();
        },
        error: () => {
          this.saving = false;
          this.refresh();
        }
      });
  }

  confirmDelete(item: IAdminPartnership): void {
    this.confirmId = item.id;
    this.refresh();
  }

  cancelDelete(): void {
    this.confirmId = null;
    this.refresh();
  }

  deleteItem(item: IAdminPartnership): void {
    this.admin.deletePartnership(item.id).subscribe({
      next: () => {
        this.confirmId = null;
        this.toast.success('درخواست همکاری حذف شد');
        if (this.editTarget?.id === item.id) this.editTarget = null;
        this.load();
      },
      error: () => {
        this.confirmId = null;
        this.refresh();
      }
    });
  }
}
