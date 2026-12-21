import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { AdminService, IAdminSettings } from '../admin.service';

@Component({
  standalone: false,
  selector: 'app-admin-settings',
  templateUrl: './settings.component.html',
  styleUrls: ['./settings.component.scss']
})
export class SettingsComponent implements OnInit {
  loading = true;
  saving = false;
  loaded = false;
  form: FormGroup;

  private readonly urlPattern = /^(https?:\/\/\S+)?$/;
  private readonly emailPattern = /^([^@\s]+@[^@\s]+\.[^@\s]+)?$/;
  private readonly phonePattern = /^0\d{9,10}$/;

  constructor(
    private admin: AdminService,
    private fb: FormBuilder,
    private toast: ToastrService,
    private cdr: ChangeDetectorRef
  ) {
    this.form = this.fb.group({
      siteName: ['', [Validators.required, Validators.maxLength(100)]],
      brandNameFa: ['', [Validators.required, Validators.maxLength(100)]],
      phone: ['', [Validators.required, Validators.pattern(this.phonePattern)]],
      email: ['', [Validators.maxLength(120), Validators.pattern(this.emailPattern)]],
      address: ['', [Validators.maxLength(300)]],
      workingHours: ['', [Validators.maxLength(120)]],
      instagramUrl: ['', [Validators.maxLength(300), Validators.pattern(this.urlPattern)]],
      telegramUrl: ['', [Validators.maxLength(300), Validators.pattern(this.urlPattern)]],
      whatsappUrl: ['', [Validators.maxLength(300), Validators.pattern(this.urlPattern)]],
      youtubeUrl: ['', [Validators.maxLength(300), Validators.pattern(this.urlPattern)]],
      footerAbout: ['', [Validators.maxLength(600)]],
      announcementText: ['', [Validators.maxLength(200)]],
      newsletterTitle: ['', [Validators.maxLength(120)]],
      newsletterText: ['', [Validators.maxLength(500)]],
      shippingNote: ['', [Validators.maxLength(300)]]
    });
  }

  ngOnInit(): void {
    this.load();
  }

  private refresh(): void {
    this.cdr.detectChanges();
  }

  load(): void {
    this.loading = true;
    this.refresh();
    this.admin.getSettings().subscribe({
      next: (res) => {
        this.loading = false;
        this.applySettings(res);
        this.refresh();
      },
      error: () => {
        this.loading = false;
        this.refresh();
      }
    });
  }

  private applySettings(res: IAdminSettings): void {
    this.form.reset({
      siteName: res.siteName || '',
      brandNameFa: res.brandNameFa || '',
      phone: res.phone || '',
      email: res.email || '',
      address: res.address || '',
      workingHours: res.workingHours || '',
      instagramUrl: res.instagramUrl || '',
      telegramUrl: res.telegramUrl || '',
      whatsappUrl: res.whatsappUrl || '',
      youtubeUrl: res.youtubeUrl || '',
      footerAbout: res.footerAbout || '',
      announcementText: res.announcementText || '',
      newsletterTitle: res.newsletterTitle || '',
      newsletterText: res.newsletterText || '',
      shippingNote: res.shippingNote || ''
    });
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.loaded = true;
  }

  fieldInvalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.invalid && c.touched;
  }

  normalizePhoneControl(): void {
    const ctrl = this.form.get('phone');
    if (!ctrl) return;
    const normalized = this.normalizeDigits(String(ctrl.value || '')).replace(/\D/g, '');
    if (normalized !== ctrl.value) {
      ctrl.setValue(normalized);
      ctrl.markAsTouched();
      this.refresh();
    }
  }

  private normalizeDigits(value: string): string {
    return (value || '')
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  }

  resetToSaved(): void {
    if (this.loading || this.saving) return;
    this.load();
    this.toast.info('مقادیر ذخیره‌شده بازیابی شد');
  }

  save(): void {
    if (this.saving) return;
    this.normalizePhoneControl();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.refresh();
      this.toast.error('لطفاً خطاهای فرم را بررسی و برطرف کنید');
      return;
    }
    const raw = this.form.getRawValue();
    const body: IAdminSettings = {
      siteName: String(raw.siteName || '').trim(),
      brandNameFa: String(raw.brandNameFa || '').trim(),
      phone: this.normalizeDigits(String(raw.phone || '')).replace(/\D/g, ''),
      email: String(raw.email || '').trim(),
      address: String(raw.address || '').trim(),
      workingHours: String(raw.workingHours || '').trim(),
      instagramUrl: String(raw.instagramUrl || '').trim(),
      telegramUrl: String(raw.telegramUrl || '').trim(),
      whatsappUrl: String(raw.whatsappUrl || '').trim(),
      youtubeUrl: String(raw.youtubeUrl || '').trim(),
      footerAbout: String(raw.footerAbout || '').trim(),
      announcementText: String(raw.announcementText || '').trim(),
      newsletterTitle: String(raw.newsletterTitle || '').trim(),
      newsletterText: String(raw.newsletterText || '').trim(),
      shippingNote: String(raw.shippingNote || '').trim()
    };
    this.saving = true;
    this.refresh();
    this.admin.updateSettings(body).subscribe({
      next: (res) => {
        this.saving = false;
        this.applySettings(res);
        this.toast.success('تنظیمات سایت ذخیره شد و در فروشگاه اعمال می‌شود');
        this.refresh();
      },
      error: () => {
        this.saving = false;
        this.refresh();
      }
    });
  }
}
