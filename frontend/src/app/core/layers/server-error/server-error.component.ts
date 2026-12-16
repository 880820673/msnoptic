import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';

@Component({ changeDetection: ChangeDetectionStrategy.Default, standalone: false,
  selector: 'app-server-error',
  templateUrl: './server-error.component.html',
  styleUrls: ['./server-error.component.scss']
})
export class ServerErrorComponent implements OnInit {

  constructor() { }

  ngOnInit(): void {
  }

}
