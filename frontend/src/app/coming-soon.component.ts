import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** 尚未實作的頁面（登入、衛教測驗、申請領養）的佔位頁 */
@Component({
  selector: 'app-coming-soon',
  imports: [RouterLink],
  template: `
    <div class="state-box">
      <p>這個功能即將推出，敬請期待。</p>
      <a routerLink="/">回毛孩清單</a>
    </div>
  `,
})
export class ComingSoonComponent {}
