import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import {
  faDigits,
  LensCatalogApiModel,
  LensCatalogApiService,
  lensSwatchGradient,
  SPH_NOT_STATED
} from '../../shared/lens-catalog/lens-catalog.service';

interface SpecRow {
  label: string;
  value: string;
  ltr?: boolean;
}

interface GalleryAsset {
  type: string;
  label: string;
  url: string;
}

@Component({
  selector: 'app-lens-detail',
  standalone: true,
  imports: [CommonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.Default,
  templateUrl: './lens-detail.component.html',
  styleUrls: ['./lens-detail.component.scss']
})
export class LensDetailComponent implements OnInit, OnDestroy {
  readonly faDigits = faDigits;
  readonly swatchGradient = lensSwatchGradient;
  readonly sphNotStated = SPH_NOT_STATED;

  loading = true;
  notFound = false;
  error = '';
  model: LensCatalogApiModel | null = null;
  similar: LensCatalogApiModel[] = [];
  activeSlug = '';

  private seq = 0;
  private paramSub?: Subscription;

  constructor(
    private readonly api: LensCatalogApiService,
    private readonly route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.paramSub = this.route.paramMap.subscribe((params) => {
      this.load((params.get('slug') || '').trim());
    });
  }

  ngOnDestroy(): void {
    this.paramSub?.unsubscribe();
    this.seq++;
  }

  retry(): void {
    this.load(this.activeSlug);
  }

  private load(slug: string): void {
    const seq = ++this.seq;
    this.activeSlug = slug;
    this.loading = true;
    this.notFound = false;
    this.error = '';
    this.model = null;
    this.similar = [];
    if (!slug) {
      this.loading = false;
      this.notFound = true;
      return;
    }
    this.api.getModel(slug).subscribe({
      next: (res) => {
        if (seq !== this.seq) return;
        this.model = res;
        this.loading = false;
        this.loadSimilar(res, seq);
      },
      error: (err) => {
        if (seq !== this.seq) return;
        this.loading = false;
        if (err instanceof HttpErrorResponse && err.status === 404) {
          this.notFound = true;
        } else {
          this.error = 'دریافت اطلاعات این مدل لنز ناموفق بود. اتصال خود را بررسی کنید و دوباره تلاش کنید.';
        }
      }
    });
  }

  private loadSimilar(model: LensCatalogApiModel, seq: number): void {
    const categorySlug = model.category?.slug;
    if (!categorySlug) return;
    this.api.getModels({ category: categorySlug }).subscribe({
      next: (res) => {
        if (seq !== this.seq) return;
        this.similar = (res?.items ?? []).filter((x) => x.slug !== model.slug).slice(0, 4);
      },
      error: () => {
        // The similar-models strip is optional; ignore failures quietly.
      }
    });
  }

  get coverUrl(): string {
    return this.api.resolveAssetUrl(this.model?.imageUrl);
  }

  get textureUrl(): string {
    return this.api.resolveAssetUrl(this.model?.textureUrl || this.model?.imageUrl);
  }

  get galleryAssets(): GalleryAsset[] {
    const m = this.model;
    if (!m) return [];
    const list: GalleryAsset[] = [];
    const texture = this.api.resolveAssetUrl(m.textureUrl);
    if (texture) list.push({ type: 'texture', label: 'بافت رندر (Texture)', url: texture });
    const reference = this.api.resolveAssetUrl(m.referenceUrl);
    if (reference) list.push({ type: 'reference', label: 'تصویر مرجع', url: reference });
    const mask = this.api.resolveAssetUrl(m.maskUrl);
    if (mask) list.push({ type: 'mask', label: 'ماسک رندر (Mask)', url: mask });
    return list;
  }

  get tonesLabel(): string {
    const tones = this.model?.tones;
    if (!tones) return 'بدون پسوند T در کاتالوگ';
    const count = tones.startsWith('1') ? 'تک‌رنگ' : tones.startsWith('2') ? 'دورنگ' : 'سه‌رنگ';
    return `${tones.toUpperCase()} (${count})`;
  }

  get specRows(): SpecRow[] {
    const m = this.model;
    if (!m) return [];
    const notStated = 'در کاتالوگ درج نشده';
    const power = m.powerRange && m.powerRange.trim() ? m.powerRange.trim() : '';
    return [
      { label: 'برند', value: m.brand?.name || '—' },
      { label: 'سری / دسته‌بندی', value: m.category?.name || '—' },
      { label: 'نام رنگ', value: m.colorName || '—' },
      { label: 'خانوادهٔ رنگ', value: m.colorFamily || '—' },
      { label: 'تعداد تن چاپی', value: this.tonesLabel },
      { label: 'قطر کل — DIA (میلی‌متر)', value: m.diameterMm != null ? faDigits(String(m.diameterMm)) : notStated, ltr: m.diameterMm != null },
      { label: 'خمیدگی پایه — BC (میلی‌متر)', value: m.baseCurveMm != null ? faDigits(String(m.baseCurveMm)) : notStated, ltr: m.baseCurveMm != null },
      { label: 'بازهٔ توان — SPH', value: power || SPH_NOT_STATED, ltr: !!power },
      { label: 'جنس ماده', value: m.material || notStated, ltr: !!m.material },
      { label: 'درصد آب', value: m.waterContent != null ? `${faDigits(String(m.waterContent))}٪` : notStated },
      { label: 'کد / شناسهٔ مدل', value: m.modelCode || 'در کاتالوگ درج نشده', ltr: !!m.modelCode }
    ];
  }

  textureOf(item: LensCatalogApiModel): string {
    return this.api.resolveAssetUrl(item.textureUrl || item.imageUrl);
  }

  imageOf(item: LensCatalogApiModel): string {
    return this.api.resolveAssetUrl(item.imageUrl);
  }

  diaLabel(item: LensCatalogApiModel): string {
    return item.diameterMm != null ? `${faDigits(String(item.diameterMm))} mm` : '—';
  }
}
