import { Component, OnInit, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { Animal, DEFAULT_PHOTO } from '../animal.model';
import { displayValue } from '../animal-detail/animal-detail.logic';

interface AnimalsResponse {
  count: number;
  data: Animal[];
}

@Component({
  selector: 'app-animal-list',
  imports: [RouterLink],
  templateUrl: './animal-list.component.html',
  styleUrl: './animal-list.component.css',
})
export class AnimalListComponent implements OnInit {
  private readonly http = inject(HttpClient);

  readonly animals = signal<Animal[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly displayValue = displayValue;

  ngOnInit(): void {
    this.loadAnimals();
  }

  loadAnimals(): void {
    this.loading.set(true);
    this.errorMessage.set('');

    this.http.get<AnimalsResponse>('/api/animals').subscribe({
      next: (res) => {
        this.animals.set(res.data ?? []);
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set(
          '暫時無法載入毛孩資料，請稍後再試。'
        );
        this.loading.set(false);
      },
    });
  }

  photoOf(animal: Animal): string {
    return animal.photo_url?.trim() || DEFAULT_PHOTO;
  }

  /** 照片載入失敗 → 換成預設圖（已經是預設圖就不再換，避免無限迴圈） */
  useDefaultPhoto(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (!img.src.endsWith(DEFAULT_PHOTO)) {
      img.src = DEFAULT_PHOTO;
    }
  }
}
