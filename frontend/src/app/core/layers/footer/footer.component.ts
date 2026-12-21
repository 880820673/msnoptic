import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { Observable, Subscription } from 'rxjs';
import {
  DEFAULT_SITE_SETTINGS,
  IPartnershipRequest,
  ISiteSettings,
  SiteSettingsService
} from '../../site-settings.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Default,
  standalone: false,
  selector: 'app-footer',
  templateUrl: './footer.component.html',
  styleUrls: ['./footer.component.scss']
})
export class FooterComponent implements OnInit, OnDestroy {
  settings$: Observable<ISiteSettings>;
  settings: ISiteSettings = { ...DEFAULT_SITE_SETTINGS };
  partnershipOpen = false;
  sending = false;
  partnershipForm: FormGroup;

  private settingsSub?: Subscription;
  private readonly phonePattern = /^0\d{9,10}$/;
  private readonly urlPattern = /^(https?:\/\/\S+)?$/;
  private readonly emailPattern = /^([^@\s]+@[^@\s]+\.[^@\s]+)?$/;

  constructor(
    private toast: ToastrService,
    private siteSettings: SiteSettingsService,
    private fb: FormBuilder,
    private cdr: ChangeDetectorRef
  ) {
    this.settings$ = this.siteSettings.settings$;
    this.partnershipForm = this.fb.group({
      brandName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      contactName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      phoneNumber: ['', [Validators.required, Validators.pattern(this.phonePattern)]],
      email: ['', [Validators.maxLength(120), Validators.pattern(this.emailPattern)]],
      website: ['', [Validators.maxLength(300), Validators.pattern(this.urlPattern)]],
      instagram: ['', [Validators.maxLength(300), Validators.pattern(this.urlPattern)]],
      category: ['', [Validators.maxLength(100)]],
      message: ['', [Validators.maxLength(1000)]]
    });
  }

  ngOnInit(): void {
    this.settingsSub = this.settings$.subscribe((s) => {
      this.settings = s;
      this.cdr.detectChanges();
    });
    this.siteSettings.load();
  }

  ngOnDestroy(): void {
    this.settingsSub?.unsubscribe();
  }

  scrollTop(): void {
    const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  }

  onNewsletterSubmit(event: Event) {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const input = form?.querySelector('input[type="email"]') as HTMLInputElement | null;
    const value = (input?.value || '').trim();
    if (!value || !input?.checkValidity()) {
      this.toast.error('لطفاً یک ایمیل معتبر وارد کنید');
      input?.focus();
      return;
    }
    this.toast.success('عضویت شما در خبرنامه ثبت شد');
    input.value = '';
  }

  openPartnership(): void {
    this.partnershipOpen = true;
    this.cdr.detectChanges();
  }

  closePartnership(): void {
    if (this.sending) return;
    this.partnershipOpen = false;
    this.cdr.detectChanges();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.partnershipOpen && !this.sending) this.closePartnership();
  }

  fieldInvalid(name: string): boolean {
    const ctrl = this.partnershipForm.get(name);
    return !!ctrl && ctrl.invalid && ctrl.touched;
  }

  normalizePhoneControl(): void {
    const ctrl = this.partnershipForm.get('phoneNumber');
    if (!ctrl) return;
    const normalized = this.toEnglishDigits(String(ctrl.value || '')).replace(/\D/g, '');
    if (normalized !== ctrl.value) {
      ctrl.setValue(normalized);
      ctrl.markAsTouched();
      this.cdr.detectChanges();
    }
  }

  private toEnglishDigits(value: string): string {
    return (value || '')
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  }

  submitPartnership(): void {
    if (this.sending) return;
    this.normalizePhoneControl();
    if (this.partnershipForm.invalid) {
      this.partnershipForm.markAllAsTouched();
      this.toast.error('لطفاً فیلدهای الزامی را کامل و صحیح وارد کنید');
      this.cdr.detectChanges();
      return;
    }
    const raw = this.partnershipForm.getRawValue();
    const body: IPartnershipRequest = {
      brandName: String(raw.brandName || '').trim(),
      contactName: String(raw.contactName || '').trim(),
      phoneNumber: String(raw.phoneNumber || '').trim(),
      email: String(raw.email || '').trim(),
      website: String(raw.website || '').trim(),
      instagram: String(raw.instagram || '').trim(),
      category: String(raw.category || '').trim(),
      message: String(raw.message || '').trim()
    };
    this.sending = true;
    this.cdr.detectChanges();
    this.siteSettings.submitPartnership(body).subscribe({
      next: (res) => {
        this.sending = false;
        this.partnershipOpen = false;
        this.partnershipForm.reset({
          brandName: '',
          contactName: '',
          phoneNumber: '',
          email: '',
          website: '',
          instagram: '',
          category: '',
          message: ''
        });
        this.partnershipForm.markAsUntouched();
        this.toast.success(res?.message || 'درخواست همکاری شما با موفقیت ثبت شد');
        this.cdr.detectChanges();
      },
      error: () => {
        this.sending = false;
        this.cdr.detectChanges();
      }
    });
  }
}
