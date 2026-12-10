import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { Observable, catchError, map, of, startWith, switchMap } from 'rxjs';
import { Animal, DEFAULT_PHOTO } from '../animal.model';
import { ViewerService } from '../viewer.service';
import { isValidAnimalId, resolveAction, resolveReturnList, toDetailFields } from './animal-detail.logic';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'notFound' }
  | { kind: 'error' }
  | { kind: 'loaded'; animal: Animal };

@Component({
  selector: 'app-animal-detail',
  imports: [RouterLink],
  templateUrl: './animal-detail.component.html',
  styleUrl: './animal-detail.component.css',
})
export class AnimalDetailComponent {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly viewer = inject(ViewerService).viewer;

  /** 路由參數 :id（withComponentInputBinding） */
  readonly id = input.required<string>();
  readonly from = input<string>();
  readonly returnList = computed(() => resolveReturnList(this.from()));

  private readonly reloadCount = signal(0);
  /** 載入失敗的照片網址；照片換成預設圖，其他資料照常顯示 */
  private readonly failedPhotoUrl = signal<string | null>(null);

  // 每次進頁面（或 :id 改變、按重試）都重新呼叫 API，不快取
  readonly state = toSignal(
    toObservable(computed(() => ({ id: this.id(), n: this.reloadCount() }))).pipe(
      switchMap(({ id }) => this.load(id))
    ),
    { initialValue: { kind: 'loading' } as LoadState }
  );

  readonly animal = computed(() => {
    const s = this.state();
    return s.kind === 'loaded' ? s.animal : null;
  });

  readonly fields = computed(() => {
    const animal = this.animal();
    return animal ? toDetailFields(animal) : [];
  });

  readonly photo = computed(() => this.fields()[0]);
  readonly name = computed(() => this.fields()[1]);
  /** 照片、名字以外的 8 個欄位 */
  readonly infoFields = computed(() => this.fields().slice(2));

  readonly photoSrc = computed(() => {
    const photo = this.photo();
    if (!photo || photo.missing || photo.value === this.failedPhotoUrl()) {
      return DEFAULT_PHOTO;
    }
    return photo.value;
  });

  readonly action = computed(() => {
    const animal = this.animal();
    return animal ? resolveAction(animal.status, this.viewer()) : null;
  });

  retry(): void {
    this.reloadCount.update((n) => n + 1);
  }

  onPhotoError(): void {
    const photo = this.photo();
    if (photo && !photo.missing) {
      this.failedPhotoUrl.set(photo.value);
    }
  }

  goToLogin(): void {
    this.router.navigate(['/login'], {
      queryParams: { returnUrl: `/animals/${this.id()}` },
    });
  }

  goToApply(): void {
    this.router.navigate(['/animals', this.id(), 'apply']);
  }

  private load(id: string): Observable<LoadState> {
    if (!isValidAnimalId(id)) {
      return of({ kind: 'notFound' });
    }
    return this.http.get<{ data: Animal }>(`/api/animals/${id}`).pipe(
      map((res): LoadState => ({ kind: 'loaded', animal: res.data })),
      catchError((err: HttpErrorResponse) =>
        of<LoadState>(err.status === 404 ? { kind: 'notFound' } : { kind: 'error' })
      ),
      startWith<LoadState>({ kind: 'loading' })
    );
  }
}
