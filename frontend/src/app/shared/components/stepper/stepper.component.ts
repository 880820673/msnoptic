import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { MatStepper } from '@angular/material/stepper';
import { CdkStepper } from '@angular/cdk/stepper';

@Component({ changeDetection: ChangeDetectionStrategy.Default, standalone: false,
  selector: 'app-stepper',
  templateUrl: './stepper.component.html',
  styleUrls: ['./stepper.component.scss'],
  providers: [
    { provide: MatStepper, useExisting: StepperComponent },
    { provide: CdkStepper, useExisting: StepperComponent }
  ]
})
export class StepperComponent extends MatStepper implements OnInit {
  @Input() linearModeSelected: boolean = false;
  @Output() selectIndex = new EventEmitter<number>();

  ngOnInit(): void {
    this.linear = this.linearModeSelected;
  }
  onClick(index: number) {
    this.selectedIndex = index;
    this.selectIndex.emit(index);
  }
}
