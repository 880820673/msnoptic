import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { environment } from 'src/environments/environment';
import {
  AdminService,
  IAdminOrder,
  IAdminOrderItem,
  ORDER_STATUSES,
  orderStatusClass,
  orderStatusLabel
} from '../admin.service';

@Component({
  standalone: false,
  selector: 'app-admin-order-detail',
  templateUrl: './order-detail.component.html',
  styleUrls: ['./order-detail.component.scss']
})
export class OrderDetailComponent implements OnInit {
  order: IAdminOrder | null = null;
  loading = true;
  saving = false;
  editStatus = 1;
  editTracking = '';
  statuses = ORDER_STATUSES;
  orderId = 0;

  constructor(
    private admin: AdminService,
    private route: ActivatedRoute,
    private router: Router,
    private toast: ToastrService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const parsed = Number(this.route.snapshot.paramMap.get('id'));
    this.orderId = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    if (!this.orderId) {
      this.loading = false;
      return;
    }
    this.load();
  }

  private refresh(): void {
    this.cdr.detectChanges();
  }

  load(): void {
    this.loading = true;
    this.refresh();
    this.admin.getOrder(this.orderId).subscribe({
      next: (order) => {
        this.applyOrder(order);
        this.loading = false;
        this.refresh();
      },
      error: () => {
        this.loading = false;
        this.refresh();
      }
    });
  }

  private applyOrder(order: IAdminOrder): void {
    this.order = order;
    this.editStatus = order.status;
    this.editTracking = order.trackingCode || '';
  }

  statusClass(status: number): string {
    return orderStatusClass(status);
  }

  statusLabel(status: number): string {
    return orderStatusLabel(status);
  }

  itemTotal(item: { price: number; quantity: number }): number {
    return item.price * item.quantity;
  }

  itemImage(item: IAdminOrderItem): string {
    const pic = (item.pictureUrl || '').trim();
    if (!pic) return '';
    if (/^https?:\/\//i.test(pic)) return pic;
    const url = environment.backendUrl || '';
    return url.replace(/\/api\/?$/, '/images/products/') + pic;
  }

  save(): void {
    if (this.saving || !this.order) return;
    this.saving = true;
    this.refresh();
    this.admin.updateOrderStatus(this.order.id, Number(this.editStatus), this.editTracking.trim()).subscribe({
      next: (updated) => {
        this.saving = false;
        this.applyOrder(updated);
        this.toast.success('وضعیت سفارش به‌روزرسانی شد');
        this.refresh();
      },
      error: () => {
        this.saving = false;
        this.refresh();
      }
    });
  }

  back(): void {
    this.router.navigate(['/admin/orders']);
  }
}
