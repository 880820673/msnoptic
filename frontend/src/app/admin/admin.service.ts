import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

export interface IAdminProductImage {
  id: number;
  image: string;
  imageUrl: string;
  sortOrder: number;
}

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
  productTypeIds?: number[];
  productTypeTitles?: string[];
  gallery?: IAdminProductImage[];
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
  productTypeIds: number[];
  galleryImages: string[];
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
  discountCode?: string | null;
  discountAmount?: number;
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
  pendingReviews: number;
  reviews: number;
  newPartnerships: number;
  partnerships: number;
  activeDiscounts: number;
  activeDeliveryMethods: number;
  latestOrders: IAdminOrder[];
  inactiveProductList: { id: number; title: string }[];
}

/* ---------- Reviews ---------- */
export interface IAdminReview {
  id: number;
  productId: number;
  productTitle?: string;
  authorName: string;
  phoneNumber: string;
  rating: number;
  title?: string;
  comment: string;
  isApproved: boolean;
  adminReply?: string | null;
  created: string;
  lastModified?: string | null;
}

export type AdminReviewStatus = 'all' | 'pending' | 'approved';

export interface IAdminReviewCounts {
  all: number;
  pending: number;
  approved: number;
}

export interface IAdminReviewsResponse {
  counts: IAdminReviewCounts;
  items: IAdminReview[];
}

/* ---------- Discount codes ---------- */
export interface IAdminDiscount {
  id: number;
  code: string;
  description?: string | null;
  type: number;
  typeName: string;
  amount: number;
  minOrderAmount: number;
  maxUses?: number | null;
  usedCount: number;
  remainingUses?: number | null;
  startsAt?: string | null;
  endsAt?: string | null;
  isActive: boolean;
  state: 'active' | 'inactive' | 'expired';
  created: string;
  lastModified?: string | null;
}

export interface IAdminDiscountRequest {
  code: string;
  description?: string;
  type: number;
  amount: number;
  minOrderAmount: number;
  maxUses: number | null;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
}

export type AdminDiscountStatus = 'all' | 'active' | 'inactive' | 'expired';

export interface IAdminDiscountCounts {
  all: number;
  active: number;
  inactive: number;
  expired: number;
}

export interface IAdminDiscountsResponse {
  counts: IAdminDiscountCounts;
  items: IAdminDiscount[];
}

/* ---------- Delivery methods ---------- */
export interface IAdminDeliveryMethod {
  id: number;
  shortName: string;
  deliveryTime: string;
  description?: string | null;
  price: number;
  isActive: boolean;
  ordersCount: number;
}

export interface IAdminDeliveryMethodRequest {
  shortName: string;
  deliveryTime: string;
  description: string;
  price: number;
  isActive: boolean;
}

/* ---------- Partnerships ---------- */
export interface IAdminPartnership {
  id: number;
  brandName: string;
  contactName: string;
  phoneNumber: string;
  email?: string | null;
  website?: string | null;
  instagram?: string | null;
  category?: string | null;
  message?: string | null;
  status: number;
  statusName: string;
  adminNote?: string | null;
  created: string;
  lastModified?: string | null;
}

export type AdminPartnershipStatus = 'all' | 'new' | 'inprogress' | 'approved' | 'rejected';

export interface IAdminPartnershipCounts {
  all: number;
  new: number;
  inprogress: number;
  approved: number;
  rejected: number;
}

export interface IAdminPartnershipsResponse {
  counts: IAdminPartnershipCounts;
  items: IAdminPartnership[];
}

export const PARTNERSHIP_STATUSES: { value: number; key: AdminPartnershipStatus; label: string }[] = [
  { value: 1, key: 'new', label: 'جدید' },
  { value: 2, key: 'inprogress', label: 'در حال بررسی' },
  { value: 3, key: 'approved', label: 'تأیید شده' },
  { value: 4, key: 'rejected', label: 'رد شده' }
];

export function partnershipStatusLabel(status: number): string {
  return PARTNERSHIP_STATUSES.find((s) => s.value === status)?.label || 'نامشخص';
}

export function partnershipStatusClass(status: number): 'warn' | 'ok' | 'off' | 'muted' {
  if (status === 1) return 'warn';
  if (status === 2) return 'muted';
  if (status === 3) return 'ok';
  return 'off';
}

export function partnershipStatusKey(status: number): AdminPartnershipStatus {
  return PARTNERSHIP_STATUSES.find((s) => s.value === status)?.key || 'new';
}

/* ---------- Site settings ---------- */
export interface IAdminSettings {
  siteName: string;
  brandNameFa: string;
  phone: string;
  email: string;
  address: string;
  workingHours: string;
  instagramUrl: string;
  telegramUrl: string;
  whatsappUrl: string;
  youtubeUrl: string;
  footerAbout: string;
  announcementText: string;
  newsletterTitle: string;
  newsletterText: string;
  shippingNote: string;
}

/* ---------- Hero slides ---------- */
export interface IAdminHeroSlide {
  id: number;
  image: string;
  imageUrl: string;
  alt: string;
  position: string;
  titleLight: string;
  titleAccent: string;
  tagline: string;
  subtitle: string;
  sortOrder: number;
  isActive: boolean;
  created: string;
  lastModified?: string | null;
}

export interface IAdminHeroSlideRequest {
  image: string;
  alt: string;
  position: string;
  titleLight: string;
  titleAccent: string;
  tagline: string;
  subtitle: string;
  sortOrder: number;
  isActive: boolean;
}

export interface IAdminHeroSlidesResponse {
  counts: { all: number; active: number; inactive: number };
  items: IAdminHeroSlide[];
}

/* ---------- Financial reports ---------- */
export type AdminReportRange = 'all' | 'today' | '7d' | '30d' | 'month' | 'year';

export interface IAdminReportSummary {
  grossSales: number;
  discountTotal: number;
  shippingTotal: number;
  netRevenue: number;
  averageOrderValue: number;
  paidOrders: number;
  totalOrders: number;
  pendingOrders: number;
  itemsSold: number;
  ordersWithDiscount: number;
}

export interface IAdminFinancialReport {
  range: string;
  from?: string | null;
  generatedAt: string;
  summary: IAdminReportSummary;
  byStatus: { status: number; statusName: string; count: number; revenue: number }[];
  byDelivery: { id?: number | null; shortName: string; count: number; paidOrders: number; revenue: number }[];
  monthly: { key: string; label: string; orders: number; paidOrders: number; revenue: number }[];
  topProducts: { productId?: number | null; title: string; brandName?: string | null; quantity: number; revenue: number }[];
  discountUsage: { code: string; orders: number; discountTotal: number; revenue: number }[];
  recentPaidOrders: {
    id: number;
    buyerPhoneNumber: string;
    created: string;
    subTotal: number;
    discountCode?: string | null;
    discountAmount: number;
    shipping: number;
    total: number;
    status: number;
    statusName: string;
  }[];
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

  /* ---------- Reviews ---------- */
  getReviews(status: AdminReviewStatus = 'all', search = ''): Observable<IAdminReviewsResponse> {
    let params = new HttpParams();
    if (status && status !== 'all') params = params.set('status', status);
    if (search) params = params.set('search', search);
    return this.http.get<IAdminReviewsResponse>(`${this.baseUrl}/reviews`, { params });
  }

  updateReview(id: number, body: { adminReply?: string; isApproved?: boolean }): Observable<IAdminReview> {
    return this.http.put<IAdminReview>(`${this.baseUrl}/reviews/${id}`, body);
  }

  approveReview(id: number): Observable<IAdminReview> {
    return this.http.put<IAdminReview>(`${this.baseUrl}/reviews/${id}/approve`, {});
  }

  unapproveReview(id: number): Observable<IAdminReview> {
    return this.http.put<IAdminReview>(`${this.baseUrl}/reviews/${id}/unapprove`, {});
  }

  deleteReview(id: number) {
    return this.http.delete<{ id: number }>(`${this.baseUrl}/reviews/${id}`);
  }

  /* ---------- Discount codes ---------- */
  getDiscounts(status: AdminDiscountStatus = 'all', search = ''): Observable<IAdminDiscountsResponse> {
    let params = new HttpParams();
    if (status && status !== 'all') params = params.set('status', status);
    if (search) params = params.set('search', search);
    return this.http.get<IAdminDiscountsResponse>(`${this.baseUrl}/discounts`, { params });
  }

  createDiscount(body: IAdminDiscountRequest) {
    return this.http.post<{ id: number }>(`${this.baseUrl}/discounts`, body);
  }

  updateDiscount(id: number, body: IAdminDiscountRequest) {
    return this.http.put<{ id: number }>(`${this.baseUrl}/discounts/${id}`, body);
  }

  deleteDiscount(id: number) {
    return this.http.delete<{ id: number }>(`${this.baseUrl}/discounts/${id}`);
  }

  /* ---------- Delivery methods ---------- */
  getDeliveryMethodsAdmin(): Observable<{ items: IAdminDeliveryMethod[] }> {
    return this.http.get<{ items: IAdminDeliveryMethod[] }>(`${this.baseUrl}/delivery-methods`);
  }

  createDeliveryMethod(body: IAdminDeliveryMethodRequest) {
    return this.http.post<{ id: number }>(`${this.baseUrl}/delivery-methods`, body);
  }

  updateDeliveryMethod(id: number, body: IAdminDeliveryMethodRequest) {
    return this.http.put<{ id: number }>(`${this.baseUrl}/delivery-methods/${id}`, body);
  }

  deleteDeliveryMethod(id: number) {
    return this.http.delete<{ id: number }>(`${this.baseUrl}/delivery-methods/${id}`);
  }

  /* ---------- Partnerships ---------- */
  getPartnerships(status: AdminPartnershipStatus = 'all', search = ''): Observable<IAdminPartnershipsResponse> {
    let params = new HttpParams();
    if (status && status !== 'all') params = params.set('status', status);
    if (search) params = params.set('search', search);
    return this.http.get<IAdminPartnershipsResponse>(`${this.baseUrl}/partnerships`, { params });
  }

  updatePartnership(id: number, body: { status?: number; adminNote?: string }): Observable<IAdminPartnership> {
    return this.http.put<IAdminPartnership>(`${this.baseUrl}/partnerships/${id}`, body);
  }

  deletePartnership(id: number) {
    return this.http.delete<{ id: number }>(`${this.baseUrl}/partnerships/${id}`);
  }

  /* ---------- Site settings ---------- */
  getSettings(): Observable<IAdminSettings> {
    return this.http.get<IAdminSettings>(`${this.baseUrl}/settings`);
  }

  updateSettings(body: IAdminSettings): Observable<IAdminSettings> {
    return this.http.put<IAdminSettings>(`${this.baseUrl}/settings`, body);
  }

  /* ---------- Hero slides ---------- */
  getHeroSlides(): Observable<IAdminHeroSlidesResponse> {
    return this.http.get<IAdminHeroSlidesResponse>(`${this.baseUrl}/hero-slides`);
  }

  createHeroSlide(body: IAdminHeroSlideRequest) {
    return this.http.post<{ id: number }>(`${this.baseUrl}/hero-slides`, body);
  }

  updateHeroSlide(id: number, body: IAdminHeroSlideRequest) {
    return this.http.put<{ id: number }>(`${this.baseUrl}/hero-slides/${id}`, body);
  }

  deleteHeroSlide(id: number) {
    return this.http.delete<{ id: number }>(`${this.baseUrl}/hero-slides/${id}`);
  }

  reorderHeroSlides(ids: number[]) {
    return this.http.post<{ count: number }>(`${this.baseUrl}/hero-slides/reorder`, { ids });
  }

  uploadHeroImage(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<{ image: string; imageUrl: string }>(`${this.baseUrl}/hero-slides/upload-image`, formData);
  }

  /* ---------- Financial reports ---------- */
  getFinancialReport(range: AdminReportRange = 'all'): Observable<IAdminFinancialReport> {
    const params = new HttpParams().set('range', range);
    return this.http.get<IAdminFinancialReport>(`${this.baseUrl}/reports/financial`, { params });
  }

  /* ---------- Colored lens catalog ---------- */
  getLensSummary(): Observable<IAdminLensSummary> {
    return this.http.get<IAdminLensSummary>(`${this.baseUrl}/lens-catalog/summary`);
  }

  getLensProducts(filters: AdminLensProductFilters = {}): Observable<IAdminLensProductsResponse> {
    let params = new HttpParams();
    if (filters.search) params = params.set('search', filters.search);
    if (filters.brandId) params = params.set('brandId', String(filters.brandId));
    if (filters.categoryId) params = params.set('categoryId', String(filters.categoryId));
    if (filters.status && filters.status !== 'all') params = params.set('status', filters.status);
    return this.http.get<IAdminLensProductsResponse>(`${this.baseUrl}/lens-catalog/products`, { params });
  }

  getLensProduct(id: number): Observable<IAdminLensProduct> {
    return this.http.get<IAdminLensProduct>(`${this.baseUrl}/lens-catalog/products/${id}`);
  }

  createLensProduct(body: IAdminLensProductRequest) {
    return this.http.post<{ id: number }>(`${this.baseUrl}/lens-catalog/products`, body);
  }

  updateLensProduct(id: number, body: IAdminLensProductRequest) {
    return this.http.put<{ id: number }>(`${this.baseUrl}/lens-catalog/products/${id}`, body);
  }

  setLensProductPublished(id: number, isPublished: boolean) {
    return this.http.put<{ id: number; isPublished: boolean }>(`${this.baseUrl}/lens-catalog/products/${id}/publish`, { isPublished });
  }

  deleteLensProduct(id: number) {
    return this.http.delete<{ id: number }>(`${this.baseUrl}/lens-catalog/products/${id}`);
  }

  getLensBrands(): Observable<{ count: number; items: IAdminLensBrand[] }> {
    return this.http.get<{ count: number; items: IAdminLensBrand[] }>(`${this.baseUrl}/lens-catalog/brands`);
  }

  createLensBrand(body: IAdminLensBrandRequest) {
    return this.http.post<{ id: number }>(`${this.baseUrl}/lens-catalog/brands`, body);
  }

  updateLensBrand(id: number, body: IAdminLensBrandRequest) {
    return this.http.put<{ id: number }>(`${this.baseUrl}/lens-catalog/brands/${id}`, body);
  }

  deleteLensBrand(id: number) {
    return this.http.delete<{ id: number }>(`${this.baseUrl}/lens-catalog/brands/${id}`);
  }

  getLensCategories(): Observable<{ count: number; items: IAdminLensCategory[] }> {
    return this.http.get<{ count: number; items: IAdminLensCategory[] }>(`${this.baseUrl}/lens-catalog/categories`);
  }

  createLensCategory(body: IAdminLensCategoryRequest) {
    return this.http.post<{ id: number }>(`${this.baseUrl}/lens-catalog/categories`, body);
  }

  updateLensCategory(id: number, body: IAdminLensCategoryRequest) {
    return this.http.put<{ id: number }>(`${this.baseUrl}/lens-catalog/categories/${id}`, body);
  }

  deleteLensCategory(id: number) {
    return this.http.delete<{ id: number }>(`${this.baseUrl}/lens-catalog/categories/${id}`);
  }

  uploadLensAsset(productId: number, assetType: AdminLensAssetType, file: File, metadata = '') {
    const formData = new FormData();
    formData.append('assetType', assetType);
    if (metadata) formData.append('metadata', metadata);
    formData.append('file', file);
    return this.http.post<IAdminLensAsset>(`${this.baseUrl}/lens-catalog/products/${productId}/assets`, formData);
  }

  activateLensAsset(assetId: number) {
    return this.http.put<IAdminLensAsset>(`${this.baseUrl}/lens-catalog/assets/${assetId}/activate`, {});
  }

  deleteLensAsset(assetId: number) {
    return this.http.delete<{ id: number; promotedAssetId?: number | null; promotedVersion?: number | null }>(
      `${this.baseUrl}/lens-catalog/assets/${assetId}`
    );
  }

  getLensAuditLog(filters: { limit?: number; entityType?: string; search?: string } = {}): Observable<IAdminLensAuditResponse> {
    let params = new HttpParams();
    if (filters.limit) params = params.set('limit', String(filters.limit));
    if (filters.entityType && filters.entityType !== 'all') params = params.set('entityType', filters.entityType);
    if (filters.search) params = params.set('search', filters.search);
    return this.http.get<IAdminLensAuditResponse>(`${this.baseUrl}/lens-catalog/audit-log`, { params });
  }
}

/* ---------- Colored lens catalog types ---------- */
export type AdminLensAssetType = 'texture' | 'mask' | 'reference' | 'image';
export type AdminLensProductStatus = 'all' | 'published' | 'draft';

export interface AdminLensProductFilters {
  search?: string;
  brandId?: number | null;
  categoryId?: number | null;
  status?: AdminLensProductStatus;
}

export interface IAdminLensBrand {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  isActive: boolean;
  productCount: number;
  created?: string;
  lastModified?: string | null;
}

export interface IAdminLensBrandRequest {
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
}

export interface IAdminLensCategory {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  parentId?: number | null;
  isActive: boolean;
  sortOrder: number;
  productCount: number;
  created?: string;
  lastModified?: string | null;
}

export interface IAdminLensCategoryRequest {
  name: string;
  slug: string;
  description: string;
  parentId: number | null;
  isActive: boolean;
  sortOrder: number;
}

export interface IAdminLensAsset {
  id: number;
  productId: number;
  assetType: AdminLensAssetType | string;
  storageKey: string;
  url: string;
  version: number;
  isCurrent: boolean;
  contentType?: string | null;
  sizeBytes?: number;
  originalFileName?: string | null;
  metadata?: string | null;
  created?: string;
  lastModified?: string | null;
}

export interface IAdminLensProduct {
  id: number;
  brandId: number;
  categoryId: number;
  brand?: { id: number; name: string; slug: string; isActive: boolean } | null;
  category?: { id: number; name: string; slug: string; isActive: boolean } | null;
  name: string;
  slug: string;
  colorName: string;
  colorFamily?: string | null;
  colorHex: string;
  description?: string | null;
  modelCode?: string | null;
  tones?: string | null;
  diameterMm?: number | null;
  baseCurveMm?: number | null;
  powerRange?: string | null;
  material?: string | null;
  waterContent?: number | null;
  isNew: boolean;
  isPublished: boolean;
  sortOrder: number;
  textureUrl?: string | null;
  maskUrl?: string | null;
  referenceUrl?: string | null;
  imageUrl?: string | null;
  assets: IAdminLensAsset[];
  created?: string;
  lastModified?: string | null;
}

export interface IAdminLensProductRequest {
  brandId: number;
  categoryId: number;
  name: string;
  slug: string;
  colorName: string;
  colorFamily: string;
  colorHex: string;
  description: string;
  modelCode: string;
  tones: string;
  diameterMm: number | null;
  baseCurveMm: number | null;
  powerRange: string;
  material: string;
  waterContent: number | null;
  isNew: boolean;
  isPublished: boolean;
  sortOrder: number;
}

export interface IAdminLensProductsResponse {
  filters: {
    brands: Array<{ id: number; name: string; slug: string; isActive: boolean }>;
    categories: Array<{ id: number; name: string; slug: string; isActive: boolean }>;
  };
  counts: { all: number; published: number; draft: number };
  count: number;
  items: IAdminLensProduct[];
}

export interface IAdminLensAuditEntry {
  id: number;
  adminUserId?: string | null;
  adminUserName?: string | null;
  action: string;
  entityType: string;
  entityId?: number | null;
  details?: string | null;
  createdAt: string;
}

export interface IAdminLensSummary {
  products: { all: number; published: number; draft: number; newItems: number };
  brands: { all: number; active: number };
  categories: { all: number; active: number };
  assets: { all: number; current: number };
  recentAudit: IAdminLensAuditEntry[];
}

export interface IAdminLensAuditResponse {
  total: number;
  count: number;
  items: IAdminLensAuditEntry[];
}
