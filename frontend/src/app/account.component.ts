import { HttpClient } from '@angular/common/http';
import { DecimalPipe } from '@angular/common';
import { Component, OnInit, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ViewerService } from './viewer.service';
import { HomeSettings, housingLabels } from './home-settings.logic';

@Component({
  selector: 'app-account',
  imports: [DecimalPipe, RouterLink],
  templateUrl: './account.component.html',
  styleUrl: './account.component.css',
})
export class AccountComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly viewer = inject(ViewerService);
  readonly page = '/' + this.route.snapshot.routeConfig?.path;
  readonly savingUser = signal(false);
  readonly emailError = signal('');
  readonly passwordError = signal('');
  readonly userMessage = signal('');
  readonly adminMembers = signal<number | null>(null);
  readonly pageMessage = signal('');
  readonly memberSettings = signal<HomeSettings | null>(null);
  readonly memberLookupMessage = signal('');
  readonly lookingUpMember = signal(false);
  readonly housingLabels = housingLabels;

  constructor() {
    effect(() => {
      const account = this.viewer.session();
      if (typeof account !== 'string' && (this.page === '/login' || this.page === '/register')) {
        void this.router.navigateByUrl(this.destination(account.role), { replaceUrl: true });
      }
    });
  }

  ngOnInit(): void {
    if (this.page !== '/admin') return;
    this.http.get<{ members: number }>('/api/admin').subscribe({
      next: ({ members }) => {
        this.adminMembers.set(members);
        const memberEmail = this.route.snapshot.queryParamMap.get('memberEmail');
        if (memberEmail) {
          this.lookupMemberSettings(null, memberEmail);
        }
      },
      error: ({ status }) => this.pageMessage.set(status === 403 ? '沒有權限' : '無法載入管理功能'),
    });
  }

  private destination(role: 'member' | 'admin'): string {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    if (role === 'admin') {
      return this.page === '/login' && returnUrl && /^\/admin(?:\/[a-z0-9-]+)*$/.test(returnUrl) ? returnUrl : '/admin';
    }
    return this.page === '/login' && returnUrl &&
      (returnUrl === '/recommendations' || returnUrl === '/quiz' || /^\/animals\/[1-9]\d*$/.test(returnUrl))
      ? returnUrl
      : '/home-settings';
  }

  lookupMemberSettings(event: Event | null, email: string): void {
    event?.preventDefault();
    if (this.lookingUpMember()) return;
    this.memberSettings.set(null);
    this.memberLookupMessage.set('正在查詢…');
    this.lookingUpMember.set(true);
    this.http.get<HomeSettings | null>('/api/admin/home-settings', { params: { email } }).subscribe({
      next: (settings) => {
        this.memberSettings.set(settings);
        this.memberLookupMessage.set(settings ? '' : '這位會員還沒有居家設定。');
        this.lookingUpMember.set(false);
      },
      error: ({ status }) => {
        this.memberLookupMessage.set(status === 404 ? '找不到這位會員。' :
          status === 401 || status === 403 ? '沒有權限' : '查詢失敗，請稍後再試。');
        this.lookingUpMember.set(false);
      },
    });
  }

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
        window.location.assign(this.destination(role));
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
}
