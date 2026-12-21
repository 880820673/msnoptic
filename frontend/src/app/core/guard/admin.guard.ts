import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivate, CanLoad, Route, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { first, map, Observable } from 'rxjs';
import { AccountService } from 'src/app/account/account.service';

@Injectable({
  providedIn: 'root'
})
export class AdminGuard implements CanActivate, CanLoad {
  constructor(private accountService: AccountService, private toast: ToastrService, private router: Router) {}

  private check(returnUrl: string): Observable<boolean | UrlTree> {
    return this.accountService.currentUser$.pipe(
      first(),
      map((user) => {
        if (user?.roles?.includes('Admin')) {
          return true;
        }
        if (user) {
          this.toast.error('شما دسترسی به پنل مدیریت را ندارید');
          this.router.navigateByUrl('/');
          return false;
        }
        this.toast.error('برای ورود به پنل مدیریت ابتدا وارد حساب مدیر شوید');
        this.router.navigate(['/account/login'], { queryParams: { returnUrl: returnUrl || '/admin' } });
        return false;
      })
    );
  }

  canLoad(route: Route): Observable<boolean | UrlTree> {
    return this.check(route.path ? `/${route.path}` : '/admin');
  }

  canActivate(_route: ActivatedRouteSnapshot, state: RouterStateSnapshot): Observable<boolean | UrlTree> {
    return this.check(state.url || '/admin');
  }
}
