import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import {
  AdminReviewStatus,
  AdminService,
  IAdminReview,
  IAdminReviewCounts
} from '../admin.service';

@Component({
  standalone: false,
  selector: 'app-admin-reviews',
  templateUrl: './reviews.component.html',
  styleUrls: ['./reviews.component.scss']
})
export class ReviewsComponent implements OnInit {
  items: IAdminReview[] = [];
  counts: IAdminReviewCounts = { all: 0, pending: 0, approved: 0 };
  loading = true;
  search = '';
  statusFilter: AdminReviewStatus = 'all';
  busyId: number | null = null;
  confirmId: number | null = null;
  replyTarget: IAdminReview | null = null;
  saving = false;
  replyForm: FormGroup;
  stars = [1, 2, 3, 4, 5];

  tabs: { value: AdminReviewStatus; label: string }[] = [
    { value: 'all', label: 'همه' },
    { value: 'pending', label: 'در انتظار تأیید' },
    { value: 'approved', label: 'تأیید شده' }
  ];

  constructor(
    private admin: AdminService,
    private fb: FormBuilder,
    private toast: ToastrService,
    private cdr: ChangeDetectorRef
  ) {
    this.replyForm = this.fb.group({
      adminReply: ['', [Validators.maxLength(1000)]],
      isApproved: [false]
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
    this.admin.getReviews(this.statusFilter, this.search.trim()).subscribe({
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

  countFor(status: AdminReviewStatus): number {
    return this.counts[status] ?? 0;
  }

  changeStatus(status: AdminReviewStatus): void {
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

  trackById(_: number, item: IAdminReview): number {
    return item.id;
  }

  toggleApprove(item: IAdminReview): void {
    if (this.busyId) return;
    this.busyId = item.id;
    this.refresh();
    const wasApproved = item.isApproved;
    const request$ = wasApproved ? this.admin.unapproveReview(item.id) : this.admin.approveReview(item.id);
    request$.subscribe({
      next: () => {
        this.busyId = null;
        this.toast.success(wasApproved ? 'تأیید دیدگاه لغو شد' : 'دیدگاه تأیید و در صفحهٔ محصول نمایش داده می‌شود');
        this.load();
      },
      error: () => {
        this.busyId = null;
        this.refresh();
      }
    });
  }

  openReply(item: IAdminReview): void {
    this.replyTarget = item;
    this.replyForm.reset({
      adminReply: item.adminReply || '',
      isApproved: item.isApproved
    });
    this.replyForm.markAsUntouched();
    this.refresh();
  }

  closeReply(): void {
    if (this.saving) return;
    this.replyTarget = null;
    this.refresh();
  }

  fieldInvalid(name: string): boolean {
    const c = this.replyForm.get(name);
    return !!c && c.invalid && c.touched;
  }

  submitReply(): void {
    if (this.saving || !this.replyTarget) return;
    if (this.replyForm.invalid) {
      this.replyForm.markAllAsTouched();
      this.refresh();
      return;
    }
    const raw = this.replyForm.getRawValue();
    const target = this.replyTarget;
    this.saving = true;
    this.refresh();
    this.admin
      .updateReview(target.id, {
        adminReply: String(raw.adminReply || '').trim(),
        isApproved: !!raw.isApproved
      })
      .subscribe({
        next: () => {
          this.saving = false;
          this.replyTarget = null;
          this.toast.success('پاسخ مدیریت ذخیره شد');
          this.load();
        },
        error: () => {
          this.saving = false;
          this.refresh();
        }
      });
  }

  confirmDelete(item: IAdminReview): void {
    this.confirmId = item.id;
    this.refresh();
  }

  cancelDelete(): void {
    this.confirmId = null;
    this.refresh();
  }

  deleteItem(item: IAdminReview): void {
    this.admin.deleteReview(item.id).subscribe({
      next: () => {
        this.confirmId = null;
        this.toast.success('دیدگاه حذف شد');
        if (this.replyTarget?.id === item.id) this.replyTarget = null;
        this.load();
      },
      error: () => {
        this.confirmId = null;
        this.refresh();
      }
    });
  }
}
