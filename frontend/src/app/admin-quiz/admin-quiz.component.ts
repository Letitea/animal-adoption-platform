import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  QuestionSpecies,
  QuestionType,
  QuizOption,
  formatOptionLabel,
  formatSpeciesLabel,
} from '../quiz/quiz.logic';

interface AdminQuestion {
  id: number;
  species: QuestionSpecies;
  questionType: QuestionType;
  prompt: string;
  options: QuizOption[];
  correctAnswer: string;
  explanation: string | null;
}

@Component({
  selector: 'app-admin-quiz',
  imports: [FormsModule, RouterLink],
  templateUrl: './admin-quiz.component.html',
  styleUrl: './admin-quiz.component.css',
})
export class AdminQuizComponent implements OnInit {
  private readonly http = inject(HttpClient);

  readonly questions = signal<AdminQuestion[]>([]);
  readonly loading = signal(true);
  readonly authorized = signal(false);
  readonly error = signal('');
  readonly filterSpecies = signal<'all' | QuestionSpecies>('all');

  readonly editingId = signal<number | null>(null);
  readonly formSpecies = signal<QuestionSpecies>('general');
  readonly formType = signal<QuestionType>('choice');
  readonly formPrompt = signal('');
  readonly formOptionA = signal('');
  readonly formOptionB = signal('');
  readonly formOptionC = signal('');
  readonly formOptionD = signal('');
  readonly formCorrectAnswer = signal('A');
  readonly formExplanation = signal('');
  readonly saving = signal(false);
  readonly formMessage = signal('');
  readonly formError = signal('');

  readonly filteredQuestions = computed(() => {
    const f = this.filterSpecies();
    const list = this.questions();
    return f === 'all' ? list : list.filter((q) => q.species === f);
  });

  readonly catPoolCount = computed(
    () => this.questions().filter((q) => q.species === 'cat' || q.species === 'general').length
  );
  readonly dogPoolCount = computed(
    () => this.questions().filter((q) => q.species === 'dog' || q.species === 'general').length
  );

  readonly formatOption = formatOptionLabel;
  readonly formatSpecies = formatSpeciesLabel;

  ngOnInit(): void {
    this.loadQuestions();
  }

  loadQuestions(): void {
    this.loading.set(true);
    this.error.set('');
    this.http.get<{ data: AdminQuestion[] }>('/api/admin/quiz/questions').subscribe({
      next: (res) => {
        this.authorized.set(true);
        this.questions.set(res.data);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.authorized.set(false);
        this.error.set(err.status === 403 ? '沒有權限' : '無法載入題庫資料');
        this.loading.set(false);
      },
    });
  }

  onTypeChange(newType: QuestionType): void {
    this.formType.set(newType);
    this.formCorrectAnswer.set(newType === 'boolean' ? 'true' : 'A');
  }

  startEdit(q: AdminQuestion): void {
    this.editingId.set(q.id);
    this.formSpecies.set(q.species);
    this.formType.set(q.questionType);
    this.formPrompt.set(q.prompt);
    this.formCorrectAnswer.set(q.correctAnswer);
    this.formExplanation.set(q.explanation ?? '');
    if (q.questionType === 'choice') {
      const byKey = new Map(q.options.map((o) => [o.key, o.text]));
      this.formOptionA.set(byKey.get('A') ?? '');
      this.formOptionB.set(byKey.get('B') ?? '');
      this.formOptionC.set(byKey.get('C') ?? '');
      this.formOptionD.set(byKey.get('D') ?? '');
    } else {
      this.formOptionA.set('');
      this.formOptionB.set('');
      this.formOptionC.set('');
      this.formOptionD.set('');
    }
    this.formMessage.set('');
    this.formError.set('');
  }

  resetForm(): void {
    this.editingId.set(null);
    this.formSpecies.set('general');
    this.formType.set('choice');
    this.formPrompt.set('');
    this.formOptionA.set('');
    this.formOptionB.set('');
    this.formOptionC.set('');
    this.formOptionD.set('');
    this.formCorrectAnswer.set('A');
    this.formExplanation.set('');
    this.formError.set('');
  }

  saveQuestion(event: Event): void {
    event.preventDefault();
    if (this.saving()) return;

    this.formError.set('');
    this.formMessage.set('');

    const payload = {
      species: this.formSpecies(),
      questionType: this.formType(),
      prompt: this.formPrompt(),
      options:
        this.formType() === 'choice'
          ? [
              { key: 'A', text: this.formOptionA() },
              { key: 'B', text: this.formOptionB() },
              { key: 'C', text: this.formOptionC() },
              { key: 'D', text: this.formOptionD() },
            ]
          : undefined,
      correctAnswer: this.formCorrectAnswer(),
      explanation: this.formExplanation(),
    };

    this.saving.set(true);
    const id = this.editingId();
    const req$ = id
      ? this.http.put<{ data: AdminQuestion }>(`/api/admin/quiz/questions/${id}`, payload)
      : this.http.post<{ data: AdminQuestion }>('/api/admin/quiz/questions', payload);

    req$.subscribe({
      next: () => {
        this.saving.set(false);
        this.resetForm();
        this.formMessage.set(id ? '題目已更新' : '已新增題目至題庫');
        this.loadQuestions();
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.formError.set(err.error?.message || '儲存題目失敗');
      },
    });
  }

  deleteQuestion(id: number): void {
    this.http.delete(`/api/admin/quiz/questions/${id}`).subscribe({
      next: () => {
        if (this.editingId() === id) {
          this.resetForm();
        }
        this.loadQuestions();
      },
      error: () => {
        this.error.set('刪除題目失敗');
      },
    });
  }
}
