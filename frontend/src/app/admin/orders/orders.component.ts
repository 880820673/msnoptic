import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import {
  AdminService,
  IAdminOrder,
  IAdminOrderCounts,
  ORDER_STATUSES,
  orderStatusClass,
  orderStatusLabel
} from '../admin.service';

@Component({
  standalone: false,
  selector: 'app-admin-orders',
  templateUrl: './orders.component.html',
  styleUrls: ['./orders.component.scss']
})
export class OrdersComponent implements OnInit {
  orders: IAdminOrder[] = [];
  counts: IAdminOrderCounts = { all: 0 };
  loading = true;
  search = '';
  statusFilter: number | null = null;
  tabs: { value: number | null; label: string }[] = [
    { value: null, label: 'همه' },
    ...ORDER_STATUSES.map((s) => ({ value: s.value as number | null, label: s.label }))
  ];

  constructor(private admin: AdminService, private toast: ToastrService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.load();
  }

  private refresh(): void {
    this.cdr.detectChanges();
  }

  load(): void {
    this.loading = true;
    this.refresh();
    this.admin.getOrders(this.statusFilter, this.search.trim()).subscribe({
      next: (res) => {
        this.orders = res.items;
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

  countFor(value: number | null): number {
    return this.counts[value === null ? 'all' : String(value)] ?? 0;
  }

  changeStatus(value: number | null): void {
    if (this.statusFilter === value) return;
    this.statusFilter = value;
    this.load();
  }

  applySearch(): void {
    this.load();
  }

  clearSearch(): void {
    this.search = '';
    this.statusFilter = null;
    this.load();
  }

  statusClass(status: number): string {
    return orderStatusClass(status);
  }

  statusLabel(status: number): string {
    return orderStatusLabel(status);
  }

  trackById(_: number, order: IAdminOrder): number {
    return order.id;
  }
}
