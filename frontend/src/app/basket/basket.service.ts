import { IProduct } from './../shared/models/product';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Basket, IBasket, IBasketItems, IBasketTotal } from './../shared/models/basket';
import { IAppliedDiscount } from './../shared/models/discount';
import { Injectable } from '@angular/core';
import { BehaviorSubject, map, of, tap } from 'rxjs';
import { environment } from 'src/environments/environment';

@Injectable({
  providedIn: 'root'
})
export class BasketService {
  private backendUrl = environment.backendUrl;
  private shippingPrice = 0;
  //basket read only
  private basketItems = new BehaviorSubject<IBasket>(null); //next
  basketItems$ = this.basketItems.asObservable(); //subscribe

  private totalBasket = new BehaviorSubject<IBasketTotal>(null); //next
  totalBasket$ = this.totalBasket.asObservable(); //subscribe

  private discount = new BehaviorSubject<IAppliedDiscount>(null);
  discount$ = this.discount.asObservable();

  constructor(private http: HttpClient) {}

  getBasket(id: string) {
    return this.http.get<IBasket>(`${this.backendUrl}/basket/${id}`).pipe(
      map((basket) => {
        this.basketItems.next(basket);
        this.calculateTotal();
        return basket;
      })
    );
  }
  getCurrentBasketSource() {
    return this.basketItems.getValue();
  }
  setBasket(basket: IBasket) {
    return this.http
      .post<IBasket>(`${this.backendUrl}/basket`, basket, { headers: new HttpHeaders({ 'X-Skip-Loader': '1' }) })
      .pipe(
      map((basket) => {
        this.basketItems.next(basket);
        this.discount.next(null);
        this.calculateTotal();
        return basket;
      })
    );
  }
  deleteBasket(id: string) {
    //TODO
  }
  deleteItemFromBasket(id: number) {
    if (this.getCurrentBasketSource()) {
      const basketId = this.getCurrentBasketSource().id;
      return this.http.delete<IBasket>(`${this.backendUrl}/basket/DeleteItem/${basketId}/${id}`).pipe(
        tap((response) => {
          if (response.items.length === 0) {
            //remove all items from basket
            this.basketItems.next(null);
            this.discount.next(null);
            this.totalBasket.next(null);
            localStorage.removeItem(environment.keyLocalStorageBasket);
          } else {
            this.basketItems.next(response);
            this.discount.next(null);
            //update total
            this.calculateTotal();
          }
        })
      );
    }
    return of(null);
  }
  addItemToBasket(product: IProduct, quantity = 1) {
    //product => IBasketItem
    const itemToAdd: IBasketItems = this.mapProductToBasketItem(product, quantity);
    //Exist basket ? true |  false
    const basket = this.getCurrentBasketSource() ?? this.createBasket();
    //IBasketItem => Add Basket | update
    basket.items = this.addOrUpdateBasketItems(itemToAdd, basket.items, quantity);
    //create Basket send request to backend
    return this.setBasket(basket);
  }
  increaseItemQuantity(id: number) {
    const basket = this.getCurrentBasketSource();
    const itemIndex = basket.items.findIndex((x) => x.id === id);
    if (itemIndex != -1) {
      const item = basket.items[itemIndex];
      item.quantity += 1;
      //send request
      return this.setBasket(basket);
    }
    return of(null);
  }
  decreaseItemQuantity(id: number) {
    const basket = this.getCurrentBasketSource();
    const itemIndex = basket.items.findIndex((x) => x.id === id);
    if (itemIndex != -1) {
      const item = basket.items[itemIndex];
      if (item.quantity > 1) {
        item.quantity--;
        // send req
        return this.setBasket(basket);
      } else {
        return this.deleteItemFromBasket(item.id);
      }
    }
    return of(null);
  }
  clearLocalBasket() {
    this.basketItems.next(null);
    this.discount.next(null);
    this.totalBasket.next(null);
    localStorage.removeItem(environment.keyLocalStorageBasket);
  }
  private mapProductToBasketItem(product: IProduct, quantity: number): IBasketItems {
    return {
      id: product.id,
      brand: product.productBrand,
      discount: 0,
      pictureUrl: product.pictureUrl,
      price: product.price,
      product: product.title,
      quantity: quantity,
      type: product.productType
    };
  }
  private createBasket() {
    const basket = new Basket();
    localStorage.setItem(environment.keyLocalStorageBasket, basket.id);
    return basket;
  }
  private addOrUpdateBasketItems(itemToAdd: IBasketItems, items: IBasketItems[], quantity: number): IBasketItems[] {
    //id == productId
    const index = items.findIndex((x) => x.id === itemToAdd.id);
    if (index === -1) {
      //new basket item
      itemToAdd.quantity = quantity;
      items.push(itemToAdd);
    } else {
      //update basket Items in basket
      items[index].quantity += quantity;
    }
    return items;
  }
  getCurrentDiscount(): IAppliedDiscount | null {
    return this.discount.value;
  }
  setDiscount(code: string, amount: number) {
    const normalized = String(code || '').trim().toUpperCase();
    const value = Math.max(0, Number(amount) || 0);
    this.discount.next(value > 0 && normalized ? { code: normalized, amount: value } : null);
    this.calculateTotal();
  }
  clearDiscount() {
    if (this.discount.value === null) {
      this.calculateTotal();
      return;
    }
    this.discount.next(null);
    this.calculateTotal();
  }
  setShippingPrice(shippingPrice: number) {
    this.shippingPrice = shippingPrice;
    this.calculateTotal();
  }
  private calculateTotal() {
    const basket = this.getCurrentBasketSource();
    if (!basket || !basket.items) {
      this.totalBasket.next({
        shipping: this.shippingPrice,
        subTotal: 0,
        discount: 0,
        discountCode: null,
        total: this.shippingPrice
      });
      return;
    }
    let subTotal = basket.items.reduce((init, item) => {
      return item.price * item.quantity + init;
    }, 0);
    const applied = this.discount.value;
    const discount = applied ? Math.min(Math.max(0, applied.amount), subTotal) : 0;
    const total = Math.max(0, subTotal - discount + this.shippingPrice);
    this.totalBasket.next({
      shipping: this.shippingPrice,
      subTotal: subTotal,
      discount: discount,
      discountCode: applied?.code || null,
      total: total
    });
  }
}
