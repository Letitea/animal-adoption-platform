import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { ViewerService } from '../viewer.service';
import {
  QuizQuestion,
  QuizSpecies,
  WrongQuestionReview,
  countUnanswered,
  formatDateTime,
  formatOptionLabel,
  formatSpeciesLabel,
} from './quiz.logic';

interface ActiveAttempt {
  attemptId: number;
  species: QuizSpecies;
  questions: QuizQuestion[];
  startedAt: string;
}

interface LastAttempt {
  attemptId: number;
  species: QuizSpecies;
  score: number;
  totalQuestions: number;
  passed: boolean;
  wrongQuestions: WrongQuestionReview[];
  submittedAt: string;
}

interface QuizStatusResponse {
  passed: boolean;
  nextRetryAt: string | null;
  inCooldown: boolean;
  activeAttempt: ActiveAttempt | null;
  lastAttempt: LastAttempt | null;
}

interface SubmitResponse {
  attemptId: number;
  species: QuizSpecies;
  score: number;
  totalQuestions: number;
  passed: boolean;
  wrongQuestions: WrongQuestionReview[];
  nextRetryAt: string | null;
}

@Component({
  selector: 'app-quiz',
  imports: [RouterLink],
  templateUrl: './quiz.component.html',
  styleUrl: './quiz.component.css',
})
export class QuizComponent implements OnInit {
  private readonly http = inject(HttpClient);
  readonly viewer = inject(ViewerService);

  readonly loadingStatus = signal(true);
  readonly statusError = signal('');
  readonly passed = signal(false);
  readonly inCooldown = signal(false);
  readonly nextRetryAt = signal<string | null>(null);

  readonly activeAttempt = signal<ActiveAttempt | null>(null);
  readonly answers = signal<Record<number, string>>({});
  readonly starting = signal(false);
  readonly submitting = signal(false);
  readonly actionError = signal('');

  readonly lastResult = signal<SubmitResponse | LastAttempt | null>(null);

  readonly answeredCount = computed(() => {
    const attempt = this.activeAttempt();
    if (!attempt) return 0;
    return attempt.questions.length - countUnanswered(attempt.questions, this.answers());
  });

  readonly retryAtFormatted = computed(() => formatDateTime(this.nextRetryAt()));

  readonly formatOption = formatOptionLabel;
  readonly formatSpecies = formatSpeciesLabel;

  ngOnInit(): void {
    this.loadStatus();
  }

  loadStatus(): void {
    this.loadingStatus.set(true);
    this.statusError.set('');
    this.http.get<QuizStatusResponse>('/api/quiz/status').subscribe({
      next: (res) => {
        this.passed.set(res.passed);
        this.inCooldown.set(res.inCooldown);
        this.nextRetryAt.set(res.nextRetryAt);
        this.activeAttempt.set(res.activeAttempt);
        this.lastResult.set(res.lastAttempt);
        this.loadingStatus.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.loadingStatus.set(false);
        if (err.status !== 401) {
          this.statusError.set('無法載入衛教測驗狀態，請稍後再試。');
        }
      },
    });
  }

  startQuiz(species: QuizSpecies): void {
    if (this.starting() || this.inCooldown()) return;
    this.starting.set(true);
    this.actionError.set('');

    this.http.post<ActiveAttempt>('/api/quiz/start', { species }).subscribe({
      next: (attempt) => {
        this.activeAttempt.set(attempt);
        this.answers.set({});
        this.starting.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.starting.set(false);
        if (err.status === 403 && err.error?.code === 'QUIZ_COOLDOWN') {
          this.inCooldown.set(true);
          this.nextRetryAt.set(err.error.nextRetryAt ?? null);
        }
        this.actionError.set(err.error?.message || '無法開始測驗，請稍後再試。');
      },
    });
  }

  selectAnswer(questionId: number, value: string): void {
    this.answers.update((prev) => ({ ...prev, [questionId]: value }));
    if (this.actionError()) {
      this.actionError.set('');
    }
  }

  submitQuiz(): void {
    const attempt = this.activeAttempt();
    if (!attempt || this.submitting()) return;

    const missing = countUnanswered(attempt.questions, this.answers());
    if (missing > 0) {
      this.actionError.set(`還有 ${missing} 題沒作答`);
      return;
    }

    this.submitting.set(true);
    this.actionError.set('');

    this.http
      .post<SubmitResponse>(`/api/quiz/attempts/${attempt.attemptId}/submit`, {
        answers: this.answers(),
      })
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.activeAttempt.set(null);
          this.lastResult.set(res);
          this.passed.set(res.passed);
          if (res.passed) {
            this.inCooldown.set(false);
            this.nextRetryAt.set(null);
            this.viewer.markQuizPassed();
          } else {
            this.inCooldown.set(true);
            this.nextRetryAt.set(res.nextRetryAt);
          }
        },
        error: (err: HttpErrorResponse) => {
          this.submitting.set(false);
          this.actionError.set(err.error?.message || '送出失敗，請稍後再試。');
        },
      });
  }
}
