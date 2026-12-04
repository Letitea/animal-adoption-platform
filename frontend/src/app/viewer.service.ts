import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import type { Viewer } from './animal.model';

export interface UserSession {
  id: string;
  email: string;
  role: 'member' | 'admin';
  isSystemAdmin: boolean;
}

@Injectable({ providedIn: 'root' })
export class ViewerService {
  private readonly http = inject(HttpClient);
  readonly session = signal<UserSession | 'checking' | 'guest' | 'error'>('checking');
  readonly viewer = computed<Viewer>(() => {
    if (typeof this.session() === 'string') return 'guest';
    try {
      return localStorage.getItem('quiz_passed') === 'true' ? 'passed' : 'member';
    } catch {
      return 'member';
    }
  });

  loadSession(): void {
    this.session.set('checking');
    this.http.get<UserSession>('/api/session').subscribe({
      next: (user) => this.session.set(user),
      error: ({ status }) => this.session.set(status === 401 ? 'guest' : 'error'),
    });
  }
}
