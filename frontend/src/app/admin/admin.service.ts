import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

export interface IAdminProduct {
  id: number;
  title: string;
  price: number;
  pictureUrl?: string;
  imageUrl?: string;
  productTypeId: number;
  productBrandId: number;
  productType?: string;
  productBrand?: string;
  description?: string;
  summary?: string;
  sku?: string;
  manageStock: boolean;
  stockQuantity?: number | null;
  isActive: boolean;
  isDelete: boolean;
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
  sku: string;
  manageStock: boolean;
  stockQuantity: number | null;
  isActive: boolean;
}

export type AdminProductStatus = 'all' | 'active' | 'inactive' | 'trash';

export interface IAdminProductCounts {
  all: number;
  active: number;
  inactive: number;
  trash: number;
}

export interface IAdminProductQuery {
  search?: string;
  status?: AdminProductStatus;
  brandId?: number | null;
  typeId?: number | null;
  sort?: 'date' | 'title' | 'price' | 'stock';
  direction?: 'asc' | 'desc';
  pageIndex?: number;
  pageSize?: number;
}

export interface IPagedAdminProducts {
  pageIndex: number;
  pageSize: number;
  total: number;
  counts: IAdminProductCounts;
  items: IAdminProduct[];
}

export type AdminProductBulkAction = 'trash' | 'restore' | 'delete' | 'activate' | 'deactivate';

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
  deliveryMethod?: { id: number; shortName: string; deliveryTime: string; description?: string; price: number };
  shipToAddress?: {
    number?: string;
    state?: string;
    city?: string;
    firstName?: string;
    lastName?: string;
    fullAddress?: string;
    postalCode?: string;
  };
  orderItems: IAdminOrderItem[];
}

export interface IAdminOrderCounts {
  all: number;
  [status: string]: number;
}

export interface IAdminOrdersResponse {
  counts: IAdminOrderCounts;
  items: IAdminOrder[];
}

export interface IAdminUser {
  id: string;
  userName: string;
  phoneNumber: string;
  displayName?: string;
  email?: string;
  nationalCode?: string;
  roles: string[];
  ordersCount: number;
}

export type AdminUserRoleFilter = 'all' | 'admin' | 'user';

export interface IAdminUserCounts {
  all: number;
  admin: number;
  user: number;
}

export interface IAdminUsersResponse {
  counts: IAdminUserCounts;
  items: IAdminUser[];
}

export interface IAdminDashboard {
  products: number;
  activeProducts: number;
  inactiveProducts: number;
  trashedProducts: number;
  outOfStock: number;
  brands: number;
  types: number;
  orders: number;
  paidOrders: number;
  pendingOrders: number;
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

export function orderStatusClass(status: number): 'ok' | 'off' | 'warn' {
  if (status === 2 || status === 4) return 'ok';
  if (status === 3 || status === 5) return 'off';
  return 'warn';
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

  getProducts(query: IAdminProductQuery = {}): Observable<IPagedAdminProducts> {
    let params = new HttpParams()
      .set('pageIndex', query.pageIndex ?? 1)
      .set('pageSize', query.pageSize ?? 20);
    if (query.search) params = params.set('search', query.search);
    if (query.status) params = params.set('status', query.status);
    if (query.brandId) params = params.set('brandId', query.brandId);
    if (query.typeId) params = params.set('typeId', query.typeId);
    if (query.sort) params = params.set('sort', query.sort);
    if (query.direction) params = params.set('direction', query.direction);
    return this.http.get<IPagedAdminProducts>(`${this.baseUrl}/products`, { params });
  }

  getProduct(id: number): Observable<IAdminProduct> {
    return this.http.get<IAdminProduct>(`${this.baseUrl}/products/${id}`);
  }

  createProduct(body: IAdminProductRequest) {
    return this.http.post<{ id: number }>(`${this.baseUrl}/products`, body);
  }

  updateProduct(id: number, body: IAdminProductRequest) {
    return this.http.put<{ id: number }>(`${this.baseUrl}/products/${id}`, body);
  }

  /** Soft delete — moves the product to the trash. */
  deleteProduct(id: number) {
    return this.http.delete<{ id: number }>(`${this.baseUrl}/products/${id}`);
  }

  restoreProduct(id: number) {
    return this.http.post<{ id: number }>(`${this.baseUrl}/products/${id}/restore`, {});
  }

  deleteProductPermanently(id: number) {
    return this.http.delete<{ id: number }>(`${this.baseUrl}/products/${id}/permanent`);
  }

  bulkProducts(ids: number[], action: AdminProductBulkAction) {
    return this.http.post<{ affected: number; action: string }>(`${this.baseUrl}/products/bulk`, { ids, action });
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

  getOrders(status?: number | null, search = ''): Observable<IAdminOrdersResponse> {
    let params = new HttpParams();
    if (status) params = params.set('status', status);
    if (search) params = params.set('search', search);
    return this.http.get<IAdminOrdersResponse>(`${this.baseUrl}/orders`, { params });
  }

  getOrder(id: number): Observable<IAdminOrder> {
    return this.http.get<IAdminOrder>(`${this.baseUrl}/orders/${id}`);
  }

  updateOrderStatus(id: number, status: number, trackingCode?: string) {
    return this.http.put<IAdminOrder>(`${this.baseUrl}/orders/${id}/status`, { status, trackingCode });
  }

  getUsers(search = '', role: AdminUserRoleFilter = 'all'): Observable<IAdminUsersResponse> {
    let params = new HttpParams();
    if (search) params = params.set('search', search);
    if (role && role !== 'all') params = params.set('role', role);
    return this.http.get<IAdminUsersResponse>(`${this.baseUrl}/users`, { params });
  }

  updateUserRole(id: string, role: string) {
    return this.http.put<{ id: string; roles: string[] }>(`${this.baseUrl}/users/${id}/role`, { role });
  }
}
