import { ServerErrorComponent } from './core/layers/server-error/server-error.component';
import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { NotFoundComponent } from './core/layers/not-found/not-found.component';
import { AuthGuard } from './core/guard/auth.guard';
import { AdminGuard } from './core/guard/admin.guard';
import { TryOnComponent } from './try-on/try-on.component';

const routes: Routes = [
  {
    path: '',
    title: 'عینک مهندس | MSN Optic — فروشگاه آنلاین عینک با تست فریم مجازی',
    loadChildren: () => import('./home/home.module').then((x) => x.HomeModule),
    data: { breadcrumb: { skip: true } }
  },
  {
    path: 'profile',
    canLoad: [AuthGuard],
    title: 'حساب کاربری | عینک مهندس',
    loadChildren: () => import('./profile/profile.module').then((x) => x.ProfileModule),
    data: { breadcrumb: { skip: true } }
  },
  {
    path: 'account',
    title: 'ورود و عضویت | عینک مهندس',
    loadChildren: () => import('./account/account.module').then((x) => x.AccountModule),
    data: { breadcrumb: { skip: true } }
  },
  {
    path: 'checkout',
    title: 'تکمیل خرید | عینک مهندس',
    loadChildren: () => import('./checkout/checkout.module').then((x) => x.CheckoutModule),
    data: { breadcrumb: 'تکمیل خرید' }
  },
  {
    path: 'basket',
    title: 'سبد خرید | عینک مهندس',
    loadChildren: () => import('./basket/basket.module').then((x) => x.BasketModule),
    data: { breadcrumb: 'سبد خرید' }
  },
  {
    path: 'try-on',
    title: 'تست فریم مجازی | عینک مهندس',
    component: TryOnComponent,
    data: { breadcrumb: 'تست فریم مجازی' }
  },
  {
    path: 'lenses',
    title: 'کاتالوگ لنز رنگی | عینک مهندس',
    loadComponent: () => import('./lenses/catalog/lens-catalog.component').then((m) => m.LensCatalogComponent),
    data: { breadcrumb: 'لنز رنگی' }
  },
  {
    path: 'lenses/try-on',
    title: 'تست مجازی لنز رنگی | عینک مهندس',
    loadComponent: () => import('./lens-poc/lens-poc.component').then((m) => m.LensPocComponent),
    data: { breadcrumb: 'تست مجازی لنز رنگی', publicTryOn: true }
  },
  {
    path: 'lenses/:slug',
    title: 'جزئیات لنز رنگی | عینک مهندس',
    loadComponent: () => import('./lenses/detail/lens-detail.component').then((m) => m.LensDetailComponent),
    data: { breadcrumb: 'جزئیات لنز رنگی' }
  },
  {
    // Phase 1 lens try-on PoC (standalone, no nav link, no backend/DB dependency).
    path: 'dev/lens-poc',
    title: 'آزمایشگاه مجازی لنز (فاز ۱) | عینک مهندس',
    loadComponent: () => import('./lens-poc/lens-poc.component').then((m) => m.LensPocComponent),
    data: { breadcrumb: { skip: true } }
  },
  {
    path: 'admin',
    canLoad: [AdminGuard],
    canActivate: [AdminGuard],
    title: 'پنل مدیریت | عینک مهندس',
    loadChildren: () => import('./admin/admin.module').then((x) => x.AdminModule),
    data: { breadcrumb: { skip: true } }
  },
  {
    path: 'shop',
    title: 'فروشگاه عینک | عینک مهندس',
    loadChildren: () => import('./shop/shop.module').then((x) => x.ShopModule),
    data: { breadcrumb: 'فروشگاه عینک' }
  },
  {
    path: 'notFound',
    component: NotFoundComponent,
    data: { breadcrumb: 'صفحه پیدا نشد' }
  },
  {
    path: 'serverError',
    component: ServerErrorComponent,
    data: { breadcrumb: 'خطای سرور' }
  },
  {
    path: '**',
    title: 'صفحه پیدا نشد | عینک مهندس',
    component: NotFoundComponent
  }
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, {
      anchorScrolling: 'enabled',
      scrollPositionRestoration: 'enabled',
      // keep anchored sections clear of the fixed header (announce bar 30px + nav 74px + breathing room)
      scrollOffset: [0, 112]
    })
  ],
  exports: [RouterModule]
})
export class AppRoutingModule {}
