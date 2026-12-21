import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AdminComponent } from './admin.component';
import { DashboardComponent } from './dashboard/dashboard.component';
import { ProductsComponent } from './products/products.component';
import { TaxonomyComponent } from './taxonomy/taxonomy.component';
import { OrdersComponent } from './orders/orders.component';
import { UsersComponent } from './users/users.component';

const routes: Routes = [
  {
    path: '',
    component: AdminComponent,
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: DashboardComponent, title: 'داشبورد مدیریت | عینک مهندس' },
      { path: 'products', component: ProductsComponent, title: 'مدیریت محصولات | عینک مهندس' },
      { path: 'brands', component: TaxonomyComponent, data: { kind: 'brands' }, title: 'مدیریت برندها | عینک مهندس' },
      { path: 'types', component: TaxonomyComponent, data: { kind: 'types' }, title: 'مدیریت دسته‌بندی‌ها | عینک مهندس' },
      { path: 'orders', component: OrdersComponent, title: 'مدیریت سفارش‌ها | عینک مهندس' },
      { path: 'users', component: UsersComponent, title: 'مدیریت کاربران | عینک مهندس' }
    ]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class AdminRoutingModule {}
