import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { HomeSettings, parseHomeSettings, SettingsErrors } from './home-settings.logic';

@Component({
  selector: 'app-home-settings',
  imports: [RouterLink],
  templateUrl: './home-settings.component.html',
  styleUrl: './home-settings.component.css',
})
export class HomeSettingsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  readonly settings = signal<HomeSettings | null>(null);
  readonly status = signal<'loading' | 'ready' | 'guest' | 'forbidden' | 'error'>('loading');
  readonly errors = signal<SettingsErrors>({});
  readonly saving = signal(false);
  readonly saveError = signal('');

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.status.set('loading');
    this.http.get<HomeSettings | null>('/api/home-settings').subscribe({
      next: (settings) => {
        this.settings.set(settings);
        this.status.set('ready');
      },
      error: ({ status }) => this.status.set(status === 401 ? 'guest' : status === 403 ? 'forbidden' : 'error'),
    });
  }

  save(event: Event, form: HTMLFormElement): void {
    event.preventDefault();
    if (this.saving()) return;
    const formData = new FormData(form);
    const value = (field: string) => String(formData.get(field) ?? '');
    const result = parseHomeSettings({
      housingType: value('housingType'), areaPing: value('areaPing'),
      hasBalconyOrYard: value('hasBalconyOrYard'), monthlyBudget: value('monthlyBudget'),
      hasActivitySpace: value('hasActivitySpace'),
    });
    this.saveError.set('');
    if ('errors' in result) {
      this.errors.set(result.errors);
      const first = Object.keys(result.errors)[0];
      (form.elements.namedItem(first) as HTMLElement | null)?.focus();
      return;
    }

    this.errors.set({});
    this.saving.set(true);
    this.http.put<HomeSettings>('/api/home-settings', result.settings).subscribe({
      next: (settings) => {
        this.settings.set(settings);
        this.saving.set(false);
        void this.router.navigateByUrl('/recommendations');
      },
      error: ({ status }) => {
        this.saving.set(false);
        this.saveError.set(status === 401 ? '登入已逾時，請重新登入後再儲存。' : '儲存失敗，請稍後再試。');
      },
    });
  }
}
