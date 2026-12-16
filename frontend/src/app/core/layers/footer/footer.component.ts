import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';

@Component({ changeDetection: ChangeDetectionStrategy.Default, standalone: false,
  selector: 'app-footer',
  templateUrl: './footer.component.html',
  styleUrls: ['./footer.component.scss']
})
export class FooterComponent implements OnInit {

  constructor() { }

  ngOnInit(): void {
  }

}
