import { DecimalPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Animal, DEFAULT_PHOTO } from './animal.model';
import { displayValue } from './animal-detail/animal-detail.logic';

@Component({
  selector: 'app-animal-grid',
  imports: [DecimalPipe, RouterLink],
  styleUrl: './animal-grid.component.css',
  template: `
    <div class="animals-grid">
      @for (animal of animals(); track animal.id) {
        <a class="animal-card" [routerLink]="['/animals', animal.id]"
          [queryParams]="fromRecommendations() ? { from: 'recommendations' } : null">
          <img class="card-photo" [src]="animal.photo_url?.trim() || defaultPhoto"
            [alt]="animal.name + ' 的照片'" loading="lazy" (error)="useDefaultPhoto($event)" />
          <div class="card-body">
            <div class="card-title">
              <h3>{{ animal.name }}</h3>
              @if (animal.status === 'adopted') {
                <span class="status-badge adopted">已找到家</span>
              } @else {
                <span class="status-badge">開放領養</span>
              }
            </div>
            <p class="animal-meta">{{ animal.species }} · {{ displayValue(animal.age) }}</p>
            @if (criteria(); as match) {
              @if (animal.description; as description) {
                <p class="card-description">{{ description }}</p>
              }
              <p class="card-criteria">每月約 {{ animal.monthly_cost | number }} 元（預算 {{ match.monthlyBudget | number }} 元）</p>
              <p class="card-criteria">體型 {{ displayValue(animal.size) }} · 你的居家坪數 {{ match.areaPing | number }} 坪</p>
            }
          </div>
        </a>
      }
    </div>
  `,
})
export class AnimalGridComponent {
  readonly animals = input.required<readonly Animal[]>();
  readonly fromRecommendations = input(false);
  readonly criteria = input<{ monthlyBudget: number; areaPing: number }>();
  readonly defaultPhoto = DEFAULT_PHOTO;
  readonly displayValue = displayValue;

  useDefaultPhoto(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (!img.src.endsWith(DEFAULT_PHOTO)) img.src = DEFAULT_PHOTO;
  }
}
