import { ChangeDetectorRef, Component, DestroyRef, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ToastrService } from 'ngx-toastr';
import { AccountService } from '../../account/account.service';
import { AdminService, AdminUserRoleFilter, IAdminUser, IAdminUserCounts } from '../admin.service';

@Component({
  standalone: false,
  selector: 'app-admin-users',
  templateUrl: './users.component.html',
  styleUrls: ['./users.component.scss']
})
export class UsersComponent implements OnInit {
  users: IAdminUser[] = [];
  counts: IAdminUserCounts = { all: 0, admin: 0, user: 0 };
  loading = true;
  savingId: string | null = null;
  search = '';
  role: AdminUserRoleFilter = 'all';
  currentUserPhone = '';
  tabs: { value: AdminUserRoleFilter; label: string }[] = [
    { value: 'all', label: 'همه' },
    { value: 'admin', label: 'مدیران' },
    { value: 'user', label: 'کاربران عادی' }
  ];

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
    this.refresh();
    this.admin.getUsers(this.search.trim(), this.role).subscribe({
      next: (res) => {
        this.users = res.items;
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

  changeRoleFilter(role: AdminUserRoleFilter): void {
    if (this.role === role) return;
    this.role = role;
    this.load();
  }

  applySearch(): void {
    this.load();
  }

  clearSearch(): void {
    this.search = '';
    this.role = 'all';
    this.load();
  }

  isAdmin(user: IAdminUser): boolean {
    return !!user.roles?.includes('Admin');
  }

  isSelf(user: IAdminUser): boolean {
    return this.isAdmin(user) && !!this.currentUserPhone && user.phoneNumber === this.currentUserPhone;
  }

  roleValue(user: IAdminUser): 'Admin' | 'User' {
    return this.isAdmin(user) ? 'Admin' : 'User';
  }

  onRoleChange(user: IAdminUser, role: 'Admin' | 'User'): void {
    if (this.savingId || role === this.roleValue(user)) return;
    this.savingId = user.id;
    this.refresh();
    this.admin.updateUserRole(user.id, role).subscribe({
      next: (res) => {
        user.roles = res.roles;
        this.savingId = null;
        this.toast.success(role === 'Admin' ? 'کاربر به مدیر ارتقا یافت' : 'نقش کاربر به کاربر عادی تغییر کرد');
        this.load();
      },
      error: () => {
        this.savingId = null;
        this.refresh();
      }
    });
  }

  trackById(_: number, user: IAdminUser): string {
    return user.id;
  }
}
