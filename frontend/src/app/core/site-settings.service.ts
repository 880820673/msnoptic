import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

export interface ISiteSettings {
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

export interface IPartnershipRequest {
  brandName: string;
  contactName: string;
  phoneNumber: string;
  email?: string;
  website?: string;
  instagram?: string;
  category?: string;
  message?: string;
}

export const DEFAULT_SITE_SETTINGS: ISiteSettings = {
  siteName: 'MSN OPTIC',
  brandNameFa: 'عینک مهندس',
  phone: '09153034355',
  email: 'info@msnoptic.com',
  address: 'تهران، فروشگاه عینک مهندس',
  workingHours: 'هر روز، ۱۰ صبح تا ۹ شب',
  instagramUrl: 'https://instagram.com/msnoptic',
  telegramUrl: 'https://t.me/msnoptic',
  whatsappUrl: 'https://wa.me/989153034355',
  youtubeUrl: 'https://youtube.com/@msnoptic',
  footerAbout:
    'فروشگاه تخصصی عینک؛ جایی که وضوح دید با طراحی اصیل و استایل شخصی گره می‌خورد. فریم‌های اورجینال برندهای معتبر، همراه با تست فریم مجازی روی چهره شما، ضمانت اصالت و ارسال سریع به سراسر کشور.',
  announcementText: 'کد تخفیف MSN20 — ۲۰٪ تخفیف اولین خرید',
  newsletterTitle: 'اولین نفری باشید که کالکشن‌های تازه را می‌بیند',
  newsletterText:
    'هر هفته یک ایمیل کوتاه درباره فریم‌های تازه، تخفیف‌های ویژه و راهنمای انتخاب فریم مناسب فرم صورتتان.',
  shippingNote: 'ارسال سریع به سراسر کشور؛ تحویل ۱ تا ۴ روز کاری'
};

@Injectable({
  providedIn: 'root'
})
export class SiteSettingsService {
  private backendUrl = environment.backendUrl;
  private settingsSubject = new BehaviorSubject<ISiteSettings>({ ...DEFAULT_SITE_SETTINGS });
  settings$: Observable<ISiteSettings> = this.settingsSubject.asObservable();
  private loaded = false;

  constructor(private http: HttpClient) {}

  get current(): ISiteSettings {
    return this.settingsSubject.value;
  }

  load(force = false): void {
    if (this.loaded && !force) return;
    this.loaded = true;
    this.http.get<ISiteSettings>(`${this.backendUrl}/site-settings`).subscribe({
      next: (res) => {
        this.settingsSubject.next({ ...DEFAULT_SITE_SETTINGS, ...(res || {}) });
      },
      error: () => {
        this.loaded = false;
      }
    });
  }

  submitPartnership(body: IPartnershipRequest): Observable<{ id: number; message: string }> {
    return this.http.post<{ id: number; message: string }>(`${this.backendUrl}/partnership`, body);
  }
}
