import { ShopService } from './../shop.service';
import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { BreadcrumbService } from 'xng-breadcrumb';
import { IProduct } from 'src/app/shared/models/product';
import { BasketService } from 'src/app/basket/basket.service';
import { ToastrService } from 'ngx-toastr';

@Component({
  changeDetection: ChangeDetectionStrategy.Default,
  standalone: false,
  selector: 'app-shop-detail',
  templateUrl: './shop-detail.component.html',
  styleUrls: ['./shop-detail.component.scss']
})
export class ShopDetailComponent implements OnInit {
  id: number;
  product: IProduct;
  related: IProduct[] = [];
  quantity = 1;
  loading = true;
  adding = false;
  view3d = false;

  constructor(
    private shopService: ShopService,
    private bc: BreadcrumbService,
    private route: ActivatedRoute,
    private title: Title,
    private basketService: BasketService,
    private toast: ToastrService,
    private router: Router
  ) {
    this.id = Number(this.route.snapshot?.paramMap.get('id'));
  }

  ngOnInit(): void {
    this.loadProduct();
  }

  private loadProduct() {
    this.loading = true;
    this.shopService.getProduct(this.id).subscribe({
      next: (res) => {
        this.product = res;
        this.loading = false;
        this.title.setTitle(`${res?.title} | عینک مهندس`);
        this.bc.set('@ProductDetail', res?.title || 'جزئیات محصول');
        this.loadRelated(res);
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  private loadRelated(product: IProduct) {
    this.shopService.getProducts().subscribe({
      next: (res) => {
        const all = res?.result || [];
        this.related = all.filter((x) => x.id !== product.id && x.productTypeId === product.productTypeId).slice(0, 4);
        if (!this.related.length) {
          this.related = all.filter((x) => x.id !== product.id).slice(0, 4);
        }
      },
      error: () => {}
    });
  }

  changeQty(delta: number) {
    const next = this.quantity + delta;
    if (next >= 1 && next <= 10) this.quantity = next;
  }

  addToBasket(buyNow = false) {
    if (!this.product) return;
    this.adding = true;
    this.basketService.addItemToBasket(this.product, this.quantity).subscribe({
      next: () => {
        this.adding = false;
        this.toast.success('به سبد خرید اضافه شد', this.product.title);
        if (buyNow) this.router.navigate(['/basket']);
      },
      error: () => (this.adding = false)
    });
  }
}
