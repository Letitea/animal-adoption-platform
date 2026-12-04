import { Injectable, signal } from '@angular/core';
import type { Viewer } from './animal.model';

/**
 * 目前瀏覽者的身分（訪客／已登入未通過測驗／已通過測驗）。
 *
 * TODO（暫時接點）：登入（Story 2）與衛教測驗 story 尚未完成，
 * 這裡先從 localStorage 讀：
 *   - 有 `auth_token` → 已登入
 *   - 已登入且 `quiz_passed === 'true'` → 已通過測驗
 * 兩個 story 完成後，要改成接上真正的登入／測驗狀態。
 */
@Injectable({ providedIn: 'root' })
export class ViewerService {
  readonly viewer = signal<Viewer>(readViewerFromStorage());
}

function readViewerFromStorage(): Viewer {
  try {
    if (!localStorage.getItem('auth_token')) return 'guest';
    return localStorage.getItem('quiz_passed') === 'true' ? 'passed' : 'member';
  } catch {
    return 'guest';
  }
}
