import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AdminComponent } from './admin.component';
import { DashboardComponent } from './dashboard/dashboard.component';
import { ProductsComponent } from './products/products.component';
import { ProductEditorComponent } from './product-editor/product-editor.component';
import { TaxonomyComponent } from './taxonomy/taxonomy.component';
import { OrdersComponent } from './orders/orders.component';
import { OrderDetailComponent } from './orders/order-detail.component';
import { UsersComponent } from './users/users.component';
import { ReviewsComponent } from './reviews/reviews.component';
import { DiscountsComponent } from './discounts/discounts.component';
import { ShippingComponent } from './shipping/shipping.component';
import { PartnershipsComponent } from './partnerships/partnerships.component';
import { SettingsComponent } from './settings/settings.component';
import { ReportsComponent } from './reports/reports.component';
import { HeroComponent } from './hero/hero.component';
import { LensCatalogComponent } from './lens-catalog/lens-catalog.component';

const routes: Routes = [
  {
    path: '',
    component: AdminComponent,
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: DashboardComponent, title: 'پیشخوان مدیریت | عینک مهندس' },
      { path: 'products', component: ProductsComponent, title: 'همهٔ محصولات | عینک مهندس' },
      { path: 'products/new', component: ProductEditorComponent, data: { mode: 'new' }, title: 'افزودن محصول جدید | عینک مهندس' },
      { path: 'products/:id/edit', component: ProductEditorComponent, data: { mode: 'edit' }, title: 'ویرایش محصول | عینک مهندس' },
      { path: 'brands', component: TaxonomyComponent, data: { kind: 'brands' }, title: 'برندها | عینک مهندس' },
      { path: 'types', component: TaxonomyComponent, data: { kind: 'types' }, title: 'دسته‌بندی‌ها | عینک مهندس' },
      { path: 'orders', component: OrdersComponent, title: 'سفارش‌ها | عینک مهندس' },
      { path: 'orders/:id', component: OrderDetailComponent, title: 'جزئیات سفارش | عینک مهندس' },
      { path: 'users', component: UsersComponent, title: 'کاربران | عینک مهندس' },
      { path: 'reviews', component: ReviewsComponent, title: 'نظرات کاربران | عینک مهندس' },
      { path: 'discounts', component: DiscountsComponent, title: 'کدهای تخفیف | عینک مهندس' },
      { path: 'shipping', component: ShippingComponent, title: 'روش‌های ارسال | عینک مهندس' },
      { path: 'partnerships', component: PartnershipsComponent, title: 'همکاری با برندها | عینک مهندس' },
      { path: 'settings', component: SettingsComponent, title: 'تنظیمات سایت | عینک مهندس' },
      { path: 'reports', component: ReportsComponent, title: 'گزارش‌های مالی | عینک مهندس' }
      ,
      { path: 'hero', component: HeroComponent, title: 'مدیریت اسلایدشو | عینک مهندس' },
      { path: 'lens-catalog', component: LensCatalogComponent, title: 'مدیریت لنزهای رنگی | عینک مهندس' }
    ]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class AdminRoutingModule {}
