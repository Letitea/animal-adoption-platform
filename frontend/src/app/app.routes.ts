import { Routes } from '@angular/router';
import { AnimalListComponent } from './animal-list/animal-list.component';
import { AnimalDetailComponent } from './animal-detail/animal-detail.component';
import { AccountComponent } from './account.component';
import { QuizComponent } from './quiz/quiz.component';
import { AdminQuizComponent } from './admin-quiz/admin-quiz.component';
import { HomeSettingsComponent } from './home-settings.component';
import { RecommendationsComponent } from './recommendations.component';
import { adminGuard } from './admin/admin.guard';
import { AdminAnimalsComponent } from './admin/admin-animals.component';
import { AnimalFormComponent } from './admin/animal-form.component';
import { AdminUsersComponent } from './admin/admin-users.component';
import { AdminMembersComponent } from './admin/admin-members.component';
import { AdminApplicationsComponent } from './admin/admin-applications.component';

export const routes: Routes = [
  { path: '', component: AnimalListComponent, title: '毛孩找家 | 動物領養平台' },
  { path: 'animals/:id', component: AnimalDetailComponent, title: '毛孩詳細資料 | 毛孩找家' },
  { path: 'login', component: AccountComponent, title: '登入 | 毛孩找家' },
  { path: 'register', component: AccountComponent, title: '註冊 | 毛孩找家' },
  { path: 'home-settings', component: HomeSettingsComponent, title: '居家環境設定 | 毛孩找家' },
  { path: 'recommendations', component: RecommendationsComponent, title: '推薦給我 | 毛孩找家' },
  { path: 'quiz', component: QuizComponent, title: '衛教快問快答 | 毛孩找家' },
  { path: 'admin', component: AccountComponent, title: '管理員頁面 | 毛孩找家', canActivate: [adminGuard] },
  { path: 'admin/animals', component: AdminAnimalsComponent, title: '動物管理 | 毛孩找家', canActivate: [adminGuard] },
  { path: 'admin/animals/new', component: AnimalFormComponent, title: '新增動物 | 毛孩找家', canActivate: [adminGuard] },
  { path: 'admin/animals/:id/edit', component: AnimalFormComponent, title: '編輯動物 | 毛孩找家', canActivate: [adminGuard] },
  { path: 'admin/quiz', component: AdminQuizComponent, title: '衛教題庫設定 | 毛孩找家', canActivate: [adminGuard] },
  { path: 'admin/members', component: AdminMembersComponent, title: '會員列表 | 毛孩找家', canActivate: [adminGuard] },
  { path: 'admin/applications', component: AdminApplicationsComponent, title: '申請列表 | 毛孩找家', canActivate: [adminGuard] },
  { path: 'admin/users', component: AdminUsersComponent, title: '管理員設定 | 毛孩找家', canActivate: [adminGuard] },
  { path: 'animals/:id/apply', component: AnimalDetailComponent, title: '申請領養 | 毛孩找家', data: { openApply: true } },
  { path: '**', redirectTo: '' },
];
