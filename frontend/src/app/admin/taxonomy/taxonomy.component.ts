import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { AdminService, IAdminTaxonomy, IAdminTaxonomyRequest } from '../admin.service';

@Component({
  standalone: false,
  selector: 'app-admin-taxonomy',
  templateUrl: './taxonomy.component.html',
  styleUrls: ['./taxonomy.component.scss']
})
export class TaxonomyComponent implements OnInit {
  kind: 'brands' | 'types' = 'brands';
  items: IAdminTaxonomy[] = [];
  loading = true;
  saving = false;
  showForm = false;
  editingId: number | null = null;
  confirmId: number | null = null;
  form: FormGroup;

  constructor(
    private admin: AdminService,
    private route: ActivatedRoute,
    private fb: FormBuilder,
    private toast: ToastrService,
    private cdr: ChangeDetectorRef
  ) {
    this.form = this.fb.group({
      title: ['', [Validators.required, Validators.maxLength(100)]],
      summary: ['', Validators.maxLength(100)],
      description: ['', Validators.maxLength(500)],
      isActive: [true]
    });
  }

  get isBrands(): boolean {
    return this.kind === 'brands';
  }

  get singular(): string {
    return this.isBrands ? 'برند' : 'دسته‌بندی';
  }

  get plural(): string {
    return this.isBrands ? 'برندها' : 'دسته‌بندی‌ها';
  }

  ngOnInit(): void {
    this.kind = this.route.snapshot.data['kind'] === 'types' ? 'types' : 'brands';
    this.load();
  }

  private refresh(): void {
    this.cdr.detectChanges();
  }

  load(): void {
    this.loading = true;
    const req$ = this.isBrands ? this.admin.getBrands() : this.admin.getTypes();
    req$.subscribe({
      next: (res) => {
        this.items = res;
        this.loading = false;
        this.refresh();
      },
      error: () => {
        this.loading = false;
        this.refresh();
      }
    });
  }

  openCreate(): void {
    this.editingId = null;
    this.form.reset({ title: '', summary: '', description: '', isActive: true });
    this.showForm = true;
  }

  openEdit(item: IAdminTaxonomy): void {
    this.editingId = item.id;
    this.form.reset({
      title: item.title,
      summary: item.summary || '',
      description: item.description || '',
      isActive: item.isActive
    });
    this.showForm = true;
  }

  closeForm(): void {
    this.showForm = false;
    this.editingId = null;
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.refresh();
      return;
    }
    const body = this.form.getRawValue() as IAdminTaxonomyRequest;
    this.saving = true;
    const isEdit = !!this.editingId;
    const request$ = this.isBrands
      ? isEdit
        ? this.admin.updateBrand(this.editingId!, body)
        : this.admin.createBrand(body)
      : isEdit
        ? this.admin.updateType(this.editingId!, body)
        : this.admin.createType(body);

    request$.subscribe({
      next: () => {
        this.saving = false;
        this.toast.success(isEdit ? `${this.singular} ویرایش شد` : `${this.singular} جدید اضافه شد`);
        this.closeForm();
        this.load();
      },
      error: () => {
        this.saving = false;
        this.refresh();
      }
    });
  }

  confirmDelete(item: IAdminTaxonomy): void {
    this.confirmId = item.id;
  }

  cancelDelete(): void {
    this.confirmId = null;
  }

  deleteItem(item: IAdminTaxonomy): void {
    const req$ = this.isBrands ? this.admin.deleteBrand(item.id) : this.admin.deleteType(item.id);
    req$.subscribe({
      next: () => {
        this.confirmId = null;
        this.toast.success(`${this.singular} حذف شد`);
        this.load();
      },
      error: () => {
        this.confirmId = null;
        this.refresh();
      }
    });
  }

  fieldInvalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.invalid && c.touched;
  }
}
