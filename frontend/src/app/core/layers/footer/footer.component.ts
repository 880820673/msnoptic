import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { ToastrService } from 'ngx-toastr';

@Component({ changeDetection: ChangeDetectionStrategy.Default, standalone: false,
  selector: 'app-footer',
  templateUrl: './footer.component.html',
  styleUrls: ['./footer.component.scss']
})
export class FooterComponent implements OnInit {

  constructor(private toast: ToastrService) { }

  ngOnInit(): void {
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
}
