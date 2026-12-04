import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

/** 外殼：導覽列 ＋ 路由頁面 ＋ 頁尾 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent {}
