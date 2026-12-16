import { ToastrService } from 'ngx-toastr';
import { BasketService } from './../../../basket/basket.service';
import { IProduct } from './../../models/product';
import { ChangeDetectionStrategy, Component, Input, OnInit } from '@angular/core';

@Component({
  changeDetection: ChangeDetectionStrategy.Default,
  standalone: false,
  selector: 'app-card-shop',
  templateUrl: './card-shop.component.html',
  styleUrls: ['./card-shop.component.scss']
})
export class CardShopComponent implements OnInit {
  @Input() product: IProduct;
  added = false;

  constructor(private basketService: BasketService, private toast: ToastrService) {}

  ngOnInit(): void {}

  addItemToBasket() {
    this.basketService.addItemToBasket(this.product).subscribe(() => {
      this.added = true;
      this.toast.success('به سبد خرید اضافه شد', this.product?.title);
      setTimeout(() => (this.added = false), 1600);
    });
  }

  onCardMove(event: PointerEvent) {
    if (event.pointerType === 'touch') return;
    const el = event.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    el.style.setProperty('--ry', (px * 12).toFixed(2) + 'deg');
    el.style.setProperty('--rx', (-py * 10).toFixed(2) + 'deg');
    el.style.setProperty('--gx', ((px + 0.5) * 100).toFixed(1) + '%');
    el.style.setProperty('--gy', ((py + 0.5) * 100).toFixed(1) + '%');
    el.classList.add('is-tilting');
  }

  onCardLeave(event: PointerEvent) {
    const el = event.currentTarget as HTMLElement;
    el.classList.remove('is-tilting');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--rx', '0deg');
  }
}
