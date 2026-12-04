import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';

interface Animal {
  id: number;
  name: string;
  species: string;
  breed: string;
  age: string;
  gender: string;
  status: string;
  description: string;
}

interface HealthResponse {
  status: string;
  database: string;
  timestamp: string;
}

interface AnimalsResponse {
  count: number;
  data: Animal[];
}

interface UserSession {
  email: string;
  role: 'member' | 'admin';
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit {
  private readonly http = inject(HttpClient);

  readonly animals = signal<Animal[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly healthStatus = signal<'checking' | 'ok' | 'error'>('checking');
  readonly databaseStatus = signal('檢查中...');
  readonly savingUser = signal(false);
  readonly emailError = signal('');
  readonly passwordError = signal('');
  readonly userMessage = signal('');
  readonly page = window.location.pathname.replace(/\/$/, '') || '/';
  readonly session = signal<UserSession | 'checking' | 'guest' | 'error'>('checking');
  readonly signingOut = signal(false);
  readonly signOutError = signal('');
  readonly adminMembers = signal<number | null>(null);
  readonly pageMessage = signal('');

  submitAccount(event: Event, emailInput: HTMLInputElement, passwordInput: HTMLInputElement): void {
    event.preventDefault();
    if (this.savingUser()) return;

    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;
    const registering = this.page === '/register';
    const passwordRule = '密碼至少 8 碼，且須包含英文字母和數字。';
    this.userMessage.set('');
    this.emailError.set(
      email.length <= 254 && /^[^@\s\0]+@[^@\s\0]+\.[^@\s\0]+$/.test(email)
        ? '' : '請輸入正確的 Email'
    );
    this.passwordError.set(
      registering && ([...password].length < 8 || !/[a-z]/i.test(password) || !/[0-9]/.test(password))
        ? passwordRule : !password ? '請輸入密碼' : ''
    );
    if (this.emailError() || this.passwordError()) {
      (this.emailError() ? emailInput : passwordInput).focus();
      return;
    }

    this.savingUser.set(true);
    this.http.post<{ role: 'member' | 'admin' }>(registering ? '/api/users' : '/api/login', { email, password }).subscribe({
      next: ({ role }) => {
        window.location.assign(role === 'admin' ? '/admin' : '/home-settings');
      },
      error: (response) => {
        this.savingUser.set(false);
        if (response.status === 409) {
          this.emailError.set('此 Email 已註冊，請直接登入');
        } else if (response.status === 400 && response.error?.field === 'email') {
          this.emailError.set('請輸入正確的 Email');
        } else if (response.status === 400 && response.error?.field === 'password') {
          this.passwordError.set(passwordRule);
        } else if (response.status === 401) {
          this.userMessage.set('Email 或密碼錯誤');
        } else {
          this.userMessage.set('目前無法完成操作，請稍後再試。');
        }
      },
    });
  }

  ngOnInit(): void {
    this.loadPlatformData();
    this.loadSession();
    if (this.page === '/admin') {
      this.http.get<{ members: number }>('/api/admin').subscribe({
        next: ({ members }) => this.adminMembers.set(members),
        error: ({ status }) => this.pageMessage.set(status === 403 ? '沒有權限' : '無法載入管理功能'),
      });
    }
  }

  loadSession(): void {
    this.session.set('checking');
    this.http.get<UserSession>('/api/session').subscribe({
      next: (user) => {
        this.session.set(user);
        if (this.page === '/login' || this.page === '/register') {
          window.location.replace(user.role === 'admin' ? '/admin' : '/home-settings');
        }
      },
      error: ({ status }) => this.session.set(status === 401 ? 'guest' : 'error'),
    });
  }

  signOut(): void {
    if (this.signingOut()) return;
    this.signingOut.set(true);
    this.signOutError.set('');
    this.http.delete('/api/session').subscribe({
      next: () => window.location.assign('/'),
      error: () => {
        this.signingOut.set(false);
        this.signOutError.set('登出失敗，請再試一次。');
      },
    });
  }

  loadPlatformData(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.healthStatus.set('checking');
    this.databaseStatus.set('檢查中...');

    this.http.get<HealthResponse>('/api/health').subscribe({
      next: (res) => {
        this.healthStatus.set(res.status === 'ok' ? 'ok' : 'error');
        this.databaseStatus.set(
          res.database === 'connected' ? 'PostgreSQL 已連線' : '資料庫未連線'
        );
      },
      error: () => {
        this.healthStatus.set('error');
        this.databaseStatus.set('API 連線失敗');
      },
    });

    this.http.get<AnimalsResponse>('/api/animals').subscribe({
      next: (res) => {
        this.animals.set(res.data ?? []);
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set(
          '無法取得待領養動物資料，請確認後端 API 與資料庫是否已啟動。'
        );
        this.loading.set(false);
      },
    });
  }

  getSpeciesEmoji(species: string): string {
    if (species.includes('貓')) {
      return '🐱';
    }
    if (species.includes('狗')) {
      return '🐶';
    }
    return '🐾';
  }
}
