import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { AdminService, IAdminDashboard, orderStatusClass, orderStatusLabel } from '../admin.service';

@Component({
  standalone: false,
  selector: 'app-admin-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss']
})
export class DashboardComponent implements OnInit {
  data: IAdminDashboard | null = null;
  loading = true;

  constructor(private admin: AdminService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.admin.getDashboard().subscribe({
      next: (res) => {
        this.data = res;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  statusLabel(status: number): string {
    return orderStatusLabel(status);
  }

  statusClass(status: number): string {
    return orderStatusClass(status);
  }
}
