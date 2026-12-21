import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { AdminService, IAdminOrder, ORDER_STATUSES, orderStatusLabel } from '../admin.service';

@Component({
  standalone: false,
  selector: 'app-admin-orders',
  templateUrl: './orders.component.html',
  styleUrls: ['./orders.component.scss']
})
export class OrdersComponent implements OnInit {
  orders: IAdminOrder[] = [];
  loading = true;
  saving = false;
  statusFilter: number | null = null;
  search = '';
  statuses = ORDER_STATUSES;

  selected: IAdminOrder | null = null;
  editStatus = 1;
  editTracking = '';

  constructor(private admin: AdminService, private toast: ToastrService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.load();
  }

  private refresh(): void {
    this.cdr.detectChanges();
  }

  load(): void {
    this.loading = true;
    this.admin.getOrders(this.statusFilter ?? undefined, this.search.trim()).subscribe({
      next: (res) => {
        this.orders = res;
        this.loading = false;
        this.refresh();
      },
      error: () => {
        this.loading = false;
        this.refresh();
      }
    });
  }

  applyFilter(): void {
    this.load();
  }

  clearFilter(): void {
    this.statusFilter = null;
    this.search = '';
    this.load();
  }

  openOrder(order: IAdminOrder): void {
    this.selected = order;
    this.editStatus = order.status;
    this.editTracking = order.trackingCode || '';
  }

  closeOrder(): void {
    this.selected = null;
  }

  saveStatus(): void {
    if (!this.selected) return;
    this.saving = true;
    this.admin.updateOrderStatus(this.selected.id, Number(this.editStatus), this.editTracking).subscribe({
      next: (updated) => {
        this.saving = false;
        this.toast.success('وضعیت سفارش به‌روزرسانی شد');
        this.selected = updated;
        this.editStatus = updated.status;
        this.editTracking = updated.trackingCode || '';
        this.load();
      },
      error: () => {
        this.saving = false;
        this.refresh();
      }
    });
  }

  statusLabel(status: number): string {
    return orderStatusLabel(status);
  }

  statusClass(status: number): string {
    if (status === 2 || status === 4) return 'ok';
    if (status === 3 || status === 5) return 'off';
    return 'warn';
  }
}
