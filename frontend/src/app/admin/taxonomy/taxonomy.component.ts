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

  get editingItem(): IAdminTaxonomy | null {
    return this.editingId ? this.items.find((x) => x.id === this.editingId) || null : null;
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
    this.refresh();
    const request$ = this.isBrands ? this.admin.getBrands() : this.admin.getTypes();
    request$.subscribe({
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

  resetForm(): void {
    this.editingId = null;
    this.form.reset({ title: '', summary: '', description: '', isActive: true });
  }

  openEdit(item: IAdminTaxonomy): void {
    this.editingId = item.id;
    this.form.reset({
      title: item.title,
      summary: item.summary || '',
      description: item.description || '',
      isActive: item.isActive
    });
    this.form.markAsUntouched();
    this.refresh();
  }

  cancelEdit(): void {
    this.resetForm();
    this.refresh();
  }

  submit(): void {
    if (this.saving) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.refresh();
      return;
    }
    const body = this.form.getRawValue() as IAdminTaxonomyRequest;
    this.saving = true;
    this.refresh();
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
        this.resetForm();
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
    this.refresh();
  }

  cancelDelete(): void {
    this.confirmId = null;
    this.refresh();
  }

  deleteItem(item: IAdminTaxonomy): void {
    const request$ = this.isBrands ? this.admin.deleteBrand(item.id) : this.admin.deleteType(item.id);
    request$.subscribe({
      next: () => {
        this.confirmId = null;
        this.toast.success(`${this.singular} حذف شد`);
        if (this.editingId === item.id) this.resetForm();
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
