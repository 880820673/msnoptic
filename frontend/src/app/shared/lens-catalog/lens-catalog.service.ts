import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { LENS_PRESETS, calibrationForModel } from '../lens-engine/lens-presets';
import { LensCatalogModel, LensPreset } from '../lens-engine/lens-types';

export interface LensCatalogApiBrand {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
}

export interface LensCatalogApiCategory {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  parentId?: number | null;
  sortOrder?: number;
}

export interface LensCatalogApiAsset {
  id: number;
  assetType: 'texture' | 'mask' | 'reference' | 'image' | string;
  version: number;
  url: string;
  isCurrent: boolean;
  contentType?: string | null;
  sizeBytes?: number;
  originalFileName?: string | null;
  metadata?: string | null;
}

export interface LensCatalogApiModel {
  id: number;
  slug: string;
  name: string;
  brand: LensCatalogApiBrand;
  category: LensCatalogApiCategory;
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
  textureUrl?: string | null;
  maskUrl?: string | null;
  referenceUrl?: string | null;
  imageUrl?: string | null;
  assets?: LensCatalogApiAsset[];
  created?: string;
  lastModified?: string | null;
}

export interface LensCatalogFacetBrand {
  id: number;
  name: string;
  slug: string;
  count: number;
}

export interface LensCatalogFacetCategory {
  id: number;
  name: string;
  slug: string;
  count: number;
}

export interface LensCatalogFacetColorFamily {
  name: string;
  count: number;
}

export interface LensCatalogFilters {
  brands: LensCatalogFacetBrand[];
  categories: LensCatalogFacetCategory[];
  colorFamilies: LensCatalogFacetColorFamily[];
}

export interface LensCatalogListResponse {
  filters: LensCatalogFilters;
  count: number;
  total: number;
  items: LensCatalogApiModel[];
}

export interface LensCatalogQuery {
  brand?: string;
  category?: string;
  colorFamily?: string;
  search?: string;
}

export const SPH_NOT_STATED = 'در کاتالوگ درج نشده';

/** Persian label for a tone suffix ("3T" → "۳ تن" is formatted by the caller). */
export function tonesNumber(tones?: string | null): 1 | 2 | 3 | null {
  if (!tones) return null;
  const match = /^([1-3])T$/i.exec(tones.trim());
  return match ? (Number(match[1]) as 1 | 2 | 3) : null;
}

/** Small teal/hazel eye preview used for swatches and cards. */
export function lensSwatchGradient(color: string): string {
  return (
    'radial-gradient(circle at 36% 32%, rgba(255,255,255,0.8), rgba(255,255,255,0) 36%), ' +
    `radial-gradient(circle at 50% 50%, ${color} 0 43%, #2b1d14 44% 53%, #efe9df 54% 100%)`
  );
}

/** Converts Latin digits to Persian digits without relying on locale registration. */
export function faDigits(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const digits = '۰۱۲۳۴۵۶۷۸۹';
  return String(value).replace(/\d/g, (d) => digits[Number(d)]);
}

@Injectable({
  providedIn: 'root'
})
export class LensCatalogApiService {
  private readonly baseUrl = `${environment.backendUrl}/lens-catalog`;

  constructor(private http: HttpClient) {}

  getModels(query: LensCatalogQuery = {}): Observable<LensCatalogListResponse> {
    let params = new HttpParams();
    if (query.brand) params = params.set('brand', query.brand);
    if (query.category) params = params.set('category', query.category);
    if (query.colorFamily) params = params.set('colorFamily', query.colorFamily);
    if (query.search) params = params.set('search', query.search);
    return this.http.get<LensCatalogListResponse>(`${this.baseUrl}/models`, { params });
  }

  getModel(idOrSlug: string | number): Observable<LensCatalogApiModel> {
    return this.http.get<LensCatalogApiModel>(`${this.baseUrl}/models/${encodeURIComponent(String(idOrSlug))}`);
  }

  /**
   * Resolves an asset URL returned by the catalog API. Absolute URLs are kept as-is;
   * relative paths are served from the backend host (or same origin in the combined deployment).
   */
  resolveAssetUrl(url?: string | null): string {
    if (!url) return '';
    if (/^(data:|blob:)/i.test(url)) return url;
    if (/^https?:\/\//i.test(url)) {
      // The API builds absolute URLs from its BackendUrl setting; when the API is proxied behind
      // the frontend origin (production single-origin), keep the path on the current origin if the
      // backend host differs from where the API itself was loaded from.
      try {
        const backendBase = new URL(environment.backendUrl, window.location.origin);
        const asset = new URL(url);
        if (environment.backendUrl.startsWith('/')) {
          // Same-origin backend (environment.backendUrl = "/api"): only the path matters.
          return asset.pathname + asset.search;
        }
        return asset.href;
      } catch {
        return url;
      }
    }
    const base = environment.backendUrl.replace(/\/api\/?$/, '');
    return base + (url.startsWith('/') ? url : '/' + url);
  }

  /** Maps an API product to a LensPreset understood by the try-on engine (catalog stays outside the engine). */
  toPreset(dto: LensCatalogApiModel): LensPreset {
    const model: LensCatalogModel = {
      id: dto.slug,
      name: dto.name,
      colorLabel: dto.colorName,
      swatch: dto.colorHex,
      tones: tonesNumber(dto.tones),
      dia: dto.diameterMm ?? null,
      bc: dto.baseCurveMm ?? null,
      sph: dto.powerRange && dto.powerRange.trim() ? dto.powerRange.trim() : SPH_NOT_STATED,
      collection: dto.category?.slug === 'fuzzy' ? 'fuzzy' : 'pcon',
      isNew: !!dto.isNew,
      categoryName: dto.category?.name,
      brandName: dto.brand?.name,
      material: dto.material,
      waterContent: dto.waterContent
    };
    const resolved = this.resolveAssetUrl(dto.textureUrl);
    const staticMatch = LENS_PRESETS.find((p) => p.id === dto.slug);
    return {
      id: dto.slug,
      name: dto.name,
      colorLabel: dto.colorName,
      swatch: dto.colorHex,
      textureUrl: resolved || staticMatch?.textureUrl || '',
      calibration: calibrationForModel(model),
      catalog: model
    };
  }
}
