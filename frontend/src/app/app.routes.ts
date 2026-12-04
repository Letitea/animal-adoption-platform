import { Routes } from '@angular/router';
import { AnimalListComponent } from './animal-list/animal-list.component';
import { AnimalDetailComponent } from './animal-detail/animal-detail.component';
import { ComingSoonComponent } from './coming-soon.component';

export const routes: Routes = [
  { path: '', component: AnimalListComponent, title: '毛孩找家 | 動物領養平台' },
  { path: 'animals/:id', component: AnimalDetailComponent, title: '毛孩詳細資料 | 毛孩找家' },
  // 以下三頁屬於其他 story（登入、衛教測驗、申請領養），先放佔位頁，
  // 讓詳細頁的按鈕能導到正確網址；對應的 story 完成後換成真正的元件。
  { path: 'login', component: ComingSoonComponent },
  { path: 'quiz', component: ComingSoonComponent },
  { path: 'animals/:id/apply', component: ComingSoonComponent },
  { path: '**', redirectTo: '' },
];
