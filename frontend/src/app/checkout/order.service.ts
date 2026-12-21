import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from 'src/environments/environment';
import { IDeliveryMethod, IOrder, IOrderRequest } from '../shared/models/order';
import { IDiscountValidation } from '../shared/models/discount';
import { IAddress } from '../shared/models/address';
import { BasketService } from '../basket/basket.service';
import { CheckoutFormBuilderService } from './checkout-form-builder.service';
import { take, tap } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class OrderService {
  private backendUrl = environment.backendUrl;

  constructor(private http: HttpClient, private basketService: BasketService, private formBuilder: CheckoutFormBuilderService) {}

  getDeliveryMethods() {
    return this.http.get<IDeliveryMethod[]>(`${this.backendUrl}/order/getDeliveryMethods`);
  }

  validateDiscount(code: string, subTotal: number) {
    return this.http.post<IDiscountValidation>(`${this.backendUrl}/discounts/validate`, {
      code: code,
      subTotal: subTotal
    });
  }

  createOrder() {
    //base
    let address: IAddress;
    let deliveryMethod: IDeliveryMethod;
    let basketId: string;
    let portalType: number = 3;
    // fill the base
    this.basketService.basketItems$.pipe(take(1)).subscribe((res) => {
      basketId = res?.id;
    });
    this.formBuilder.$formBuilder.pipe(take(1)).subscribe((res) => {
      if (!res) return;
      (address = res.address), (deliveryMethod = res.deliveryMethod), (portalType = res.portalType);
    });
    const appliedDiscount = this.basketService.getCurrentDiscount();
    const order: IOrderRequest = {
      basketId: basketId,
      buyerPhoneNumber: address?.number,
      deliveryMethodId: deliveryMethod?.id,
      shipToAddress: address,
      portalType: portalType,
      discountCode: appliedDiscount?.code || null
    };
    console.log(order);

    return this.http.post<IOrder>(`${this.backendUrl}/order/createOrder`, order).pipe(
      tap((res) => {
        if (res) this.basketService.clearLocalBasket();
      })
    );
  }
}
