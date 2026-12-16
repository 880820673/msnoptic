import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { OrderService } from '../order.service';
import { ToastrService } from 'ngx-toastr';
import { CheckoutFormBuilderService } from '../checkout-form-builder.service';
import { PortalTypeEnum } from 'src/app/shared/models/checkout';
import { Router } from '@angular/router';

@Component({ changeDetection: ChangeDetectionStrategy.Default, standalone: false,
  selector: 'app-checkout-payment',
  templateUrl: './checkout-payment.component.html',
  styleUrls: ['./checkout-payment.component.scss']
})
export class CheckoutPaymentComponent implements OnInit {
  PortalType = PortalTypeEnum;
  portalSelected = 3; // zarrin pal
  transferToPortal = false;
  constructor(private orderService: OrderService, private toastr: ToastrService, private router: Router, private formBuilder: CheckoutFormBuilderService) {}

  ngOnInit(): void {
    this.formBuilder.setPortalType(this.portalSelected);
  }

  onChangePortal(portalType: any) {
    const portalKey = Number(portalType);
    if (!portalKey) return;
    this.portalSelected = portalKey;
    this.formBuilder.setPortalType(portalKey);
  }

  createOrder() {
    this.transferToPortal = true;
    this.orderService.createOrder().subscribe((res) => {
      if (res) {
        if (res.authority) {
          window.location.href = res.link;
        } else {
          this.transferToPortal = false;
          this.router.navigateByUrl('/checkout/success?status=failed');
        }
        // console.log(res);
        // this.toastr.success('پرداخت با موفقیت انجام شد');
      }
    });
  }
}
