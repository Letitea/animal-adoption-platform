import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AdminAnimal } from '../animal.model';
import {
  AnimalFormValue, FormErrors, SIZES, checkPhotoFile, serverErrors, toRequestBody, validateAnimalForm,
} from './animal-form.logic';

const EMPTY_FORM: AnimalFormValue = {
  name: '', species: '', size: '', monthly_cost: '', photo_url: '', breed: '', age: '', gender: '',
  neutered: '', vaccine_status: '', personality: '', description: '',
};

/** 新增（/admin/animals/new）與編輯（/admin/animals/:id/edit）動物 */
@Component({
  selector: 'app-animal-form',
  imports: [RouterLink],
  templateUrl: './animal-form.component.html',
  styleUrl: './admin.css',
})
export class AnimalFormComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  /** 路由參數 :id；新增時沒有 */
  readonly id = input<string>();
  readonly sizes = SIZES;
  readonly state = signal<'loading' | 'forbidden' | 'notFound' | 'error' | 'ready'>('loading');
  readonly form = signal<AnimalFormValue>({ ...EMPTY_FORM });
  readonly errors = signal<FormErrors>({});
  readonly photoError = signal('');
  readonly uploading = signal(false);
  readonly saving = signal(false);
  readonly message = signal('');
  private version = 0;

  get editing(): boolean {
    return !!this.id();
  }

  ngOnInit(): void {
    if (!this.editing) {
      this.state.set('ready');
      return;
    }
    this.http.get<{ data: AdminAnimal }>(`/api/admin/animals/${this.id()}`).subscribe({
      next: ({ data }) => {
        this.fill(data);
        this.state.set('ready');
      },
      error: ({ status }: HttpErrorResponse) =>
        this.state.set(status === 401 || status === 403 ? 'forbidden' : status === 404 ? 'notFound' : 'error'),
    });
  }

  private fill(animal: AdminAnimal): void {
    this.version = animal.version;
    this.form.set({
      name: animal.name, species: animal.species, size: animal.size,
      monthly_cost: String(animal.monthly_cost), photo_url: animal.photo_url ?? '',
      breed: animal.breed ?? '', age: animal.age ?? '', gender: animal.gender ?? '',
      neutered: animal.neutered === null ? '' : animal.neutered ? 'true' : 'false',
      vaccine_status: animal.vaccine_status ?? '', personality: animal.personality ?? '',
      description: animal.description ?? '',
    });
  }

  update(field: keyof AnimalFormValue, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.form.update((form) => ({ ...form, [field]: value }));
    this.errors.update(({ [field]: _removed, ...rest }) => rest);
    this.message.set('');
  }

  uploadPhoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const problem = checkPhotoFile(file);
    this.photoError.set(problem);
    if (problem) {
      input.value = '';
      return;
    }
    this.uploading.set(true);
    this.http.post<{ photo_url: string }>('/api/admin/photos', file, { headers: { 'Content-Type': file.type } })
      .subscribe({
        next: ({ photo_url }) => {
          this.uploading.set(false);
          this.form.update((form) => ({ ...form, photo_url }));
          this.errors.update(({ photo_url: _removed, ...rest }) => rest);
        },
        error: ({ status }: HttpErrorResponse) => {
          // 上傳失敗：保留原本的照片，其他資料照常可以儲存
          this.uploading.set(false);
          input.value = '';
          this.photoError.set(
            status === 413 ? '照片需小於 10 MB'
              : status === 415 ? '照片只接受 PNG、JPEG、WebP'
                : this.form().photo_url
                  ? '照片上傳失敗，其他資料仍可儲存（沿用原本的照片），請稍後重新上傳照片'
                  : '照片上傳失敗，請重新上傳照片'
          );
        },
      });
  }

  save(event: Event): void {
    event.preventDefault();
    if (this.saving() || this.uploading()) return;
    const errors = validateAnimalForm(this.form());
    this.errors.set(errors);
    if (Object.keys(errors).length) {
      this.message.set('請修正標示的欄位');
      document.getElementById(`animal-${Object.keys(errors)[0]}`)?.focus();
      return;
    }
    this.saving.set(true);
    this.message.set('');
    const body = toRequestBody(this.form());
    const request = this.editing
      ? this.http.put(`/api/admin/animals/${this.id()}`, { ...body, version: this.version })
      : this.http.post('/api/admin/animals', body);
    request.subscribe({
      next: () => void this.router.navigateByUrl('/admin/animals'),
      error: (response: HttpErrorResponse) => {
        this.saving.set(false);
        if (response.status === 400) {
          this.errors.set(serverErrors(response.error?.errors));
          this.message.set('請修正標示的欄位');
        } else if (response.status === 409) {
          this.message.set('資料已被其他人修改，請重新整理頁面取得最新資料後再編輯（你這次的修改尚未儲存）。');
        } else if (response.status === 401 || response.status === 403) {
          this.message.set('沒有權限');
        } else {
          this.message.set('儲存失敗，請稍後再試。');
        }
      },
    });
  }
}
