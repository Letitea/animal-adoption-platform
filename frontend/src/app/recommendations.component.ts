import { DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

interface Recommendations {
  monthlyBudget: number;
  data: Array<{ id: number; name: string; species: string; monthly_cost: number }>;
}

@Component({
  selector: 'app-recommendations',
  imports: [DecimalPipe, RouterLink],
  template: `
    <h1>推薦給我</h1>
    @if (results(); as result) {
      <p>每月預算 {{ result.monthlyBudget | number }} 元 · <a routerLink="/home-settings">修改居家設定</a></p>
      @if (result.data.length === 0) {
        <p class="state-box">目前沒有符合預算的待領養動物。</p>
      } @else {
        <ul>
          @for (animal of result.data; track animal.id) {
            <li><a [routerLink]="['/animals', animal.id]">{{ animal.name }}</a> · {{ animal.species }} · 每月約 {{ animal.monthly_cost | number }} 元</li>
          }
        </ul>
      }
    } @else if (status() === 'guest') {
      <p>登入後即可取得推薦。</p>
      <a class="btn" routerLink="/login" [queryParams]="{ returnUrl: '/recommendations' }">登入</a>
    } @else if (status() === 'forbidden') {
      <p role="status">沒有權限</p>
    } @else if (status() === 'error') {
      <p role="alert">無法載入推薦，請稍後再試。</p>
      <button class="btn" type="button" (click)="load()">重試</button>
    } @else {
      <p role="status">正在載入推薦…</p>
    }
  `,
})
export class RecommendationsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  readonly results = signal<Recommendations | null>(null);
  readonly status = signal<'loading' | 'guest' | 'forbidden' | 'error'>('loading');

  ngOnInit(): void { this.load(); }

  load(): void {
    this.status.set('loading');
    this.http.get<Recommendations>('/api/recommendations').subscribe({
      next: (result) => this.results.set(result),
      error: ({ status, error }) => {
        if (status === 409 && error?.code === 'home_settings_required') {
          void this.router.navigateByUrl('/home-settings', { replaceUrl: true });
          return;
        }
        this.status.set(status === 401 ? 'guest' : status === 403 ? 'forbidden' : 'error');
      },
    });
  }
}
