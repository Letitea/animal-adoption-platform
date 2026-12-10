import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { Observable, catchError, map, of, startWith, switchMap } from 'rxjs';
import { Animal, DEFAULT_PHOTO } from '../animal.model';
import { ViewerService } from '../viewer.service';
import { isValidAnimalId, resolveAction, resolveReturnList, toDetailFields } from './animal-detail.logic';
import {
  ApplicationStatus,
  applyErrorOutcome,
  formatQuizScore,
  homeSettingsRows,
} from '../application.logic';

/** 申請區塊：通過測驗的會員才會載入 */
type ApplyState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ready'; status: ApplicationStatus };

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
  /** /animals/:id/apply 進來時（路由 data）直接打開確認視窗 */
  readonly openApply = input<boolean>(false);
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

  readonly applyState = signal<ApplyState>({ kind: 'idle' });
  readonly dialogOpen = signal(false);
  readonly submitting = signal(false);
  /** 申請區塊下方的提示（申請已送出、這隻動物已找到家…） */
  readonly notice = signal<{ text: string; tone: 'ok' | 'error' } | null>(null);
  readonly dialogError = signal('');

  readonly applyStatus = computed(() => {
    const s = this.applyState();
    return s.kind === 'ready' ? s.status : null;
  });
  readonly previewRows = computed(() => {
    const settings = this.applyStatus()?.preview.homeSettings;
    return settings ? homeSettingsRows(settings) : [];
  });
  readonly previewScore = computed(() => {
    const preview = this.applyStatus()?.preview;
    return formatQuizScore(preview?.quizScore, preview?.quizTotal);
  });

  constructor() {
    // 換頁（:id 改變）時清掉上一隻的提示
    effect(() => {
      this.id();
      untracked(() => {
        this.notice.set(null);
        this.dialogOpen.set(false);
      });
    });
    // 通過測驗的會員看到待領養動物時，查詢是否已申請、會附上的成績和居家條件
    effect(() => {
      const canApply = this.action()?.kind === 'apply';
      const id = this.id();
      untracked(() => (canApply ? this.loadApplyStatus(id) : this.applyState.set({ kind: 'idle' })));
    });
  }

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

  openDialog(): void {
    this.dialogError.set('');
    this.notice.set(null);
    this.dialogOpen.set(true);
  }

  closeDialog(): void {
    if (!this.submitting()) this.dialogOpen.set(false);
  }

  /** 確認送出；送出中再按不會重複送（按鈕停用 + 後端唯一限制） */
  submitApplication(): void {
    if (this.submitting()) return;
    this.submitting.set(true);
    this.dialogError.set('');
    this.http.post(`/api/animals/${this.id()}/applications`, {}).subscribe({
      next: () => {
        this.submitting.set(false);
        this.dialogOpen.set(false);
        this.notice.set({ text: '申請已送出', tone: 'ok' });
        this.loadApplyStatus(this.id());
      },
      error: (err: HttpErrorResponse) => {
        this.submitting.set(false);
        const outcome = applyErrorOutcome(err.status, err.error?.code);
        if (outcome.kind === 'retry' || outcome.kind === 'blocked') {
          this.dialogError.set(outcome.message);
          return;
        }
        this.dialogOpen.set(false);
        if (outcome.kind === 'applied') {
          this.loadApplyStatus(this.id());
          return;
        }
        // 動物剛被標成已被領養或下架：重新載入，申請區塊跟著消失
        this.notice.set({ text: outcome.message, tone: 'error' });
        this.retry();
      },
    });
  }

  private loadApplyStatus(id: string): void {
    if (this.applyState().kind === 'idle') this.applyState.set({ kind: 'loading' });
    this.http.get<ApplicationStatus>(`/api/animals/${id}/application`).subscribe({
      next: (status) => {
        this.applyState.set({ kind: 'ready', status });
        if (this.openApply() && !status.application && !this.notice()) this.dialogOpen.set(true);
      },
      error: () => this.applyState.set({ kind: 'error' }),
    });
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
