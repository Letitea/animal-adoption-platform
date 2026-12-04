import { Component, OnInit, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ViewerService } from './viewer.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit {
  private readonly http = inject(HttpClient);
  readonly viewer = inject(ViewerService);
  readonly signingOut = signal(false);
  readonly signOutError = signal('');

  ngOnInit(): void {
    this.viewer.loadSession();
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
}
