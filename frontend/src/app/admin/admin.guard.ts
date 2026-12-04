import { inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { CanActivateFn, Router } from '@angular/router';
import { filter, map, take } from 'rxjs';
import { ViewerService } from '../viewer.service';

/**
 * 後台頁面：訪客帶到登入頁（登入後回來）；一般會員照常進頁，
 * 由頁面依後端 403 顯示「沒有權限」，不會出現任何管理按鈕。
 */
export const adminGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  return toObservable(inject(ViewerService).session).pipe(
    filter((session) => session !== 'checking'),
    take(1),
    map((session) => session === 'guest'
      ? router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } })
      : true),
  );
};
