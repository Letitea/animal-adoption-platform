import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AdminApplication,
  animalStatusTag,
  formatQuizScore,
  formatSubmittedAt,
  summarizeHomeSettings,
} from '../application.logic';

interface FilterAnimal {
  id: number;
  name: string;
  status: string;
  applicationCount: number;
}

interface ApplicationsResponse {
  count: number;
  data: AdminApplication[];
  animals: FilterAnimal[];
}

/** Story 12：管理員查看所有領養申請（M1 只能看，沒有核准或婉拒） */
@Component({
  selector: 'app-admin-applications',
  imports: [RouterLink],
  templateUrl: './admin-applications.component.html',
  styleUrl: './admin.css',
})
export class AdminApplicationsComponent implements OnInit {
  private readonly http = inject(HttpClient);

  readonly state = signal<'loading' | 'forbidden' | 'error' | 'loaded'>('loading');
  readonly applications = signal<AdminApplication[]>([]);
  readonly animals = signal<FilterAnimal[]>([]);
  /** 篩選的動物編號；空字串 = 全部 */
  readonly animalFilter = signal('');

  readonly scoreLabel = formatQuizScore;
  readonly timeLabel = formatSubmittedAt;
  readonly homeLabel = summarizeHomeSettings;
  readonly statusTag = animalStatusTag;

  ngOnInit(): void {
    this.load();
  }

  filterBy(animalId: string): void {
    this.animalFilter.set(animalId);
    this.load();
  }

  load(): void {
    this.state.set('loading');
    const animalId = this.animalFilter();
    this.http
      .get<ApplicationsResponse>('/api/admin/applications', { params: animalId ? { animalId } : {} })
      .subscribe({
        next: (res) => {
          this.applications.set(res.data);
          this.animals.set(res.animals);
          this.state.set('loaded');
        },
        error: ({ status }: HttpErrorResponse) => {
          this.state.set(status === 401 || status === 403 ? 'forbidden' : 'error');
        },
      });
  }
}
