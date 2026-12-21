import { SharedModule } from './../shared/shared.module';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { ShopRoutingModule } from './shop-routing.module';
import { ShopComponent } from './shop.component';
import { ShopFiltersComponent } from './shop-filters/shop-filters.component';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ShopDetailComponent } from './shop-detail/shop-detail.component';
import { ShamsiPipe } from '../shared/pipes/shamsi.pipe';

@NgModule({
  declarations: [ShopComponent, ShopFiltersComponent, ShopDetailComponent],
  imports: [CommonModule, FormsModule, ReactiveFormsModule, ShamsiPipe, ShopRoutingModule, SharedModule]
})
export class ShopModule {}
