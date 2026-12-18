import { ToastrService } from 'ngx-toastr';
import { Register } from './../../shared/models/user';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { BreadcrumbService } from 'xng-breadcrumb';
import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AccountService } from '../account.service';

@Component({ changeDetection: ChangeDetectionStrategy.Default, standalone: false,
  selector: 'app-register',
  templateUrl: './register.component.html',
  styleUrls: ['./register.component.scss']
})
export class RegisterComponent implements OnInit {
  constructor(
    private bcService: BreadcrumbService,
    private accountService: AccountService,
    private router: Router,
    private toast: ToastrService
  ) {}
  form = new FormGroup({
    phoneNumber: new FormControl('', [Validators.required, Validators.minLength(11), Validators.maxLength(11)]),
    password: new FormControl('', [
      Validators.required,
      Validators.minLength(6),
      Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/)
    ]),
    displayName: new FormControl('', [Validators.required, Validators.minLength(3), Validators.maxLength(50)])
  });
  ngOnInit(): void {
    this.bcService.set('@register', 'ثبت نام در سایت');
  }

  onSubmit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.accountService.register(<Register>this.form.value).subscribe(() => {
      this.toast.success('حساب کاربری شما با موفقیت ساخته شد');
      this.router.navigateByUrl('/');
    });
  }
}
