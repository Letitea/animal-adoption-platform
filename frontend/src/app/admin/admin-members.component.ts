import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  MemberListItem,
  formatQuizStatusLabel,
  formatRegisteredAt,
  formatRoleLabel,
} from './admin-members.logic';

interface MembersResponse {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
  data: MemberListItem[];
}

@Component({
  selector: 'app-admin-members',
  imports: [RouterLink],
  templateUrl: './admin-members.component.html',
  styleUrl: './admin.css',
})
export class AdminMembersComponent implements OnInit {
  private readonly http = inject(HttpClient);

  readonly state = signal<'loading' | 'forbidden' | 'error' | 'loaded'>('loading');
  readonly members = signal<MemberListItem[]>([]);
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly totalCount = signal(0);
  readonly pageSize = 20;

  readonly roleLabel = formatRoleLabel;
  readonly quizLabel = formatQuizStatusLabel;
  readonly dateLabel = formatRegisteredAt;

  ngOnInit(): void {
    this.loadPage(1);
  }

  loadPage(targetPage: number): void {
    this.state.set('loading');
    this.http
      .get<MembersResponse>('/api/admin/members', {
        params: { page: String(targetPage), limit: String(this.pageSize) },
      })
      .subscribe({
        next: (res) => {
          this.members.set(res.data);
          this.page.set(res.page);
          this.totalPages.set(res.totalPages);
          this.totalCount.set(res.totalCount);
          this.state.set('loaded');
        },
        error: ({ status }: HttpErrorResponse) => {
          this.state.set(status === 401 || status === 403 ? 'forbidden' : 'error');
        },
      });
  }

  prevPage(): void {
    if (this.page() > 1) {
      this.loadPage(this.page() - 1);
    }
  }

  nextPage(): void {
    if (this.page() < this.totalPages()) {
      this.loadPage(this.page() + 1);
    }
  }
}
