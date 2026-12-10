// 領養申請的顯示邏輯（純函式，不 import Angular，可直接用 node --test 測）
import type { HomeSettings } from './home-settings.logic';

// 與 home-settings.logic 的 housingLabels 相同；這裡不能有執行期 import，node --test 才跑得動
const housingLabels: Record<string, string> = { studio: '套房', apartment: '公寓', townhouse: '透天' };

/** 申請送出當下的快照 */
export interface ApplicationSnapshot {
  quizScore: number;
  quizTotal: number;
  homeSettings: HomeSettings;
}

export interface AdoptionApplication extends ApplicationSnapshot {
  id: string;
  animalId: number;
  submittedAt: string;
}

/** GET /api/animals/:id/application */
export interface ApplicationStatus {
  application: AdoptionApplication | null;
  preview: {
    quizPassed: boolean;
    quizScore: number | null;
    quizTotal: number | null;
    homeSettings: HomeSettings | null;
  };
}

/** 9、10 → "9/10"；沒有成績 → "—" */
export function formatQuizScore(score: number | null | undefined, total: number | null | undefined): string {
  return score == null || total == null ? '—' : `${score}/${total}`;
}

/** 居家條件逐項顯示，選填的活動空間沒填時顯示「未填」 */
export function homeSettingsRows(settings: HomeSettings): { label: string; value: string }[] {
  const yesNo = (v: boolean) => (v ? '有' : '沒有');
  return [
    { label: '住宅類型', value: housingLabels[settings.housingType] ?? settings.housingType },
    { label: '坪數', value: `${settings.areaPing.toLocaleString('en-US')} 坪` },
    { label: '陽台或庭院', value: yesNo(settings.hasBalconyOrYard) },
    { label: '每月預算', value: `${settings.monthlyBudget.toLocaleString('en-US')} 元` },
    { label: '活動空間', value: settings.hasActivitySpace == null ? '未填' : yesNo(settings.hasActivitySpace) },
  ];
}

/** 一行摘要，例如「公寓 · 25 坪 · 有陽台或庭院 · 每月預算 3,000 元 · 活動空間未填」 */
export function summarizeHomeSettings(settings: HomeSettings): string {
  const rows = homeSettingsRows(settings);
  return [
    rows[0].value,
    rows[1].value,
    `${rows[2].value}陽台或庭院`,
    `每月預算 ${rows[3].value}`,
    `活動空間${rows[4].value}`,
  ].join(' · ');
}

export type ApplyOutcome =
  | { kind: 'applied' }
  | { kind: 'adopted'; message: string }
  | { kind: 'notFound'; message: string }
  | { kind: 'blocked'; message: string }
  | { kind: 'retry'; message: string };

/** 送出申請失敗時要怎麼處理：HTTP 狀態碼 + 後端 code → 畫面上的結果 */
export function applyErrorOutcome(status: number, code: string | undefined): ApplyOutcome {
  if (code === 'already_applied') return { kind: 'applied' };
  if (code === 'animal_adopted') return { kind: 'adopted', message: '這隻動物已找到家' };
  if (status === 404) return { kind: 'notFound', message: '找不到這隻動物' };
  if (code === 'quiz_required') return { kind: 'blocked', message: '請先通過衛教測驗' };
  if (code === 'home_settings_required') return { kind: 'blocked', message: '請先填寫居家環境設定' };
  if (status === 401) return { kind: 'blocked', message: '登入已過期，請重新登入' };
  return { kind: 'retry', message: '送出失敗，請再試一次' };
}

/** GET /api/admin/applications 的一筆 */
export interface AdminApplication extends ApplicationSnapshot {
  id: string;
  applicantId: string;
  applicantEmail: string;
  animalId: number;
  animalName: string;
  animalStatus: 'available' | 'adopted' | 'removed';
  submittedAt: string;
}

/** 動物目前的狀態標籤；待領養不標 */
export function animalStatusTag(status: string): string | null {
  if (status === 'adopted') return '已被領養';
  if (status === 'removed') return '已下架';
  return null;
}

/** ISO 時間 → 本地時間「2026/12/10 13:43」 */
export function formatSubmittedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
