import { ChangeDetectorRef, Component, DestroyRef, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ToastrService } from 'ngx-toastr';
import { AccountService } from '../../account/account.service';
import { AdminService, IAdminUser } from '../admin.service';

@Component({
  standalone: false,
  selector: 'app-admin-users',
  templateUrl: './users.component.html',
  styleUrls: ['./users.component.scss']
})
export class UsersComponent implements OnInit {
  users: IAdminUser[] = [];
  loading = true;
  savingId: string | null = null;
  search = '';
  currentUserPhone = '';

  constructor(
    private admin: AdminService,
    private toast: ToastrService,
    private cdr: ChangeDetectorRef,
    accountService: AccountService,
    destroyRef: DestroyRef
  ) {
    accountService.currentUser$.pipe(takeUntilDestroyed(destroyRef)).subscribe((user) => {
      this.currentUserPhone = user?.userName || '';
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
    this.admin.getUsers(this.search.trim()).subscribe({
      next: (res) => {
        this.users = res;
        this.loading = false;
        this.refresh();
      },
      error: () => {
        this.loading = false;
        this.refresh();
      }
    });
  }

  applySearch(): void {
    this.load();
  }

  clearSearch(): void {
    this.search = '';
    this.load();
  }

  isAdmin(user: IAdminUser): boolean {
    return !!user.roles?.includes('Admin');
  }

  changeRole(user: IAdminUser, role: 'Admin' | 'User'): void {
    if (this.savingId) return;
    this.savingId = user.id;
    this.admin.updateUserRole(user.id, role).subscribe({
      next: (res) => {
        user.roles = res.roles;
        this.savingId = null;
        this.toast.success(role === 'Admin' ? 'کاربر به مدیر ارتقا یافت' : 'نقش کاربر به کاربر عادی تغییر کرد');
        this.refresh();
      },
      error: () => {
        this.savingId = null;
        this.refresh();
      }
    });
  }
}
