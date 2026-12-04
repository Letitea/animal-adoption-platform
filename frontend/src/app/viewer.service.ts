import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import type { Viewer } from './animal.model';

export interface UserSession {
  id: string;
  email: string;
  displayName?: string;
  role: 'member' | 'admin';
  quizPassed: boolean;
  quizNextRetryAt: string | null;
  isSystemAdmin: boolean;
}

@Injectable({ providedIn: 'root' })
export class ViewerService {
  private readonly http = inject(HttpClient);
  readonly session = signal<UserSession | 'checking' | 'guest' | 'error'>('checking');
  readonly viewer = computed<Viewer>(() => {
    const current = this.session();
    if (typeof current === 'string') return 'guest';
    return current.quizPassed ? 'passed' : 'member';
  });

  loadSession(): void {
    this.session.set('checking');
    this.http.get<UserSession>('/api/session').subscribe({
      next: (user) => this.session.set(user),
      error: ({ status }) => this.session.set(status === 401 ? 'guest' : 'error'),
    });
  }

  markQuizPassed(): void {
    const current = this.session();
    if (typeof current !== 'string') {
      this.session.set({ ...current, quizPassed: true, quizNextRetryAt: null });
    }
  }
}
