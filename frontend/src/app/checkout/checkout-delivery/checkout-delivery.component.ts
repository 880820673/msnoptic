import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { OrderService } from '../order.service';
import { IDeliveryMethod } from 'src/app/shared/models/order';
import { CheckoutFormBuilderService } from '../checkout-form-builder.service';
import { BasketService } from 'src/app/basket/basket.service';
import { ISiteSettings, SiteSettingsService } from 'src/app/core/site-settings.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Default,
  standalone: false,
  selector: 'app-checkout-delivery',
  templateUrl: './checkout-delivery.component.html',
  styleUrls: ['./checkout-delivery.component.scss']
})
export class CheckoutDeliveryComponent implements OnInit, OnDestroy {
  deliveryMethods: IDeliveryMethod[] = [];
  indexSelected = 0;
  loading = true;
  settings: ISiteSettings | null = null;

  private settingsSub?: Subscription;

  constructor(
    private orderService: OrderService,
    private formBuilder: CheckoutFormBuilderService,
    private basketService: BasketService,
    private siteSettings: SiteSettingsService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.settingsSub = this.siteSettings.settings$.subscribe((s) => {
      this.settings = s;
      this.cdr.detectChanges();
    });
    this.getDeliveryMethods();
  }

  ngOnDestroy(): void {
    this.settingsSub?.unsubscribe();
  }

  onChangeDelivery(index: number) {
    if (index < 0 || index >= this.deliveryMethods.length) return;
    this.indexSelected = index;
    this.setDeliveryMethod(index);
    this.basketService.setShippingPrice(this.deliveryMethods[index]?.price || 0);
    this.cdr.detectChanges();
  }

  private setDeliveryMethod(index: number) {
    const method = this.deliveryMethods[index];
    if (method) this.formBuilder.setDeliveryMethod(method);
  }

  private getDeliveryMethods() {
    this.loading = true;
    this.orderService.getDeliveryMethods().subscribe({
      next: (res) => {
        this.deliveryMethods = (res || []).filter((m) => m && m.isActive !== false && !m.isDelete);
        this.loading = false;
        if (this.deliveryMethods.length) {
          this.indexSelected = 0;
          this.setDeliveryMethod(0);
          this.basketService.setShippingPrice(this.deliveryMethods[0].price || 0);
        } else {
          this.basketService.setShippingPrice(0);
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.loading = false;
        this.deliveryMethods = [];
        this.basketService.setShippingPrice(0);
        this.cdr.detectChanges();
      }
    });
  }
}
