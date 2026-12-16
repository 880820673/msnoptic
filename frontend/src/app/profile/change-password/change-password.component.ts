import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';

@Component({ changeDetection: ChangeDetectionStrategy.Default, standalone: false,
  selector: 'app-change-password',
  templateUrl: './change-password.component.html',
  styleUrls: ['./change-password.component.scss']
})
export class ChangePasswordComponent implements OnInit {

  constructor() { }

  ngOnInit(): void {
  }

}
