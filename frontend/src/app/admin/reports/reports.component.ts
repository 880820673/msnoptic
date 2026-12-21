import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import {
  AdminReportRange,
  AdminService,
  IAdminFinancialReport,
  orderStatusClass,
  orderStatusLabel
} from '../admin.service';

@Component({
  standalone: false,
  selector: 'app-admin-reports',
  templateUrl: './reports.component.html',
  styleUrls: ['./reports.component.scss']
})
export class ReportsComponent implements OnInit {
  report: IAdminFinancialReport | null = null;
  loading = true;
  range: AdminReportRange = 'all';
  monthlyMax = 1;
  statusMax = 1;
  deliveryMax = 1;

  ranges: { value: AdminReportRange; label: string }[] = [
    { value: 'all', label: 'همهٔ زمان‌ها' },
    { value: 'today', label: 'امروز' },
    { value: '7d', label: '۷ روز اخیر' },
    { value: '30d', label: '۳۰ روز اخیر' },
    { value: 'month', label: 'این ماه' },
    { value: 'year', label: 'امسال' }
  ];

  constructor(private admin: AdminService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.load();
  }

  private refresh(): void {
    this.cdr.detectChanges();
  }

  load(): void {
    this.loading = true;
    this.refresh();
    this.admin.getFinancialReport(this.range).subscribe({
      next: (res) => {
        this.report = res;
        this.monthlyMax = Math.max(1, ...res.monthly.map((m) => m.revenue || 0));
        this.statusMax = Math.max(1, ...res.byStatus.map((s) => s.count || 0));
        this.deliveryMax = Math.max(1, ...res.byDelivery.map((d) => d.count || 0));
        this.loading = false;
        this.refresh();
      },
      error: () => {
        this.loading = false;
        this.refresh();
      }
    });
  }

  changeRange(range: AdminReportRange): void {
    if (this.range === range) return;
    this.range = range;
    this.load();
  }

  barWidth(value: number, max: number): number {
    if (!value || value <= 0 || max <= 0) return 0;
    return Math.max(3, Math.min(100, Math.round((value / max) * 100)));
  }

  statusLabel(status: number): string {
    return orderStatusLabel(status);
  }

  statusClass(status: number): string {
    return orderStatusClass(status);
  }

  rangeLabel(): string {
    return this.ranges.find((r) => r.value === this.range)?.label || '';
  }

  trackByKey(index: number, item: any): string | number {
    return item?.key ?? item?.code ?? item?.id ?? item?.productId ?? item?.status ?? index;
  }
}
