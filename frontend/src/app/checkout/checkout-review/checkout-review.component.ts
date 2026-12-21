import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { BasketService } from 'src/app/basket/basket.service';
import { IBasket } from 'src/app/shared/models/basket';
import { IAppliedDiscount } from 'src/app/shared/models/discount';
import { OrderService } from '../order.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Default,
  standalone: false,
  selector: 'app-checkout-review',
  templateUrl: './checkout-review.component.html',
  styleUrls: ['./checkout-review.component.scss']
})
export class CheckoutReviewComponent implements OnInit, OnDestroy {
  basket$: Observable<IBasket>;
  discountInput = '';
  applying = false;
  discountMessage = '';
  discountError = false;
  applied: IAppliedDiscount | null = null;

  private appliedSubtotal: number | null = null;
  private totalSub?: Subscription;
  private discountSub?: Subscription;

  constructor(
    private basketService: BasketService,
    private orderService: OrderService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.basket$ = this.basketService.basketItems$;

    this.totalSub = this.basketService.totalBasket$.subscribe((total) => {
      if (!total) {
        if (this.applied) {
          this.applied = null;
          this.appliedSubtotal = null;
          this.cdr.detectChanges();
        }
        return;
      }
      if (this.applied && this.appliedSubtotal !== null && total.subTotal !== this.appliedSubtotal) {
        this.basketService.clearDiscount();
        this.applied = null;
        this.appliedSubtotal = null;
        this.discountError = false;
        this.discountMessage = 'سبد خرید تغییر کرد؛ لطفاً کد تخفیف را دوباره اعمال کنید.';
        this.cdr.detectChanges();
      }
    });

    this.discountSub = this.basketService.discount$.subscribe((discount) => {
      if (!discount && this.applied && !this.applying) {
        this.applied = null;
        this.appliedSubtotal = null;
        this.cdr.detectChanges();
      }
    });
  }

  ngOnDestroy(): void {
    this.totalSub?.unsubscribe();
    this.discountSub?.unsubscribe();
  }

  private currentSubtotal(): number {
    const basket = this.basketService.getCurrentBasketSource();
    if (!basket?.items?.length) return 0;
    return basket.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  }

  applyDiscount(): void {
    if (this.applying) return;
    const code = String(this.discountInput || '').trim().toUpperCase();
    if (!code) {
      this.discountError = true;
      this.discountMessage = 'لطفاً کد تخفیف را وارد کنید';
      this.cdr.detectChanges();
      return;
    }
    const subTotal = this.currentSubtotal();
    if (subTotal <= 0) {
      this.discountError = true;
      this.discountMessage = 'سبد خرید شما خالی است';
      this.cdr.detectChanges();
      return;
    }
    this.applying = true;
    this.discountError = false;
    this.discountMessage = '';
    this.cdr.detectChanges();

    this.orderService.validateDiscount(code, subTotal).subscribe({
      next: (res) => {
        this.applying = false;
        if (res?.valid && (res.discount || 0) > 0) {
          const appliedCode = (res.code || code).toUpperCase();
          this.basketService.setDiscount(appliedCode, res.discount);
          this.applied = { code: appliedCode, amount: res.discount };
          this.appliedSubtotal = subTotal;
          this.discountInput = '';
          this.discountError = false;
          this.discountMessage = res.message || `کد تخفیف ${appliedCode} اعمال شد`;
        } else {
          this.discountError = true;
          this.discountMessage = res?.message || 'کد تخفیف وارد شده معتبر نیست';
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.applying = false;
        this.discountError = true;
        this.discountMessage = 'خطا در بررسی کد تخفیف؛ لطفاً دوباره تلاش کنید';
        this.cdr.detectChanges();
      }
    });
  }

  removeDiscount(): void {
    this.basketService.clearDiscount();
    this.applied = null;
    this.appliedSubtotal = null;
    this.discountError = false;
    this.discountMessage = 'کد تخفیف حذف شد';
    this.cdr.detectChanges();
  }
}
