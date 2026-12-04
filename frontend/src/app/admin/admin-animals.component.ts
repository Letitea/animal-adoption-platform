import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminAnimal, AnimalStatus, DEFAULT_PHOTO } from '../animal.model';
import { STATUS_LABELS } from './animal-form.logic';

type PageState = 'loading' | 'forbidden' | 'error' | 'loaded';

/** 後台動物管理：列出全部動物（含已下架），只有管理員看得到操作按鈕 */
@Component({
  selector: 'app-admin-animals',
  imports: [RouterLink],
  templateUrl: './admin-animals.component.html',
  styleUrl: './admin.css',
})
export class AdminAnimalsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  readonly state = signal<PageState>('loading');
  readonly animals = signal<AdminAnimal[]>([]);
  readonly busyId = signal<number | null>(null);
  readonly message = signal('');
  readonly labels = STATUS_LABELS;
  readonly defaultPhoto = DEFAULT_PHOTO;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.state.set('loading');
    this.http.get<{ data: AdminAnimal[] }>('/api/admin/animals').subscribe({
      next: ({ data }) => {
        this.animals.set(data);
        this.state.set('loaded');
      },
      error: ({ status }: HttpErrorResponse) => this.state.set(status === 403 || status === 401 ? 'forbidden' : 'error'),
    });
  }

  changeStatus(animal: AdminAnimal, status: AnimalStatus): void {
    if (this.busyId() !== null) return;
    if (status === 'removed' && !confirm(`確定要下架「${animal.name}」嗎？前台清單與推薦將不再顯示。`)) return;
    this.busyId.set(animal.id);
    this.message.set('');
    this.http.patch<{ data: AdminAnimal }>(`/api/admin/animals/${animal.id}/status`, { status, version: animal.version })
      .subscribe({
        next: ({ data }) => {
          this.animals.update((list) => list.map((a) => (a.id === data.id ? data : a)));
          this.message.set(`「${data.name}」已改為${STATUS_LABELS[data.status]}`);
          this.busyId.set(null);
        },
        error: ({ status: code }: HttpErrorResponse) => {
          this.busyId.set(null);
          if (code === 409) {
            this.message.set('資料已被其他人修改，已重新載入最新資料，請再確認一次。');
            this.load();
          } else {
            this.message.set(code === 403 ? '沒有權限' : '狀態更新失敗，請稍後再試。');
          }
        },
      });
  }

  photoOf(animal: AdminAnimal): string {
    return animal.photo_url?.trim() || DEFAULT_PHOTO;
  }
}
