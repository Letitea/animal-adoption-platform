import { DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { timeout } from 'rxjs';
import { AnimalGridComponent } from './animal-grid.component';
import { Animal } from './animal.model';
import { HomeSettings, housingLabels } from './home-settings.logic';

interface Recommendations extends Pick<HomeSettings, 'housingType' | 'areaPing' | 'monthlyBudget'> {
  data: Animal[];
}

@Component({
  selector: 'app-recommendations',
  imports: [AnimalGridComponent, DecimalPipe, RouterLink],
  styleUrl: './animal-browse.css',
  template: `
    <section class="hero">
      <h1>推薦給我</h1>
      @if (results(); as result) {
        <p>{{ housingLabels[result.housingType] }} · {{ result.areaPing | number }} 坪 · 每月預算 {{ result.monthlyBudget | number }} 元</p>
        <a class="btn" routerLink="/home-settings">調整條件</a>
      }
    </section>
    @if (results(); as result) {
      <section aria-labelledby="matches-heading">
        <div class="section-header">
          <h2 id="matches-heading">符合條件的毛孩</h2>
          <span class="count-badge">共 {{ result.data.length }} 位夥伴</span>
        </div>
        <p>推薦僅供參考，最後由收容所審核。</p>
        @if (result.data.length === 0) {
          <p class="state-box">目前沒有符合條件的動物</p>
        } @else {
          <app-animal-grid [animals]="result.data" [criteria]="result" [fromRecommendations]="true" />
        }
      </section>
    } @else if (status() === 'guest') {
      <p>登入後即可取得推薦。</p>
      <a class="btn" routerLink="/login" [queryParams]="{ returnUrl: '/recommendations' }">登入</a>
    } @else if (status() === 'forbidden') {
      <p role="status">沒有權限</p>
    } @else if (status() === 'error') {
      <div class="state-box state-error">
        <p role="alert">推薦暫時無法使用</p>
        <button class="btn" type="button" (click)="load()">重試</button>
        <p><a routerLink="/">瀏覽所有動物</a></p>
      </div>
    } @else {
      <p role="status">正在載入推薦…</p>
    }
  `,
})
export class RecommendationsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly housingLabels = housingLabels;
  readonly results = signal<Recommendations | null>(null);
  readonly status = signal<'loading' | 'guest' | 'forbidden' | 'error'>('loading');

  ngOnInit(): void { this.load(); }

  load(): void {
    this.status.set('loading');
    this.http.get<Recommendations>('/api/recommendations').pipe(
      timeout(5000),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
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
