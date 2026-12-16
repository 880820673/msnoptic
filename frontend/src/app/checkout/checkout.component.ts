import { ChangeDetectionStrategy, Component, OnInit, ViewChild } from '@angular/core';

@Component({ changeDetection: ChangeDetectionStrategy.Default, standalone: false,
  selector: 'app-checkout',
  templateUrl: './checkout.component.html',
  styleUrls: ['./checkout.component.scss']
})
export class CheckoutComponent implements OnInit {
  @ViewChild('appStepper') stepper: any;
  constructor() {}

  ngOnInit(): void {}
}
