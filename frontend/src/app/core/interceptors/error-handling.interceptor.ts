import { Injectable } from '@angular/core';
import { HttpRequest, HttpHandler, HttpEvent, HttpInterceptor, HttpErrorResponse } from '@angular/common/http';
import { catchError, Observable, throwError } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { Router } from '@angular/router';

@Injectable()
export class ErrorHandlingInterceptor implements HttpInterceptor {
  constructor(private toast: ToastrService, private router: Router) {}
  //TODO handle Errors
  intercept(request: HttpRequest<any>, next: HttpHandler): Observable<any> {
    return next.handle(request).pipe(
      catchError((error: HttpErrorResponse) => {
        if (error) {
          const base = error.error;
          const statusCode = base?.statusCode ?? error.status;
          // Lens catalog endpoints (public detail + admin panel) render their own 404/error states.
          const isLensCatalog = /\/lens-catalog(\/|$)/i.test(request.url || '');
          switch (statusCode) {
            case 401:
              this.toast.error(base?.message);
              break;
            case 404:
              if (!isLensCatalog) {
                this.router.navigateByUrl('/notFound');
                this.toast.error(base?.message);
              }
              break;
            case 500:
              if (!isLensCatalog) this.router.navigateByUrl('/serverError');
              this.toast.error(base?.message);
              break;
            default:
              this.toast.error(base?.message);
              break;
          }
        }
        return throwError(() => {
          // console.log(error);
          return error;
        });
      })
    );
  }
}
