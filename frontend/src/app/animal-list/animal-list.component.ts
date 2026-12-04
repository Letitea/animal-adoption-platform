import { Component, OnInit, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { Animal } from '../animal.model';
import { AnimalGridComponent } from '../animal-grid.component';

interface AnimalsResponse {
  count: number;
  data: Animal[];
}

@Component({
  selector: 'app-animal-list',
  imports: [RouterLink, AnimalGridComponent],
  templateUrl: './animal-list.component.html',
  styleUrl: '../animal-browse.css',
})
export class AnimalListComponent implements OnInit {
  private readonly http = inject(HttpClient);

  readonly animals = signal<Animal[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal('');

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

}
