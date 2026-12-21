import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { IProduct } from '../shared/models/product';

export interface IAdminProduct extends IProduct {
  imageUrl?: string;
  created?: string;
}

export interface IAdminProductRequest {
  title: string;
  price: number;
  pictureUrl: string;
  productTypeId: number;
  productBrandId: number;
  description: string;
  summary: string;
  isActive: boolean;
}

export interface IPagedAdminProducts {
  pageIndex: number;
  pageSize: number;
  total: number;
  items: IAdminProduct[];
}

export interface IAdminTaxonomy {
  id: number;
  title: string;
  summary?: string;
  description?: string;
  isActive: boolean;
  productsCount: number;
}

export interface IAdminTaxonomyRequest {
  title: string;
  summary?: string;
  description?: string;
  isActive: boolean;
}

export interface IAdminOrderItem {
  id: number;
  quantity: number;
  price: number;
  productItemId?: number;
  productName?: string;
  productBrandName?: string;
  productTypeName?: string;
  pictureUrl?: string;
}

export interface IAdminOrder {
  id: number;
  buyerPhoneNumber: string;
  subTotal: number;
  trackingCode?: string;
  isFinally: boolean;
  created: string;
  status: number;
  statusName: string;
  total: number;
  deliveryMethod?: { id: number; shortName: string; deliveryTime: string; price: number };
  shipToAddress?: any;
  orderItems: IAdminOrderItem[];
}

export interface IAdminUser {
  id: string;
  userName: string;
  phoneNumber: string;
  displayName?: string;
  email?: string;
  roles: string[];
  ordersCount: number;
}

export interface IAdminDashboard {
  products: number;
  activeProducts: number;
  inactiveProducts: number;
  brands: number;
  types: number;
  orders: number;
  paidOrders: number;
  revenue: number;
  users: number;
  latestOrders: IAdminOrder[];
  inactiveProductList: { id: number; title: string }[];
}

export const ORDER_STATUSES: { value: number; label: string }[] = [
  { value: 1, label: 'در انتظار بررسی' },
  { value: 2, label: 'پرداخت موفق' },
  { value: 3, label: 'پرداخت ناموفق' },
  { value: 4, label: 'ارسال شده' },
  { value: 5, label: 'لغو شده' }
];

export function orderStatusLabel(status: number): string {
  return ORDER_STATUSES.find((s) => s.value === status)?.label || 'نامشخص';
}

@Injectable({
  providedIn: 'root'
})
export class AdminService {
  private baseUrl = `${environment.backendUrl}/admin`;

  constructor(private http: HttpClient) {}

  getDashboard(): Observable<IAdminDashboard> {
    return this.http.get<IAdminDashboard>(`${this.baseUrl}/dashboard`);
  }

  getProducts(search = '', pageIndex = 1, pageSize = 20): Observable<IPagedAdminProducts> {
    let params = new HttpParams().set('pageIndex', pageIndex).set('pageSize', pageSize);
    if (search) params = params.set('search', search);
    return this.http.get<IPagedAdminProducts>(`${this.baseUrl}/products`, { params });
  }

  createProduct(body: IAdminProductRequest) {
    return this.http.post<{ id: number }>(`${this.baseUrl}/products`, body);
  }

  updateProduct(id: number, body: IAdminProductRequest) {
    return this.http.put<{ id: number }>(`${this.baseUrl}/products/${id}`, body);
  }

  deleteProduct(id: number) {
    return this.http.delete<{ id: number }>(`${this.baseUrl}/products/${id}`);
  }

  uploadProductImage(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<{ pictureUrl: string; imageUrl: string }>(`${this.baseUrl}/upload-image`, formData);
  }

  getBrands(): Observable<IAdminTaxonomy[]> {
    return this.http.get<IAdminTaxonomy[]>(`${this.baseUrl}/brands`);
  }

  createBrand(body: IAdminTaxonomyRequest) {
    return this.http.post<{ id: number }>(`${this.baseUrl}/brands`, body);
  }

  updateBrand(id: number, body: IAdminTaxonomyRequest) {
    return this.http.put<{ id: number }>(`${this.baseUrl}/brands/${id}`, body);
  }

  deleteBrand(id: number) {
    return this.http.delete<{ id: number }>(`${this.baseUrl}/brands/${id}`);
  }

  getTypes(): Observable<IAdminTaxonomy[]> {
    return this.http.get<IAdminTaxonomy[]>(`${this.baseUrl}/types`);
  }

  createType(body: IAdminTaxonomyRequest) {
    return this.http.post<{ id: number }>(`${this.baseUrl}/types`, body);
  }

  updateType(id: number, body: IAdminTaxonomyRequest) {
    return this.http.put<{ id: number }>(`${this.baseUrl}/types/${id}`, body);
  }

  deleteType(id: number) {
    return this.http.delete<{ id: number }>(`${this.baseUrl}/types/${id}`);
  }

  getOrders(status?: number, search = ''): Observable<IAdminOrder[]> {
    let params = new HttpParams();
    if (status) params = params.set('status', status);
    if (search) params = params.set('search', search);
    return this.http.get<IAdminOrder[]>(`${this.baseUrl}/orders`, { params });
  }

  updateOrderStatus(id: number, status: number, trackingCode?: string) {
    return this.http.put<IAdminOrder>(`${this.baseUrl}/orders/${id}/status`, { status, trackingCode });
  }

  getUsers(search = ''): Observable<IAdminUser[]> {
    let params = new HttpParams();
    if (search) params = params.set('search', search);
    return this.http.get<IAdminUser[]>(`${this.baseUrl}/users`, { params });
  }

  updateUserRole(id: string, role: string) {
    return this.http.put<{ id: string; roles: string[] }>(`${this.baseUrl}/users/${id}/role`, { role });
  }
}
