import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { ViewerService } from '../viewer.service';

interface ManagedUser {
  id: string;
  email: string;
  displayName: string;
  role: 'member' | 'admin';
  isSystemAdmin: boolean;
}

/** 管理員設定：所有管理員都能把會員設為管理員，只有系統管理員能移除管理員 */
@Component({
  selector: 'app-admin-users',
  templateUrl: './admin-users.component.html',
  styleUrl: './admin.css',
})
export class AdminUsersComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly viewer = inject(ViewerService);
  readonly state = signal<'loading' | 'forbidden' | 'error' | 'loaded'>('loading');
  readonly users = signal<ManagedUser[]>([]);
  readonly busyId = signal<string | null>(null);
  readonly message = signal('');

  get isSystemAdmin(): boolean {
    const session = this.viewer.session();
    return typeof session !== 'string' && session.isSystemAdmin;
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.http.get<{ data: ManagedUser[] }>('/api/admin/users').subscribe({
      next: ({ data }) => {
        this.users.set(data);
        this.state.set('loaded');
      },
      error: ({ status }: HttpErrorResponse) => this.state.set(status === 401 || status === 403 ? 'forbidden' : 'error'),
    });
  }

  grant(user: ManagedUser): void {
    if (!confirm(`確定要把 ${user.email} 設為管理員嗎？`)) return;
    this.change(user, this.http.post<ManagedUser>(`/api/admin/users/${user.id}/admin`, {}), '已設為管理員');
  }

  revoke(user: ManagedUser): void {
    if (!confirm(`確定要移除 ${user.email} 的管理員權限嗎？`)) return;
    this.change(user, this.http.delete<ManagedUser>(`/api/admin/users/${user.id}/admin`), '已移除管理員權限');
  }

  private change(user: ManagedUser, request: Observable<unknown>, done: string): void {
    this.busyId.set(user.id);
    this.message.set('');
    request.subscribe({
      next: () => {
        this.busyId.set(null);
        this.message.set(`${user.email} ${done}`);
        this.load();
      },
      error: ({ status }: HttpErrorResponse) => {
        this.busyId.set(null);
        this.message.set(status === 403 ? '沒有權限' : status === 409 ? '狀態已變更，已重新載入' : '操作失敗，請稍後再試。');
        this.load();
      },
    });
  }
}
