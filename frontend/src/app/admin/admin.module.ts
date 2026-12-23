import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClientModule } from '@angular/common/http';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { AdminRoutingModule } from './admin-routing.module';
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
import { ShamsiPipe } from '../shared/pipes/shamsi.pipe';

@NgModule({
  declarations: [
    AdminComponent,
    DashboardComponent,
    ProductsComponent,
    ProductEditorComponent,
    TaxonomyComponent,
    OrdersComponent,
    OrderDetailComponent,
    UsersComponent,
    ReviewsComponent,
    DiscountsComponent,
    ShippingComponent,
    PartnershipsComponent,
    SettingsComponent,
    ReportsComponent,
    HeroComponent,
    LensCatalogComponent
  ],
  imports: [
    CommonModule,
    HttpClientModule,
    ReactiveFormsModule,
    FormsModule,
    AdminRoutingModule,
    ShamsiPipe
  ]
})
export class AdminModule {}
