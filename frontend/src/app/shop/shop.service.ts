import { IType } from './../shared/models/type';
import { IBrand } from './../shared/models/brand';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { IPagination } from '../shared/models/pagination';
import { IProduct } from '../shared/models/product';
import { IProductReviewRequest, IProductReviewsResponse } from '../shared/models/review';
import { IHeroSlide } from '../shared/models/hero-slide';
import { map } from 'rxjs/operators';
import { ShopParams } from '../shared/models/shopParams';

@Injectable({
  providedIn: 'root'
})
export class ShopService {
  private backendUrl = environment.backendUrl;
  private shopParams = new ShopParams();

  constructor(private http: HttpClient) {}

  getShopParams() {
    return this.shopParams;
  }
  updateShopParams(params: ShopParams) {
    this.shopParams = params;
  }
  
  getProducts(): Observable<IPagination<IProduct>> {
    let params = this.generateShopParams();
    return this.http.get<IPagination<IProduct>>(this.backendUrl + '/products', { params });
  }
  /** Category query with its own params so it never touches the shop page filters. */
  getProductsByType(typeId = 0, pageSize = 50): Observable<IPagination<IProduct>> {
    let params = new HttpParams()
      .append('sort', 1)
      .append('typeSort', 1)
      .append('pageIndex', 1)
      .append('pageSize', pageSize);
    if (typeId > 0) params = params.append('typeId', typeId);
    return this.http.get<IPagination<IProduct>>(this.backendUrl + '/products', { params });
  }
  getProduct(id: number) {
    return this.http.get<IProduct>(`${this.backendUrl}/products/${id}`);
  }
  getPriceRange(): Observable<{ minPrice: number; maxPrice: number }> {
    return this.http.get<{ minPrice: number; maxPrice: number }>(`${this.backendUrl}/products/price-range`);
  }
  getReviews(productId: number): Observable<IProductReviewsResponse> {
    return this.http.get<IProductReviewsResponse>(`${this.backendUrl}/products/${productId}/reviews`);
  }
  createReview(productId: number, body: IProductReviewRequest) {
    return this.http.post<{ id: number; message: string }>(`${this.backendUrl}/products/${productId}/reviews`, body);
  }
  getHeroSlides() {
    return this.http.get<{ count: number; items: IHeroSlide[] }>(`${this.backendUrl}/hero-slides`);
  }
  private generateShopParams() {
    let params = new HttpParams();
    params = params.append('sort', this.shopParams?.sort);
    params = params.append('typeSort', this.shopParams?.typeSort);
    if (this.shopParams?.brandId && this.shopParams?.brandId > 0) params = params.append('brandId', this.shopParams?.brandId);
    if (this.shopParams?.typeId && this.shopParams?.typeId > 0) params = params.append('typeId', this.shopParams?.typeId);
    if (this.shopParams?.minPrice != null && this.shopParams.minPrice > 0) params = params.append('minPrice', Math.round(this.shopParams.minPrice));
    if (this.shopParams?.maxPrice != null && this.shopParams.maxPrice > 0) params = params.append('maxPrice', Math.round(this.shopParams.maxPrice));
    if (this.shopParams.search) params = params.append('search', this.shopParams?.search);
    params = params.append('pageIndex', this.shopParams?.pageIndex);
    params = params.append('pageSize', this.shopParams?.pageSize);
    return params;
  }

  getBrands(includeAll = true) {
    return this.http.get<IBrand[]>(`${this.backendUrl}/productBrand`).pipe(
      map((brands) => {
        if (includeAll) brands = [{ id: 0, title: 'همه' }, ...brands];
        return brands;
      })
    );
  }
  getTypes(includeAll = true) {
    return this.http.get<IType[]>(`${this.backendUrl}/productType`).pipe(
      map((types) => {
        if (includeAll) types = [{ id: 0, title: 'همه' }, ...types];
        return types;
      })
    );
  }
}
