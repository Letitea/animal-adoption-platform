import { Routes } from '@angular/router';
import { AnimalListComponent } from './animal-list/animal-list.component';
import { AnimalDetailComponent } from './animal-detail/animal-detail.component';
import { ComingSoonComponent } from './coming-soon.component';
import { AccountComponent } from './account.component';
import { HomeSettingsComponent } from './home-settings.component';
import { RecommendationsComponent } from './recommendations.component';

export const routes: Routes = [
  { path: '', component: AnimalListComponent, title: '毛孩找家 | 動物領養平台' },
  { path: 'animals/:id', component: AnimalDetailComponent, title: '毛孩詳細資料 | 毛孩找家' },
  { path: 'login', component: AccountComponent, title: '登入 | 毛孩找家' },
  { path: 'register', component: AccountComponent, title: '註冊 | 毛孩找家' },
  { path: 'home-settings', component: HomeSettingsComponent, title: '居家環境設定 | 毛孩找家' },
  { path: 'recommendations', component: RecommendationsComponent, title: '推薦給我 | 毛孩找家' },
  { path: 'admin', component: AccountComponent, title: '管理員頁面 | 毛孩找家' },
  { path: 'quiz', component: ComingSoonComponent },
  { path: 'animals/:id/apply', component: ComingSoonComponent },
  { path: '**', redirectTo: '' },
];
